import { randomBytes, randomInt } from "node:crypto";
import {
  World,
  newPlayer,
  step,
  separate,
  shove,
  TICK,
  EV,
} from "../shared/sim.js";
import { COURSES, buildCourse, courseInfo } from "../shared/courses.js";
import { newBrain, botInput, BOT_NAMES } from "./bots.js";

export const MAX_PLAYERS = 12,
  AVATARS = 15;
const POINTS = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const INTRO = 5 * TICK,
  COUNT = 3 * TICK,
  RESULTS = 9,
  GRACE = 20,
  // Long enough to switch apps and send a friend the room code.
  LOBBY_GRACE = 120;
const SHOVY = { easy: 0, normal: 0.12, hard: 0.3 };
const DIFFICULTY = ["easy", "normal", "hard"];
export const cleanName = (n) =>
  (typeof n === "string" &&
    n
      .trim()
      .replace(/[\x00-\x1f<>]/g, "")
      .slice(0, 16)) ||
  "Player";

export class Room {
  constructor(code, { isPublic = false } = {}, emit = () => {}) {
    this.code = code;
    this.isPublic = isPublic;
    this.emit = emit; // (memberId|null, event, data)
    this.members = [];
    this.host = null;
    this.settings = {
      mode: "single",
      map: "splinter",
      bots: 11,
      difficulty: "normal",
    };
    this.phase = "lobby";
    this.nextId = 1;
    this.emptySince = 0;
    this.playlist = [];
    this.round = 0;
  }
  humans() {
    return this.members.filter((m) => !m.bot);
  }
  online() {
    return this.members.filter((m) => m.socket);
  }
  join(name, avatar, socket) {
    if (this.humans().length >= MAX_PLAYERS) return null;
    // Mid-round arrivals watch first; nextRound() frees a bot seat for them.
    const m = {
      id: this.nextId++,
      name: cleanName(name),
      avatar: clampAvatar(avatar),
      socket,
      token: randomBytes(24).toString("hex"),
      bot: false,
      score: 0,
      inputs: new Map(),
      last: { x: 0, z: 0 },
    };
    this.members.push(m);
    if (this.host === null) this.host = this.owner = m.id;
    this.emptySince = 0;
    this.sync();
    return m;
  }
  leave(m, now, hard = false) {
    m.socket = null;
    m.goneAt = now;
    if (hard) this.remove(m);
    if (this.host === m.id) this.host = this.online()[0]?.id ?? this.host;
    if (!this.online().length) this.emptySince = now;
    this.sync();
  }
  remove(m) {
    if (m.p && this.phase !== "lobby") {
      m.bot = true;
      m.brain = newBrain(this.settings.difficulty);
      m.temp = true;
      m.token = null;
    } else this.members = this.members.filter((x) => x !== m);
  }
  resume(token, socket) {
    const m = this.members.find((x) => x.token && x.token === token);
    if (!m) return null;
    const old = m.socket;
    m.socket = socket;
    m.goneAt = 0;
    this.emptySince = 0;
    if (
      !this.members.find((x) => x.id === this.host)?.socket ||
      (m.id === this.owner && this.phase === "lobby")
    )
      this.host = m.id;
    this.sync();
    return { m, old };
  }
  configure(s) {
    if (this.phase !== "lobby" || !s || typeof s !== "object") return false;
    const t = this.settings;
    if (s.mode === "single" || s.mode === "show") t.mode = s.mode;
    if (courseInfo(s.map) || s.map === "random") t.map = s.map;
    if (Number.isInteger(s.bots)) t.bots = Math.max(0, Math.min(11, s.bots));
    if (DIFFICULTY.includes(s.difficulty)) t.difficulty = s.difficulty;
    if (typeof s.isPublic === "boolean") this.isPublic = s.isPublic;
    this.sync();
    return true;
  }
  lobby() {
    return {
      code: this.code,
      isPublic: this.isPublic,
      host: this.host,
      phase: this.phase,
      settings: this.settings,
      round: this.round,
      rounds: this.playlist.length,
      members: this.members.map((m) => ({
        id: m.id,
        name: m.name,
        avatar: m.avatar,
        bot: !!m.bot,
        online: !!m.socket || !!m.bot,
        score: m.score,
        slot: m.p ? m.p.slot : -1,
      })),
    };
  }
  sync() {
    this.emit(null, "lobby", this.lobby());
  }
  start() {
    if (this.phase !== "lobby") return "The match already started.";
    const s = this.settings;
    const pick = (list, n) => {
      const a = [...list];
      return Array.from(
        { length: n },
        () => a.splice(randomInt(a.length), 1)[0].id,
      );
    };
    const races = COURSES.filter(
        (c) => c.type === "race" && c.id !== "longhaul",
      ),
      surv = COURSES.filter((c) => c.type === "survival");
    if (s.mode === "show") {
      const r = pick(races, 3);
      this.playlist = [r[0], r[1], pick(surv, 1)[0], r[2], "longhaul"];
    } else
      this.playlist = [
        s.map === "random" ? COURSES[randomInt(COURSES.length)].id : s.map,
      ];
    const free = BOT_NAMES.filter(
      (n) => !this.members.some((m) => m.name === n),
    );
    const want = Math.min(MAX_PLAYERS, this.members.length + s.bots);
    // Cast bots from bodies nobody else is wearing.
    const bodies = Array.from({ length: AVATARS }, (_, i) => i)
      .filter((i) => !this.members.some((m) => m.avatar === i))
      .sort(() => Math.random() - 0.5);
    while (this.members.length < want)
      this.members.push({
        id: this.nextId++,
        name: free.shift() || "Bot",
        avatar: bodies.pop() ?? randomInt(AVATARS),
        bot: true,
        temp: true,
        score: 0,
        brain: newBrain(s.difficulty),
      });
    for (const m of this.members) m.score = 0;
    this.round = 0;
    this.nextRound();
    return null;
  }
  nextRound() {
    while (this.members.length > MAX_PLAYERS) {
      // A human always takes priority over a bot seat; the weakest bot goes.
      const bots = this.members.filter((m) => m.bot);
      const out = bots.reduce((a, b) => (b.score <= a.score ? b : a));
      this.members = this.members.filter((m) => m !== out);
    }
    const id = this.playlist[this.round++];
    this.seed = randomInt(1 << 30);
    this.course = buildCourse(id, this.seed);
    this.world = new World(this.course);
    this.world.onTouch = (part) => {
      if (this.world.touch(part, this.tick))
        this.touches.push([part.id, this.tick]);
    };
    this.touches = [];
    this.tick = -INTRO - COUNT;
    this.phase = "play";
    this.finishOrder = [];
    this.endAt = this.course.time * TICK;
    const slots = this.members.map((_, i) => i).sort(() => Math.random() - 0.5);
    this.members.forEach((m, i) => {
      m.p = newPlayer(this.course, slots[i]);
      m.inputs = new Map();
      m.last = { x: 0, z: 0 };
      m.shoveAt = 0;
      m.gained = 0;
      if (m.bot) m.brain = newBrain(this.settings.difficulty);
    });
    this.players = this.members.map((m) => m.p);
    this.sync();
    this.emit(null, "round", this.roundInfo());
  }
  roundInfo() {
    return {
      course: this.course.id,
      seed: this.seed,
      tick: this.tick,
      round: this.round,
      rounds: this.playlist.length,
      touched: [...this.world.touched],
    };
  }
  input(m, list) {
    if (!m.p || !Array.isArray(list) || this.phase !== "play") return;
    for (const i of list.slice(-12)) {
      if (!Array.isArray(i) || !Number.isInteger(i[0])) continue;
      const [tick, x, z, flags] = i;
      if (
        tick <= this.tick ||
        tick > this.tick + 60 ||
        !Number.isFinite(x) ||
        !Number.isFinite(z)
      )
        continue;
      m.inputs.set(tick, {
        x: Math.max(-1, Math.min(1, x)),
        z: Math.max(-1, Math.min(1, z)),
        jump: !!(flags & 1),
        dive: !!(flags & 2),
      });
    }
  }
  shove(m, quiet = false) {
    if (
      this.phase !== "play" ||
      this.tick < 0 ||
      !m.p ||
      this.tick < (m.shoveAt || 0)
    )
      return;
    m.shoveAt = this.tick + 1.4 * TICK;
    const hit = shove(this.players, m.p);
    const target = hit && this.members.find((q) => q.p === hit);
    if (quiet && !target) return;
    this.emit(null, "shove", { from: m.id, to: target ? target.id : 0 });
  }
  advance() {
    if (this.phase === "results") {
      if (--this.wait <= 0) {
        if (this.round < this.playlist.length) this.nextRound();
        else this.toLobby();
      }
      return;
    }
    if (this.phase !== "play") return;
    this.tick++;
    const t = this.tick;
    if (t <= 0) return;
    for (const m of this.members) {
      const p = m.p;
      if (!p) continue;
      let inp;
      if (m.bot) inp = botInput(this.world, p, m.brain, t);
      else {
        inp = m.inputs.get(t);
        m.inputs.delete(t);
        if (inp) {
          m.last = inp;
          m.miss = 0;
        } else {
          // Late packet: keep the last direction briefly, never repeat actions.
          m.miss = (m.miss || 0) + 1;
          inp =
            m.miss < 15 && m.socket
              ? { x: m.last.x, z: m.last.z }
              : { x: 0, z: 0 };
        }
      }
      // Rivals shove back when someone is right in front of them.
      if (
        m.bot &&
        (t + p.slot * 7) % 40 === 0 &&
        !p.done &&
        Math.random() < SHOVY[this.settings.difficulty]
      )
        this.shove(m, true);
      const done = p.done;
      if (done && t > done + 40) inp = { x: 0, z: 0 };
      step(this.world, p, inp, t);
      if (p.done && !done) {
        this.finishOrder.push(m.id);
        this.emit(null, "finish", {
          id: m.id,
          place: this.finishOrder.length,
          time: +(p.done / TICK).toFixed(2),
        });
        // The clock tightens once the podium is filled.
        if (this.finishOrder.length === Math.min(3, this.players.length))
          this.endAt = Math.min(this.endAt, t + 30 * TICK);
      }
      if (p.out && !m.outSent) {
        m.outSent = true;
        this.emit(null, "out", {
          id: m.id,
          left: this.players.filter((q) => !q.out).length,
        });
      }
      if (m.inputs?.size > 90) m.inputs.clear();
    }
    separate(this.players);
    this.world.prune(t - 3);
    const active = this.players.filter((p) => !p.done && !p.out),
      over = this.course.survival
        ? active.length <= (this.players.length > 1 ? 1 : 0)
        : !active.length;
    if (over || t >= this.endAt) this.finishRound();
  }
  finishRound() {
    const c = this.course;
    const rank = this.members.filter((m) => m.p);
    rank.sort((a, b) => {
      if (c.survival) return (b.p.out || 1e9) - (a.p.out || 1e9);
      return (
        (a.p.done || 1e9) - (b.p.done || 1e9) ||
        b.p.cp - a.p.cp ||
        a.p.z - b.p.z
      );
    });
    const table = rank.map((m, i) => {
      const finished = c.survival || m.p.done;
      m.gained = finished ? POINTS[i] || 1 : 0;
      m.score += m.gained;
      return {
        id: m.id,
        name: m.name,
        avatar: m.avatar,
        bot: !!m.bot,
        time: c.survival
          ? m.p.out
            ? +(m.p.out / TICK).toFixed(1)
            : null
          : m.p.done
            ? +(m.p.done / TICK).toFixed(2)
            : null,
        gained: m.gained,
        score: m.score,
      };
    });
    for (const m of this.members) m.outSent = false;
    this.phase = "results";
    const final = this.round >= this.playlist.length;
    this.wait = (final ? RESULTS + 5 : RESULTS) * TICK;
    this.emit(null, "results", {
      table,
      final,
      survival: c.survival,
      round: this.round,
      rounds: this.playlist.length,
      course: c.id,
      wait: this.wait / TICK,
    });
    this.sync();
  }
  toLobby() {
    this.phase = "lobby";
    this.members = this.members.filter((m) => !m.bot);
    for (const m of this.members) m.p = null;
    if (!this.members.some((m) => m.id === this.host))
      this.host = this.members[0]?.id ?? null;
    this.sync();
    this.emit(null, "tolobby", {});
  }
  housekeeping(now) {
    const grace = this.phase === "lobby" ? LOBBY_GRACE : GRACE;
    for (const m of [...this.members])
      if (!m.bot && !m.socket && m.goneAt && now - m.goneAt > grace)
        (this.remove(m), this.sync());
    return this.emptySince && now - this.emptySince > grace;
  }
  // Compact public state; each human also gets their full physics state.
  snapshot() {
    const r = (v) => Math.round(v * 100) / 100;
    const list = [];
    for (const m of this.members) {
      const p = m.p;
      if (!p) continue;
      list.push([
        m.id,
        r(p.x),
        r(p.y),
        r(p.z),
        r(p.yaw),
        r(p.vx - (p.gx || 0)),
        r(p.vy),
        r(p.vz - (p.gz || 0)),
        (p.ground ? 1 : 0) |
          (p.stun > 0 ? 2 : 0) |
          (p.dive > 0 ? 4 : 0) |
          (p.down > 0 ? 8 : 0) |
          (p.out ? 16 : 0) |
          (p.done ? 32 : 0),
      ]);
    }
    const s = { t: this.tick, p: list, e: this.endAt };
    if (this.touches.length) {
      s.x = this.touches;
      this.touches = [];
    }
    return s;
  }
}
export const clampAvatar = (a) =>
  Number.isInteger(a) && a >= 0 && a < AVATARS ? a : randomInt(AVATARS);
export { EV };
