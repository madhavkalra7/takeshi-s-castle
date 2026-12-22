import express from "express";
import { createServer } from "node:http";
import { randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { Room, cleanName, clampAvatar } from "./room.js";
import { TICK } from "../shared/sim.js";

const app = express(),
  http = createServer(app),
  io = new Server(http, { maxHttpBufferSize: 8192, perMessageDeflate: false });
const rooms = new Map(),
  now = () => performance.now() / 1000;
const MAX_ROOMS = Number(process.env.MAX_ROOMS) || 60;
app.disable("x-powered-by");
app.get("/health", (_req, res) =>
  res.json({ ok: true, rooms: rooms.size, players: io.engine.clientsCount }),
);

if (
  process.env.NODE_ENV === "production" ||
  process.argv.includes("--production")
) {
  const dist = fileURLToPath(new URL("../dist", import.meta.url));
  app.use(
    "/assets",
    express.static(dist + "/assets", { immutable: true, maxAge: "1y" }),
  );
  app.use(
    express.static(dist, {
      maxAge: "1h",
      setHeaders: (res, p) =>
        /(\.html|sw\.js|\.webmanifest)$/.test(p) &&
        res.setHeader("Cache-Control", "no-cache"),
    }),
  );
} else {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({
    server: { middlewareMode: true, hmr: { server: http } },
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
function createRoom(opts) {
  if (rooms.size >= MAX_ROOMS) return null;
  const code = newCode();
  const room = new Room(code, opts, (_to, event, data) =>
    io.to(code).emit(event, data),
  );
  rooms.set(code, room);
  return room;
}
function attach(socket, room, m) {
  socket.data = { room, m };
  socket.join(room.code);
}
function detach(socket, hard) {
  const { room, m } = socket.data;
  socket.data = {};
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
});

io.on("connection", (socket) => {
  let packets = 0,
    windowAt = now(),
    enters = [];
  socket.data = {};
  socket.use((_p, next) => {
    const t = now();
    if (t - windowAt >= 1) {
      windowAt = t;
      packets = 0;
    }
    if (++packets <= 120) next();
  });
  const on = (event, fn) =>
    socket.on(event, (data, ack) => {
      const reply = typeof ack === "function" ? ack : () => {};
      // One bad message must never take every room down with it.
      try {
        fn(data, reply, socket.data.room, socket.data.m);
      } catch (e) {
        console.error("message", event, e);
        reply({ error: "The server could not do that." });
      }
    });
  on("enter", (d, reply) => {
    if (!d || typeof d !== "object")
      return reply({ error: "Invalid request." });
    const t = now();
    enters = enters.filter((a) => t - a < 10);
    if (enters.push(t) > 12)
      return reply({ error: "Too many requests. Wait a moment." });
    const code = typeof d.code === "string" ? d.code.trim().toUpperCase() : "";
    let room;
    if (d.mode === "resume") {
      const r = rooms
        .get(code)
        ?.resume(typeof d.token === "string" ? d.token : "-", socket.id);
      if (!r) return reply({ error: "That seat has expired." });
      if (r.old && r.old !== socket.id) {
        const o = io.sockets.sockets.get(r.old);
        if (o) {
          o.data = {};
          o.leave(code);
          o.emit("replaced");
        }
      }
      room = rooms.get(code);
      attach(socket, room, r.m);
      return reply(welcome(room, r.m));
    }
    if (d.mode === "join") {
      room = rooms.get(code);
      if (!room) return reply({ error: "Room not found. Check the code." });
    } else if (d.mode === "quick") {
      room =
        [...rooms.values()]
          .filter((r) => r.isPublic && r.humans().length < 12)
          .sort(
            (a, b) =>
              (a.phase === "lobby" ? 0 : 1) - (b.phase === "lobby" ? 0 : 1) ||
              b.humans().length - a.humans().length,
          )[0] || createRoom({ isPublic: true });
    } else if (d.mode === "create" || d.mode === "solo")
      room = createRoom({
        isPublic: d.isPublic === true && d.mode === "create",
      });
    else return reply({ error: "Unknown request." });
    if (!room) return reply({ error: "Server is full. Try again later." });
    if (socket.data.room) detach(socket, true);
    const m = room.join(d.name, d.avatar, socket.id);
    if (!m) return reply({ error: "This room already has 12 players." });
    attach(socket, room, m);
    if (d.settings) room.host === m.id && room.configure(d.settings);
    reply(welcome(room, m));
  });
  on("rooms", (_d, reply) =>
    reply(
      [...rooms.values()]
        .filter((r) => r.isPublic)
        .slice(0, 30)
        .map((r) => ({
          code: r.code,
          players: r.humans().length,
          phase: r.phase,
          map: r.settings.mode === "show" ? "show" : r.settings.map,
          host: r.members.find((m) => m.id === r.host)?.name,
        })),
    ),
  );
  on("profile", (d, reply, room, m) => {
    if (!room || !d) return;
    if (d.name !== undefined) m.name = cleanName(d.name);
    if (Number.isInteger(d.avatar)) m.avatar = clampAvatar(d.avatar);
    room.sync();
    reply({ ok: true });
  });
  on("settings", (d, reply, room, m) => {
    if (!room || room.host !== m.id)
      return reply({ error: "Only the host can change settings." });
    reply(
      room.configure(d)
        ? { ok: true }
        : { error: "Settings are locked during a match." },
    );
  });
  on("start", (_d, reply, room, m) => {
    if (!room || room.host !== m.id)
      return reply({ error: "Only the host can start." });
    const error = room.start();
    reply(error ? { error } : { ok: true });
  });
  on("in", (d, _r, room, m) => room?.input(m, d));
  on("shove", (_d, _r, room, m) => room?.shove(m));
  on("emote", (_d, _r, room, m) => {
    if (!room || now() - (m.emoteAt || -9) < 0.7) return;
    m.emoteAt = now();
    io.to(room.code).emit("emote", m.id);
  });
  // Clock probe: the client estimates which tick its next input will land on.
  on("clock", (_d, reply, room) =>
    reply(room && room.phase === "play" ? room.tick : null),
  );
  on("leave", (_d, reply) => {
    detach(socket, true);
    reply({ ok: true });
  });
  socket.on("disconnect", () => detach(socket, false));
});

let last = now(),
  acc = 0,
  beat = 0;
setInterval(() => {
  const t = now();
  acc = Math.min(0.25, acc + t - last);
  last = t;
  while (acc >= 1 / TICK) {
    acc -= 1 / TICK;
    beat++;
    for (const room of rooms.values()) {
      try {
        room.advance();
        if (room.phase !== "play" || beat % 3) continue;
        const snap = room.snapshot();
        for (const m of room.members) {
          if (!m.socket) continue;
          io.to(m.socket).emit("s", m.p ? { ...snap, me: m.p } : snap);
        }
      } catch (e) {
        console.error("room", room.code, e);
        io.to(room.code).emit("closed", "This room hit a server error.");
        rooms.delete(room.code);
      }
    }
    if (beat % TICK === 0)
      for (const [code, room] of rooms)
        if (room.housekeeping(t)) rooms.delete(code);
  }
}, 1000 / TICK);
const port = Number(process.env.PORT) || 3000;
http.listen(port, "0.0.0.0", () =>
  console.log(`HEADLONG ready · http://localhost:${port}`),
);
