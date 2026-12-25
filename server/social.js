import { randomInt, timingSafeEqual, createHash } from "node:crypto";
import { courseInfo, register } from "../shared/courses.js";
import { dayOf } from "../shared/daily.js";
import { tidyPlan } from "../shared/plans.js";
import { publicName } from "./names.js";

// What players share: friends, races to beat and courses they built. It lives in
// the same store as the profiles, under names that no player code can hash to.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
  FRIENDS = 60,
  ASKS = 30,
  KEEP = 3000, // notes in memory
  NOBODY = { error: "Nobody has that code. Check it once more." };
const code = (n) =>
  Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join(
    "",
  );
const clean = (v, n) => {
  const s =
    typeof v === "string" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "") : "";
  return s.length === n && [...s].every((c) => ALPHABET.includes(c)) ? s : null;
};
export class Social {
  // whereis(tag) -> {room} | null for somebody who is connected.
  constructor(store, profiles, { tell = () => {}, room = () => null } = {}) {
    this.store = store;
    this.profiles = profiles;
    this.tell = tell;
    this.room = room;
    this.notes = new Map(); // key -> promise of a note
    this.here = new Map(); // tag -> sockets
    // server/push.js and server/clubs.js, once they are there.
    this.push = this.clubs = null;
  }
  // The best of the season, a hundred of them.
  async rank(who, { season, now: rp }) {
    const v = this.profiles.view(who);
    if (!v?.tag) return;
    const key = "ranked:" + season,
      job = (this.ranks ?? Promise.resolve()).then(async () => {
        const rows = (await this.note(key)) ?? [],
          next = rows.filter((r) => r.tag !== v.tag);
        if (rp > 0)
          next.push({
            tag: v.tag,
            name: publicName(v.name),
            look: v.look,
            club: v.club?.tag,
            rp,
          });
        next.sort((a, b) => b.rp - a.rp);
        await this.keep(key, next.slice(0, 100));
      });
    this.ranks = job.catch((e) => console.error("ranked", e.message));
    await this.ranks;
  }
  async ranking(who) {
    const v = this.profiles.view(who);
    if (!v) return { error: "Your account is not ready yet." };
    const rows = (await this.note("ranked:" + v.ranked.season)) ?? [];
    return {
      ok: true,
      rows: rows
        .slice(0, 50)
        .map(({ tag, ...r }) => ({ ...r, me: tag === v.tag })),
      place: rows.findIndex((r) => r.tag === v.tag) + 1,
    };
  }
  // One copy of each note, so that two changes at once never lose one another.
  note(key) {
    let job = this.notes.get(key);
    if (!job) {
      job = this.store.load(key);
      this.notes.set(key, job);
      job.catch(() => this.notes.delete(key));
      if (this.notes.size > KEEP)
        this.notes.delete(this.notes.keys().next().value);
    }
    return job;
  }
  async keep(key, note) {
    this.notes.set(key, Promise.resolve(note));
    await this.store.save(key, note);
  }
  async drop(key) {
    this.notes.delete(key);
    await this.store.remove(key);
  }

  // Friends --------------------------------------------------------------------
  // The card others see. Called when somebody arrives, and when it changes.
  async arrive(who, socket) {
    const p = this.profiles.get(who);
    if (!p) return null;
    if (!p.data.tag) {
      p.data.tag = code(8);
      this.profiles.touch(p);
    }
    const { tag } = p.data;
    if (!this.here.has(tag)) this.here.set(tag, new Set());
    this.here.get(tag).add(socket);
    await this.refresh(who).catch(() => {});
    return tag;
  }
  gone(tag, socket) {
    const all = this.here.get(tag);
    if (all?.delete(socket) && !all.size) this.here.delete(tag);
  }
  async card(tag) {
    return tag ? this.note("friend:" + tag) : null;
  }
  async refresh(who) {
    const v = this.profiles.view(who);
    if (!v?.tag) return null;
    const old = await this.card(v.tag),
      // Someone else's code can only come from a damaged profile.
      card = {
        friends: [],
        asks: [],
        ...old,
        who,
        name: publicName(v.name),
        avatar: v.avatar,
        look: v.look,
        level: v.level,
        week: v.league.week,
        score: v.league.score,
        tier: v.league.tier,
      };
    if (JSON.stringify(card) !== JSON.stringify(old))
      await (v.xp || card.friends.length || card.asks.length
        ? this.keep("friend:" + v.tag, card)
        : // Visitors who never played are not worth storing yet.
          void this.notes.set("friend:" + v.tag, Promise.resolve(card)));
    return card;
  }
  async list(who) {
    const card = await this.refresh(who);
    if (!card) return { error: "Your account is not ready yet." };
    const tag = this.profiles.view(who).tag,
      show = async (t, more) => {
        const c = await this.card(t);
        if (!c) return null;
        const { name, avatar, look, level, score, tier } = c;
        return {
          tag: t,
          name,
          avatar,
          look,
          level,
          ...(more && {
            tier,
            score: c.week === card.week ? score : 0,
            online: this.here.has(t),
            playing: this.room(t)?.phase === "play",
            // Nobody has to be called who is here already.
            // Their phone would show an invitation.
            reach:
              !this.here.has(t) &&
              !!(await this.push?.reaches(t).catch(() => 0)),
            here: !!this.room(t) && this.room(t) === this.room(tag),
          }),
        };
      };
    const [friends, asks] = await Promise.all([
      Promise.all(card.friends.map((t) => show(t, true))),
      Promise.all(card.asks.map((t) => show(t))),
    ]);
    return {
      ok: true,
      tag,
      friends: friends.filter(Boolean),
      asks: asks.filter(Boolean),
    };
  }
  // Asks somebody, or says yes to whoever has asked already.
  async befriend(who, other) {
    const mine = await this.refresh(who),
      me = this.profiles.view(who)?.tag,
      to = clean(other, 8);
    if (!mine || !me) return { error: "Your account is not ready yet." };
    if (!to) return NOBODY;
    if (to === me) return { error: "That is your own code." };
    const card = await this.card(to);
    if (!card) return NOBODY;
    if (mine.friends.includes(to)) return { ok: true, friends: true };
    if (mine.friends.length >= FRIENDS)
      return { error: "Your list is full. Remove somebody first." };
    if (mine.asks.includes(to)) {
      if (card.friends.length >= FRIENDS)
        return { error: "Their list is full." };
      mine.asks = mine.asks.filter((t) => t !== to);
      mine.friends.push(to);
      if (!card.friends.includes(me)) card.friends.push(me);
      card.asks = card.asks.filter((t) => t !== me);
      await Promise.all([
        this.keep("friend:" + me, mine),
        this.keep("friend:" + to, card),
      ]);
      this.tell(to, "friend", { name: mine.name, now: true });
      this.nudge(to, me, `${mine.name} said yes`, "You are friends now.");
      return { ok: true, friends: true };
    }
    if (!card.asks.includes(me)) {
      if (card.asks.length >= ASKS)
        return { error: "They have too many requests waiting." };
      card.asks.push(me);
      await this.keep("friend:" + to, card);
      this.tell(to, "friend", { name: mine.name });
      this.nudge(to, me, `${mine.name} wants to be friends`, "Tap to answer.");
    }
    return { ok: true, asked: true };
  }
  // News for somebody who is not here.
  nudge(to, from, title, body) {
    if (!this.here.has(to))
      this.push?.tell(to, from, {
        title,
        body,
        url: "/?friends",
        about: "friends",
      });
  }
  // No longer friends, or a request that is not welcome.
  async unfriend(who, other) {
    const mine = await this.refresh(who),
      me = this.profiles.view(who)?.tag,
      to = clean(other, 8);
    if (!mine || !to) return { error: "That did not work." };
    const card = await this.card(to);
    for (const [c, t, key] of [
      [mine, to, me],
      [card, me, to],
    ]) {
      if (!c || !(c.friends.includes(t) || (c === mine && c.asks.includes(t))))
        continue;
      c.friends = c.friends.filter((x) => x !== t);
      if (c === mine) c.asks = c.asks.filter((x) => x !== t);
      await this.keep("friend:" + key, c);
    }
    return { ok: true };
  }
  async invite(who, other, room) {
    const mine = await this.refresh(who),
      to = clean(other, 8);
    if (!mine?.friends.includes(to)) return { error: "You are not friends." };
    if (this.here.has(to)) {
      this.tell(to, "invited", { name: mine.name, code: room });
      return { ok: true };
    }
    // Not in the game: perhaps their phone can tell them.
    const sent = await this.push?.tell(to, this.profiles.view(who).tag, {
      title: `${mine.name} invites you`,
      body: "They are waiting in a HEADLONG room. Tap to join.",
      url: "/?room=" + room,
      about: "invite",
    });
    return sent
      ? { ok: true, pushed: true }
      : { error: "They cannot be reached right now." };
  }

  // Everything somebody has put here, when they delete their account.
  async forget({ tag, made = [], club }) {
    if (club) await this.clubs?.forget(club, tag);
    if (tag) await this.push?.off(tag);
    const card = await this.card(tag).catch(() => null);
    for (const t of card?.friends ?? []) {
      const c = await this.card(t);
      if (!c) continue;
      c.friends = c.friends.filter((x) => x !== tag);
      await this.keep("friend:" + t, c);
    }
    if (tag) await this.drop("friend:" + tag);
    for (const key of made) await this.drop(key);
  }
  // Things with a link of their own. Old ones make room for new ones.
  async publish(who, kind, note) {
    const p = this.profiles.get(who),
      id = code(6);
    if (!p) return { error: "Your account is not ready yet." };
    await this.keep(`${kind}:${id}`, note);
    const made = (p.data.made ??= []);
    made.push(`${kind}:${id}`);
    if (made.length > 30) await this.drop(made.shift()).catch(() => {});
    this.profiles.touch(p);
    return { ok: true, code: id };
  }

  // A race to beat ---------------------------------------------------------------
  // The time comes from the room, never from the device; only the ghost is its own.
  async dare(who, { course, time, ghost, splits }) {
    const v = this.profiles.view(who),
      info = courseInfo(course),
      at = ghostOf(ghost);
    if (!v || !info || !at) return { error: "That run cannot be shared." };
    return this.publish(who, "race", {
      course,
      ...(info.plan && { plan: info.plan }),
      name: publicName(v.name),
      avatar: v.avatar,
      look: v.look,
      time,
      at,
      splits: (Array.isArray(splits) ? splits : [])
        .slice(0, 12)
        .map((s) => (Number.isFinite(s) ? +(+s).toFixed(2) : 0)),
    });
  }
  async race(id) {
    const key = clean(id, 6),
      r = key && (await this.note("race:" + key));
    if (!r) return { error: "That race is not there any more." };
    if (r.plan) register(r.plan);
    return { ok: true, code: key, ...r };
  }

  // Courses people built -----------------------------------------------------------
  async build(who, raw) {
    const v = this.profiles.view(who),
      plan = tidyPlan(raw);
    if (!v || !plan) return { error: "There is nothing to publish yet." };
    // Both are shown to strangers.
    const name = plan.name
      .split(" ")
      .map((w) => (publicName(w) === "Player" ? "" : w))
      .join(" ")
      .trim();
    return this.publish(who, "course", {
      plan: tidyPlan({ ...plan, name, by: publicName(v.name) }),
    });
  }
  async course(id) {
    const key = clean(id, 6),
      r = key && (await this.note("course:" + key));
    if (!r?.plan) return { error: "That course is not there any more." };
    const info = register(r.plan);
    return { ok: true, code: key, id: info.id, plan: info.plan };
  }
}
// Five numbers for every tenth of a second, for at most three minutes.
function ghostOf(raw) {
  const list = ArrayBuffer.isView(raw)
    ? raw.byteLength % 2
      ? null
      : new Int16Array(
          raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
        )
    : null;
  return list &&
    list.length % 5 === 0 &&
    list.length >= 50 &&
    list.length <= 9000
    ? [...list]
    : null;
}

// How the game is played, counted by day and never by person: what is started,
// finished and left, and how fast it runs. Read at /stats with STATS_KEY.
const EVENTS =
  /^(visit|enter:\w{1,12}|start:\w{1,16}|finish:\w{1,16}|quit:\w{1,16}|fps:(low|medium|high|ultra):(15|25|40|55|60|90|120)|load:(3|6|12|25|99)|share:\w{1,12}|panel:\w{1,12})$/;
export class Stats {
  constructor(store, now = Date.now) {
    this.store = store;
    this.now = now;
    this.day = null;
    this.count = {};
  }
  add(name, n = 1) {
    if (!EVENTS.test(name)) return false;
    const day = dayOf(this.now());
    if (day !== this.day) {
      if (this.day) this.flush();
      this.day = day;
      this.count = {};
    }
    if (!(name in this.count) && Object.keys(this.count).length > 600)
      return false;
    this.count[name] = (this.count[name] || 0) + n;
    this.dirty = true;
    this.timer ??= setTimeout(() => this.flush(), 60e3).unref();
    return true;
  }
  // Added to what the store has: a deploy may start a second server for a while.
  async flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.dirty) return;
    const { day, count } = this;
    this.count = {};
    this.dirty = false;
    try {
      const old = (await this.store.load("stats:" + day)) || {};
      for (const k in count) old[k] = (old[k] || 0) + count[k];
      await this.store.save("stats:" + day, old);
    } catch {
      if (day === this.day)
        for (const k in count) this.count[k] = (this.count[k] || 0) + count[k];
    }
  }
  async read(days = 14) {
    await this.flush();
    const list = [];
    for (let i = 0; i < days; i++) {
      const day = dayOf(this.now() - i * 864e5);
      list.push({ day, count: (await this.store.load("stats:" + day)) || {} });
    }
    return list;
  }
}
const digest = (s) => createHash("sha256").update(String(s)).digest();
export const sameKey = (a, b) => !!b && timingSafeEqual(digest(a), digest(b));

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function statsPage(list) {
  const sum = (test) =>
      list.reduce(
        (n, d) =>
          n +
          Object.entries(d.count).reduce(
            (k, [name, v]) => k + (test(name) ? v : 0),
            0,
          ),
        0,
      ),
    has = (day, start) =>
      Object.entries(day.count).reduce(
        (n, [k, v]) => n + (k.startsWith(start) ? v : 0),
        0,
      ),
    keys = (start) =>
      [
        ...new Set(
          list.flatMap((d) =>
            Object.keys(d.count)
              .filter((k) => k.startsWith(start))
              .map((k) => k.slice(start.length)),
          ),
        ),
      ].sort(),
    pc = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–"),
    table = (head, rows) =>
      `<div class="t"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</table></div>`,
    courses = keys("start:")
      .map((id) => {
        const s = sum((k) => k === "start:" + id),
          f = sum((k) => k === "finish:" + id),
          q = sum((k) => k === "quit:" + id);
        return [courseInfo(id)?.name || id, s, f, pc(f, s), q, pc(q, s), q / s];
      })
      .sort((a, b) => b[6] - a[6])
      .map((r) => r.slice(0, 6)),
    speeds = [15, 25, 40, 55, 60, 90, 120];
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>HEADLONG stats</title>
<style>body{font:16px/1.5 system-ui;margin:0 auto;max-width:900px;padding:20px 16px 60px;background:#12262a;color:#eef3f1}h1,h2{line-height:1.2}h2{margin-top:36px}p{color:#b8c8c5}.t{overflow-x:auto}table{border-collapse:collapse;width:100%}td,th{padding:8px 12px;text-align:right;border-bottom:1px solid #2b4348;white-space:nowrap}td:first-child,th:first-child{text-align:left}th{color:#b8c8c5;font-weight:600}</style>
<h1>HEADLONG, last ${list.length} days</h1><p>Counts only, no names. A round counts as finished when the player is there for its results.</p>
<h2>Days</h2>${table(
    ["Day", "Visits", "Rounds started", "Finished", "Left early", "Shared"],
    list.map((d) => [
      d.day,
      has(d, "visit"),
      has(d, "start:"),
      has(d, "finish:"),
      has(d, "quit:"),
      has(d, "share:"),
    ]),
  )}
<h2>Courses, most abandoned first</h2>${table(["Course", "Started", "Finished", "", "Left early", ""], courses)}
<h2>How it is played</h2>${table(
    ["Way in", "Times"],
    keys("enter:").map((k) => [k, sum((x) => x === "enter:" + k)]),
  )}
<h2>Frame rate, by graphics setting</h2>${table(
    [
      "Setting",
      "under 25",
      "25–40",
      "40–55",
      "55–60",
      "steady 60",
      "to 90",
      "to 120",
    ],
    ["low", "medium", "high", "ultra"].map((q) => [
      q,
      ...speeds.map((f) => sum((k) => k === `fps:${q}:${f}`)),
    ]),
  )}
<h2>Seconds until the menu</h2>${table(
    ["under 3", "3–6", "6–12", "12–25", "longer"],
    [[3, 6, 12, 25, 99].map((s) => sum((k) => k === "load:" + s))],
  )}
<h2>Panels opened and things shared</h2>${table(
    ["What", "Times"],
    [
      ...keys("panel:").map((k) => [k, sum((x) => x === "panel:" + k)]),
      ...keys("share:").map((k) => [
        "shared: " + k,
        sum((x) => x === "share:" + k),
      ]),
    ],
  )}`;
}
