import "./env.js";
import express from "express";
import { createServer } from "node:http";
import { randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { Room, clampAvatar } from "./room.js";
import { strain } from "./bots.js";
import { cleanName } from "./names.js";
import { openStore } from "./store.js";
import { Profiles } from "./profiles.js";
import { google } from "./google.js";
import { serveGame } from "./static.js";
import { Social, Stats, sameKey, statsPage } from "./social.js";
import { Clubs } from "./clubs.js";
import { Push } from "./push.js";
import { TICK } from "../shared/sim.js";
import { pack } from "../shared/wire.js";
import { FREE_EMOTES, PHRASES, PLAIN } from "../shared/catalog.js";
import { dayOf } from "../shared/daily.js";
import { festivalOn } from "../shared/festival.js";
import { courseInfo, register } from "../shared/courses.js";

const app = express(),
  http = createServer(app),
  io = new Server(http, { maxHttpBufferSize: 24576, perMessageDeflate: false });
const rooms = new Map(),
  now = () => performance.now() / 1000;
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 60;
const store = await openStore(),
  profiles = new Profiles(store),
  signin = google(),
  stats = new Stats(store),
  // Friends are told things on every device they have open.
  seats = (tag) =>
    [...(social.here.get(tag) ?? [])].flatMap(
      (id) => io.sockets.sockets.get(id) ?? [],
    ),
  social = new Social(store, profiles, {
    tell: (tag, event, data) => seats(tag).forEach((s) => s.emit(event, data)),
    room: (tag) => seats(tag).find((s) => s.data.room)?.data.room ?? null,
  });
const push = (social.push = new Push(social)),
  clubs = (social.clubs = new Clubs(social, profiles));
app.disable("x-powered-by");
app.get("/health", (_req, res) =>
  res.json({
    ok: true,
    rooms: rooms.size,
    players: io.engine.clientsCount,
    accounts: store.kind,
    google: signin.on,
  }),
);
signin.routes(app);
// Only for whoever runs the game: set STATS_KEY and open /stats?key=...
app.get("/stats", async (req, res) => {
  if (!sameKey(req.query.key ?? "", process.env.STATS_KEY))
    return res.status(404).type("text").send("Not found");
  res.set("Cache-Control", "no-store").set("Referrer-Policy", "no-referrer");
  res.send(
    statsPage(
      await stats.read(Math.min(60, Math.max(1, Number(req.query.days) || 14))),
    ),
  );
});

if (
  process.env.NODE_ENV === "production" ||
  process.argv.includes("--production")
) {
  serveGame(app, fileURLToPath(new URL("../dist", import.meta.url)), {
    // A shared race or course says so in the preview of its link.
    async preview({ race, course }) {
      if (typeof race === "string") {
        const r = await social.race(race);
        return r.ok
          ? `${r.name} ran ${courseInfo(r.course)?.name} in ${r.time.toFixed(2)} s. Can you beat it?`
          : null;
      }
      if (typeof course === "string") {
        const r = await social.course(course);
        return r.ok
          ? `${r.plan.name}, a course built by ${r.plan.by}. Come and race.`
          : null;
      }
      return null;
    },
  });
} else {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({
    // Nothing in .env is for the browser, and a change there is no reload.
    envDir: false,
    server: {
      middlewareMode: true,
      hmr: { server: http },
      // The accounts file changes all the time.
      watch: { ignored: ["**/data/**"] },
    },
    appType: "spa",
  });
  app.use(vite.middlewares);
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newCode() {
  let c;
  do
    c = Array.from(
      { length: 5 },
      () => ALPHABET[randomInt(ALPHABET.length)],
    ).join("");
  while (rooms.has(c));
  return c;
}
// Coins go to the one who earned them, with the new state of their account.
function reward(m, gain) {
  if (!gain || !m.who) return;
  Object.assign(m, profiles.badge(m.who));
  tell(m, "gain", { ...gain, profile: profiles.view(m.who) });
}
// Also reaches someone who has just left the room.
function tell(m, event, data) {
  const to = m.socket || m.last;
  if (to) io.to(to).emit(event, data);
}
const hooks = {
  round(m, what) {
    const gain = profiles.round(m.who, {
      ...what,
      festival: festivalOn(dayOf(Date.now()))?.name,
    });
    if (gain)
      clubs
        .score(m.who, gain.coins)
        ?.catch((e) => console.error("club", e.message));
    reward(m, gain);
  },
  rating: (m) => (m.who ? profiles.rating(m.who) : 0),
  ranked(m, what) {
    const r = profiles.rate(m.who, what);
    if (!r) return;
    social.rank(m.who, r).catch((e) => console.error("ranked", e.message));
    tell(m, "rating", { ...r, place: what.place, field: what.field });
  },
  practice: (m) => reward(m, profiles.practice(m.who)),
  daily: (m, date, time) =>
    profiles
      .daily(m.who, date, time)
      .then((gain) => {
        reward(m, gain);
        tell(m, "ranked", { date, time, profile: profiles.view(m.who) });
      })
      .catch((e) => console.error("daily", e.message)),
};
function createRoom(opts, code = newCode()) {
  if (rooms.size >= MAX_ROOMS) return null;
  const room = new Room(
    code,
    opts,
    (to, event, data) => {
      if (to === null) return io.to(code).emit(event, data);
      const m = room.members.find((x) => x.id === to);
      if (m?.socket) io.to(m.socket).emit(event, data);
    },
    hooks,
  );
  rooms.set(code, room);
  return room;
}
// A room that is gone, as one of its players remembers it. It opens no doors: it
// is the same as making a room, or joining one with its code.
const CLAIM = 180; // seconds in which the old host may ask for the job
function comeBack(code, back, socket) {
  if (!back || typeof back !== "object") return null;
  if (!/^[A-HJ-NP-Z2-9]{5}$/.test(code)) return null;
  // Runs for one simply start over.
  if (["practice", "daily", "trial", "ranked"].includes(back.settings?.mode))
    return null;
  let room = rooms.get(code);
  if (!room) {
    room = createRoom({}, code);
    if (!room) return null;
    const s = Object(back.settings),
      plan = back.plan && register(back.plan);
    room.configure({
      ...s,
      ...(plan && { map: plan.id }),
      isPublic: back.isPublic === true,
    });
    room.remade = now();
  }
  if (room.solo) return null;
  const m = room.join(
    back.name,
    back.avatar,
    socket.id,
    badge(socket.data.who),
  );
  if (!m) return null;
  if (back.host === true && room.remade && now() - room.remade < CLAIM) {
    room.host = room.owner = m.id;
    room.remade = 0;
    room.sync();
  }
  return m;
}
function attach(socket, room, m) {
  Object.assign(socket.data, { room, m });
  socket.join(room.code);
}
function detach(socket, hard) {
  const { room, m } = socket.data;
  socket.data.room = socket.data.m = null;
  if (!room || m.socket !== socket.id) return;
  socket.leave(room.code);
  room.leave(m, now(), hard);
  if (!room.members.some((x) => !x.bot && (x.socket || x.token)))
    rooms.delete(room.code);
}
const welcome = (room, m) => ({
  ok: true,
  id: m.id,
  token: m.token,
  lobby: room.lobby(),
  round: room.phase === "play" ? room.roundInfo() : null,
  results: room.phase === "results" ? room.last : null,
  // Seconds until the next round, for someone who comes back in between.
  left: room.phase === "results" && !room.solo ? room.wait / TICK : null,
});
// What others see of an account, copied onto its owner's place in the room.
const badge = (who) =>
  who ? { club: undefined, who, ...profiles.badge(who) } : {};

io.on("connection", (socket) => {
  let packets = 0,
    windowAt = now(),
    enters = [],
    said = -9,
    moved = -9,
    retried = -9,
    changes = [];
  socket.data = { room: null, m: null, who: null };
  socket.use((_p, next) => {
    const t = now();
    if (t - windowAt >= 1) {
      windowAt = t;
      packets = 0;
    }
    if (++packets <= 120) next();
  });
  const on = (event, fn) =>
    socket.on(event, async (data, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};
      // One bad message must never take every room down with it.
      try {
        await fn(data, reply, socket.data.room, socket.data.m);
      } catch (e) {
        console.error("message", event, e);
        reply({ error: "The server could not do that." });
      }
    });
  // Opening an account or a room is worth guessing at, so it is rationed.
  const busy = (most = 12) => {
    const t = now();
    enters = enters.filter((a) => t - a < 10);
    return enters.push(t) > most;
  };
  // Everyone in the room hears about these, so they are rationed too.
  const fiddling = (reply) => {
    const t = now();
    changes = changes.filter((a) => t - a < 2);
    if (changes.push(t) <= 12) return false;
    reply({ error: "Too many changes. Wait a moment." });
    return true;
  };
  const drop = () => {
    if (socket.data.who) profiles.close(socket.data.who);
    if (socket.data.tag) social.gone(socket.data.tag, socket.id);
    socket.data.who = socket.data.tag = null;
  };
  const mine = (d) => ({
    ok: true,
    profile: profiles.view(socket.data.who),
    durable: profiles.durable,
    google: signin.on,
    ...d,
  });
  const show = () => {
    const { room, m, who } = socket.data;
    if (!room) return;
    Object.assign(m, badge(who));
    room.sync();
  };
  // The account of this device: opened once per connection, or again when
  // someone types in the code of another one.
  on("hello", async (d, reply) => {
    if (busy()) return reply({ error: "Too many requests. Wait a moment." });
    // Moved here, it would be gone once the real database is back.
    if (d?.google && store.standIn)
      return reply({
        error: "Accounts are out of reach right now. Sign in again later.",
      });
    const who = await profiles.open(d?.key, {
      name: cleanName(d?.name),
      avatar: clampAvatar(d?.avatar),
      copy: d?.copy,
      // A mistyped code must not quietly start a second, empty account.
      only: d?.only === true,
    });
    if (!who)
      return reply({
        error: !d?.only
          ? "That is not a player code."
          : who === false
            ? "That could not be checked just now. Try again in a minute."
            : "No account has that code. Check it once more.",
      });
    // Someone who signs in brings along what they earned before.
    const { error, ...how } = d.move
      ? await profiles.adopt(d.move, who, d.guest)
      : {};
    if (error || !socket.connected) {
      profiles.close(who);
      return reply({ error: error ?? "Gone." });
    }
    drop();
    socket.data.who = who;
    socket.data.tag = await social.arrive(who, socket.id);
    if (!socket.connected) return drop();
    show();
    reply(mine(how));
  });
  on("buy", (d, reply) => {
    if (fiddling(reply)) return;
    const { who } = socket.data;
    if (!who) return reply({ error: "Still opening your account." });
    const r = profiles.buy(who, d?.kind, d?.id);
    if (r.error) return reply(r);
    show();
    reply(mine());
  });
  on("wear", (d, reply) => {
    if (fiddling(reply)) return;
    const { who } = socket.data;
    if (!who) return reply({ error: "Still opening your account." });
    const r = profiles.wear(who, d?.look ?? {});
    if (r.error) return reply(r);
    show();
    reply(mine());
  });
  // The daily box, a step of the season, or coins that wait.
  on("claim", (d, reply) => {
    if (fiddling(reply)) return;
    const { who, m } = socket.data;
    if (!who) return reply({ error: "Still opening your account." });
    const r = profiles.claim(who, d?.what, d?.i);
    if (r.error) return reply(r);
    if (m) show();
    reply(mine(r));
  });
  // Friends. Each of these may wait for the database, so they are rationed.
  const friendly = (fn) => async (d, reply, room) => {
    if (busy(20)) return reply({ error: "Too many requests. Wait a moment." });
    const { who } = socket.data;
    if (!who) return reply({ error: "Still opening your account." });
    reply(await fn(who, d, room));
  };
  on(
    "friends",
    friendly((who) => social.list(who)),
  );
  on(
    "befriend",
    friendly((who, d, room) => {
      // By code, or somebody in the same room.
      const m = room?.members.find((x) => x.id === d?.id && !x.bot && x.who);
      return social.befriend(who, m ? profiles.view(m.who)?.tag : d?.tag);
    }),
  );
  on(
    "unfriend",
    friendly((who, d) => social.unfriend(who, d?.tag)),
  );
  on(
    "invite",
    friendly((who, d, room) =>
      room && !room.solo
        ? social.invite(who, d?.tag, room.code)
        : { error: "Open a room first." },
    ),
  );
  // Clubs, the ranking of the season, and notifications.
  on(
    "ranking",
    friendly((who) => social.ranking(who)),
  );
  // A new club badge shows at once.
  const badged = (fn) =>
    friendly(async (who, d) => {
      const r = await fn(who, d);
      if (r.ok) show();
      return r.gain ? mine(r) : r;
    });
  on(
    "club",
    friendly((who) => clubs.look(who)),
  );
  on(
    "club:new",
    badged((who, d) => clubs.create(who, d)),
  );
  on(
    "club:join",
    badged((who, d) => clubs.join(who, d?.id)),
  );
  on(
    "club:leave",
    badged((who, d) =>
      clubs.leave(who, typeof d?.tag === "string" ? d.tag : null),
    ),
  );
  on(
    "club:prize",
    badged((who) => clubs.collect(who)),
  );
  on("push:key", async (_d, reply) =>
    reply({ ok: true, key: await push.key() }),
  );
  on(
    "push:on",
    friendly((_who, d) => push.on(socket.data.tag, d?.to)),
  );
  on(
    "push:off",
    friendly((_who, d) =>
      push.off(
        socket.data.tag,
        typeof d?.endpoint === "string" ? d.endpoint : null,
      ),
    ),
  );
  // "Beat my time": the run that has just ended in this room.
  on("dare", async (d, reply, room, m) => {
    if (busy(8)) return reply({ error: "Too many requests. Wait a moment." });
    const { who } = socket.data;
    if (!who || room?.settings.mode !== "trial" || !m.p?.done)
      return reply({ error: "Finish a time trial first." });
    const r = await social.dare(who, {
      course: room.course.id,
      time: +(m.p.done / TICK).toFixed(2),
      ghost: d?.ghost,
      splits: d?.splits,
    });
    if (r.ok) stats.add("share:race");
    reply(r);
  });
  on("race", async (d, reply) => {
    if (busy(20)) return reply({ error: "Too many requests. Wait a moment." });
    reply(await social.race(d?.code));
  });
  on("publish", async (d, reply) => {
    if (busy(6)) return reply({ error: "Too many requests. Wait a moment." });
    if (!socket.data.who)
      return reply({ error: "Still opening your account." });
    const r = await social.build(socket.data.who, d?.plan);
    if (r.ok) stats.add("share:course");
    reply(r);
  });
  on("course", async (d, reply) => {
    if (busy(20)) return reply({ error: "Too many requests. Wait a moment." });
    reply(await social.course(d?.code));
  });
  let counted = 0;
  on("count", (d) => {
    if (Array.isArray(d))
      for (const k of d.slice(0, 8))
        if (typeof k === "string" && counted++ < 400) stats.add(k);
  });
  // Today's board, or that of the day a run was started on.
  on("daily", async (d, reply) => {
    if (busy(20)) return reply({ error: "Too many requests. Wait a moment." });
    const board = await profiles.board(
      d?.date ?? dayOf(Date.now()),
      socket.data.who,
    );
    reply(
      board.error ? board : { ok: true, ...board, durable: profiles.durable },
    );
  });
  on("forget", async (_d, reply, room, m) => {
    const { who } = socket.data;
    if (!who) return reply({ error: "There is nothing to delete." });
    const { tag, made, club } = profiles.get(who)?.data ?? {};
    const r = await profiles.forget(who);
    if (r.error) return reply(r);
    await social
      .forget({ tag, made, club })
      .catch((e) => console.error("forget", e.message));
    drop();
    if (m) {
      Object.assign(m, { who: null, level: 0, look: PLAIN });
      room.sync();
    }
    reply({ ok: true });
  });
  on("enter", (d, reply) => {
    if (!d || typeof d !== "object")
      return reply({ error: "Invalid request." });
    if (busy()) return reply({ error: "Too many requests. Wait a moment." });
    const code = typeof d.code === "string" ? d.code.trim().toUpperCase() : "";
    let room;
    if (d.mode === "resume") {
      const r = rooms
        .get(code)
        ?.resume(typeof d.token === "string" ? d.token : "-", socket.id);
      if (!r) {
        // The server has started anew, or they were away for long. Whoever was
        // in a room gets back into it, and the first one brings it along.
        const m = comeBack(code, d.back, socket);
        if (!m) return reply({ error: "That seat has expired." });
        room = rooms.get(code);
        if (socket.data.room) detach(socket, true);
        attach(socket, room, m);
        return reply({ ...welcome(room, m), back: true });
      }
      if (r.old && r.old !== socket.id) {
        const o = io.sockets.sockets.get(r.old);
        if (o) {
          o.data.room = o.data.m = null;
          o.leave(code);
          o.emit("replaced");
        }
      }
      room = rooms.get(code);
      // One connection has one seat; the other must not stay behind.
      if (socket.data.room && socket.data.m !== r.m) detach(socket, true);
      attach(socket, room, r.m);
      return reply(welcome(room, r.m));
    }
    // A course somebody built travels with the wish to play it.
    const built = d.plan && register(d.plan);
    if (built) {
      if (d.mode === "trial") d.map = built.id;
      else d.settings = { ...d.settings, map: built.id };
    }
    const alone = ["practice", "daily", "trial"].includes(d.mode);
    if (d.mode === "join") {
      room = rooms.get(code);
      if (!room || room.solo || room.ranked)
        return reply({ error: "Room not found. Check the code." });
    } else if (d.mode === "quick") {
      room =
        [...rooms.values()]
          .filter((r) => r.open)
          .sort(
            (a, b) =>
              (a.phase === "lobby" ? 0 : 1) - (b.phase === "lobby" ? 0 : 1) ||
              b.humans().length - a.humans().length,
          )[0] || createRoom({ isPublic: true });
    } else if (d.mode === "ranked") {
      if (!socket.data.who)
        return reply({ error: "Still opening your account." });
      room =
        [...rooms.values()].find(
          (r) =>
            r.ranked && r.phase === "lobby" && r.humans().length < r.room(),
        ) || createRoom({ ranked: true });
    } else if (alone) room = createRoom({ mode: d.mode, map: d.map });
    else if (d.mode === "create" || d.mode === "solo")
      room = createRoom({
        isPublic: d.isPublic === true && d.mode === "create",
      });
    else return reply({ error: "Unknown request." });
    if (!room) return reply({ error: "Server is full. Try again later." });
    // A second click on the same door: they are inside already.
    if (room === socket.data.room) return reply(welcome(room, socket.data.m));
    if (socket.data.room) detach(socket, true);
    const m = room.join(d.name, d.avatar, socket.id, badge(socket.data.who));
    if (!m) return reply({ error: "This room already has 12 players." });
    attach(socket, room, m);
    if (d.settings) room.host === m.id && room.configure(d.settings);
    if (m.who) profiles.rename(m.who, m.name, m.avatar);
    reply(welcome(room, m));
    if (alone) room.start();
  });
  on("rooms", (_d, reply) =>
    reply(
      [...rooms.values()]
        .filter((r) => r.open)
        .sort(
          (a, b) =>
            (a.phase === "lobby" ? 0 : 1) - (b.phase === "lobby" ? 0 : 1) ||
            b.humans().length - a.humans().length,
        )
        .slice(0, 30)
        .map((r) => ({
          code: r.code,
          players: r.humans().length,
          most: r.room(),
          phase: r.phase,
          map: r.settings.mode === "single" ? r.settings.map : r.settings.mode,
          // Built by a player: only its name, the browser does not know it.
          built:
            r.settings.mode === "single"
              ? courseInfo(r.settings.map)?.plan?.name
              : undefined,
          host: r.members.find((m) => m.id === r.host)?.name,
        })),
    ),
  );
  on("profile", (d, reply, room, m) => {
    if (!room || !d || fiddling(reply)) return;
    if (d.name !== undefined) m.name = room.named(d.name);
    if (Number.isInteger(d.avatar)) m.avatar = clampAvatar(d.avatar);
    if (m.who) profiles.rename(m.who, m.name, m.avatar);
    room.sync();
    reply({ ok: true });
  });
  on("settings", (d, reply, room, m) => {
    if (!room || room.host !== m.id)
      return reply({ error: "Only the host can change settings." });
    if (fiddling(reply)) return;
    if (d?.plan) d = { ...d, map: register(d.plan)?.id };
    reply(
      room.configure(d)
        ? { ok: true }
        : { error: "Settings are locked during a match." },
    );
  });
  on("team", (d, reply, room, m) => {
    if (fiddling(reply)) return;
    reply(
      room?.pick(m, d?.team)
        ? { ok: true }
        : { error: "Teams are chosen in the lobby." },
    );
  });
  on("start", (_d, reply, room, m) => {
    if (!room || room.host !== m.id)
      return reply({ error: "Only the host can start." });
    const error = room.start();
    reply(error ? { error } : { ok: true });
  });
  // After a match: vote for the next one, or (host) go back to the lobby.
  on("vote", (d, reply, room, m) => reply({ ok: !!room?.vote(m, d?.i) }));
  on("seen", (_d, _r, room, m) => room?.seen(m));
  on("lobby", (_d, reply, room, m) => {
    if (!room || room.host !== m.id || !room.last?.final || room.solo)
      return reply({ error: "Only the host can do that." });
    if (room.phase === "results") room.toLobby();
    reply({ ok: true });
  });
  on("again", (_d, reply, room) => {
    if (now() - retried < 1) return reply({ ok: false });
    retried = now();
    reply({ ok: !!room?.restart() });
  });
  on("in", (d, _r, room, m) => room?.input(m, d));
  on("shove", (_d, _r, room, m) => room?.shove(m));
  on("fire", (d, _r, room, m) => room?.fire(m, d));
  on("emote", (d, _r, room, m) => {
    const e = d?.e ?? "wave";
    if (!room || now() - moved < 0.7) return;
    if (!FREE_EMOTES.includes(e) && !(m.who && profiles.canPlay(m.who, e)))
      return;
    moved = now();
    io.to(room.code).emit("emote", { id: m.id, e });
  });
  on("chat", (d, _r, room, m) => {
    const i = d?.i;
    if (!room || !Number.isInteger(i) || !PHRASES[i] || now() - said < 1)
      return;
    said = now();
    io.to(room.code).emit("chat", { id: m.id, i });
  });
  // Clock probe: the client estimates which tick its next input will land on.
  on("clock", (_d, reply, room) =>
    reply(room && room.phase === "play" ? room.tick : null),
  );
  on("leave", (_d, reply) => {
    detach(socket, true);
    reply({ ok: true });
  });
  socket.on("disconnect", () => {
    detach(socket, false);
    drop();
  });
});

let last = now(),
  acc = 0,
  beat = 0;
setInterval(() => {
  const t = now();
  strain.k = Math.max(
    1,
    Math.min(2.5, strain.k + (t - last > 0.05 ? 0.05 : -0.001)),
  );
  acc = Math.min(0.25, acc + t - last);
  last = t;
  while (acc >= 1 / TICK) {
    acc -= 1 / TICK;
    beat++;
    for (const room of rooms.values()) {
      try {
        room.advance();
        if (room.phase !== "play" || beat % 3) continue;
        const snap = room.snapshot(),
          { p: rows, ...rest } = snap;
        for (const m of room.members) {
          const s = m.socket && io.sockets.sockets.get(m.socket);
          if (!s) continue;
          // A page from before the last update still reads the long form.
          if (s.handshake.auth?.wire) s.emit("w", rest, pack(rows, m.p));
          else s.emit("s", m.p ? { ...snap, me: m.p } : snap);
        }
      } catch (e) {
        console.error("room", room.code, e);
        io.to(room.code).emit("closed", "This room hit a server error.");
        rooms.delete(room.code);
      }
    }
    if (beat % TICK === 0)
      for (const [code, room] of rooms) {
        for (const m of room.online())
          if (!io.sockets.sockets.has(m.socket)) room.leave(m, t);
        if (room.housekeeping(t)) rooms.delete(code);
      }
  }
}, 1000 / TICK);
// One lost promise must not end everybody's match.
process.on("unhandledRejection", (e) => console.error("promise", e));
// The host stops the process on every deploy: save what is still in memory.
for (const signal of ["SIGTERM", "SIGINT"])
  process.once(signal, async () => {
    await Promise.race([
      stats
        .flush()
        .then(() => profiles.flush())
        .then(() => store.close())
        .catch((e) => console.error("closing", e.message)),
      new Promise((r) => setTimeout(r, 5000)),
    ]);
    process.exit(0);
  });
const port = Number(process.env.PORT) || 3000;
http.listen(port, "0.0.0.0", () =>
  console.log(`HEADLONG ready · http://localhost:${port}`),
);
