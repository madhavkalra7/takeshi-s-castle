// Kabaddi: one raider at a time crosses into the other half, touches whoever
// they can and has to be back before their breath runs out. The others grab on.
// Those who were touched sit down; every point brings a team mate back. The
// server runs this. The browser draws it from state() and the raider's pace.
import { TICK, DT } from "./sim.js";
export const LONG = 8.6, // from the middle to the back line
  WIDE = 5.4,
  SIDE = 6,
  BREATH = 16; // seconds
const READY = 2.4 * TICK,
  AFTER = 1.9 * TICK,
  TOUCH = 1.02,
  GRAB = 1.75,
  HOLD = 1.7 * TICK,
  // The raider's pace with none, one, two... holding on.
  DRAG = [1.04, 0.5, 0.26, 0.12],
  // How fast that brings them down, a second.
  WEIGH = [-0.4, 0.42, 1, 1.7];
export const teamOf = (slot) => (slot < SIDE ? 0 : 1);
const toward = (team) => (team ? -1 : 1); // where a team raids: x
// Where somebody starts, and where they sit.
export const lineUp = (slot) => {
  const t = teamOf(slot),
    i = slot % SIDE;
  return [
    -toward(t) * (3.4 + (i % 2) * 2.6),
    ((i + 0.5) / SIDE - 0.5) * 2 * (WIDE - 1),
  ];
};
export const bench = (slot) => [
  -toward(teamOf(slot)) * (LONG + 1.7),
  ((slot % SIDE) - 2.5) * 1.35,
];
export class Kabaddi {
  constructor(course, players, { humans = new Set(), first = 0 } = {}) {
    this.course = course;
    this.players = players;
    this.humans = humans;
    this.score = [0, 0];
    this.phase = 0; // 0 get ready, 1 raid, 2 what came of it
    this.at = 0;
    this.turn = first;
    this.touched = new Set();
    this.holds = new Map(); // slot -> since when
    this.tired = new Map(); // slot -> may grab again
    this.grip = 0;
    this.crossed = false;
    this.raids = new Map(players.map((p) => [p.slot, 0]));
    this.tally = new Map(
      players.map((p) => [p.slot, { touches: 0, tackles: 0 }]),
    );
    this.over = false;
    this.winner = null;
    this.line = [[], []]; // who sits, in the order they came
    for (const p of players)
      Object.assign(p, { team: teamOf(p.slot), raid: 0, sit: 0, pace: 1 });
    this.name();
  }
  team(t) {
    return this.players.filter((p) => p.team === t && !p.sit);
  }
  // Everybody gets a turn, and people twice as often as bots.
  name() {
    const list = this.team(this.turn),
      worth = (p) =>
        (this.raids.get(p.slot) + 1) / (this.humans.has(p.slot) ? 2 : 1) +
        p.slot / 100;
    this.raider = list.reduce((a, b) => (worth(b) < worth(a) ? b : a), list[0]);
  }
  // Metres into the other half; negative at home.
  depth(p = this.raider) {
    return p.x * toward(p.team);
  }
  breath(tick) {
    return Math.max(0, BREATH - (tick - this.at) / TICK);
  }
  touch(p) {
    if (this.touched.has(p.slot)) return false;
    this.touched.add(p.slot);
    this.news.push({ touch: p.slot });
    return true;
  }
  // The shove button: the raider breaks free, the others grab. -> did anything?
  push(p, tick) {
    if (this.phase !== 1 || p.sit) return false;
    const r = this.raider;
    if (p === r) {
      if (!this.holds.size) return false;
      for (const slot of this.holds.keys()) {
        const q = this.players.find((x) => x.slot === slot),
          dx = q.x - r.x,
          dz = q.z - r.z,
          d = Math.hypot(dx, dz) || 1;
        Object.assign(q, { vx: (dx / d) * 5, vz: (dz / d) * 5, stun: 0.5 });
        this.tired.set(slot, tick + 1.3 * TICK);
      }
      this.holds.clear();
      this.grip *= 0.4;
      return true;
    }
    return p.team !== r.team && this.grab(p, tick);
  }
  grab(p, tick) {
    const r = this.raider;
    if (
      !this.crossed ||
      this.holds.has(p.slot) ||
      p.stun > 0 ||
      tick < (this.tired.get(p.slot) || 0) ||
      Math.hypot(p.x - r.x, p.z - r.z) > GRAB
    )
      return false;
    this.holds.set(p.slot, tick);
    // Holding on is touching, too.
    this.touch(p);
    this.news.push({ grab: p.slot });
    return true;
  }
  sit(p) {
    if (p.sit) return;
    const [x, z] = bench(p.slot);
    Object.assign(p, {
      sit: 1,
      raid: 0,
      x,
      z,
      y: this.course.topY + 0.05,
      yaw: (-Math.sign(x) * Math.PI) / 2,
      vx: 0,
      vy: 0,
      vz: 0,
      stun: 0,
      dive: 0,
      ground: 1,
    });
    this.line[p.team].push(p);
  }
  back(p) {
    const [, z] = lineUp(p.slot);
    Object.assign(p, { sit: 0, x: -toward(p.team) * (LONG - 1), z, safe: 1 });
    p.yaw = (toward(p.team) * Math.PI) / 2;
  }
  point(team, n) {
    this.score[team] += n;
    for (let i = 0; i < n && this.line[team].length; i++)
      this.back(this.line[team].shift());
  }
  end(tick, how) {
    const r = this.raider,
      mine = r.team,
      out = how === "home" ? [...this.touched] : [r.slot],
      got = how === "home" ? out.length : 1,
      team = how === "home" ? mine : 1 - mine;
    r.raid = 0;
    r.pace = 1;
    if (how === "home") this.tally.get(r.slot).touches += got;
    else
      for (const slot of this.holds.keys()) this.tally.get(slot).tackles += 1;
    for (const slot of out) this.sit(this.players.find((p) => p.slot === slot));
    this.point(team, got);
    let all = -1;
    for (const t of [0, 1])
      if (!this.team(t).length) {
        // Nobody left: two more for the others, and everybody is back.
        all = t;
        this.score[1 - t] += 2;
        while (this.line[t].length) this.back(this.line[t].shift());
      }
    this.phase = 2;
    this.at = tick;
    this.holds.clear();
    this.grip = 0;
    this.news.push({ end: how, got, team, raider: r.slot, all });
  }
  // -> what happened in this tick.
  step(tick, endAt) {
    this.news ||= [];
    const r = this.raider;
    if (this.phase === 0 && tick >= this.at + READY) {
      this.phase = 1;
      this.at = tick;
      this.crossed = false;
      this.touched.clear();
      this.raids.set(r.slot, this.raids.get(r.slot) + 1);
      r.raid = 1;
      this.news.push({ raid: r.slot });
    } else if (this.phase === 1) this.raid(r, tick);
    else if (this.phase === 2 && tick >= this.at + AFTER) {
      if (tick >= endAt) {
        const [a, b] = this.score;
        this.winner = a === b ? -1 : +(b > a);
        this.over = true;
      } else {
        this.turn = 1 - this.turn;
        this.phase = 0;
        this.at = tick;
        this.touched.clear();
        this.name();
        this.news.push({ next: this.raider.slot });
      }
    }
    const { news } = this;
    this.news = [];
    return news;
  }
  raid(r, tick) {
    if (this.depth() > 0.7) this.crossed = true;
    if (this.crossed) {
      if (this.depth() < -0.1) return this.end(tick, "home");
      for (const p of this.team(1 - r.team)) {
        const d = Math.hypot(p.x - r.x, p.z - r.z);
        if (d < TOUCH && Math.abs(p.y - r.y) < 1.3) this.touch(p);
        // Diving at the raider is a grab as well.
        if (p.dive > 0 && d < 1.2) this.grab(p, tick);
      }
    }
    for (const [slot, since] of this.holds) {
      const p = this.players.find((x) => x.slot === slot);
      if (
        tick > since + HOLD ||
        p.stun > 0 ||
        Math.hypot(p.x - r.x, p.z - r.z) > GRAB + 0.35
      ) {
        this.holds.delete(slot);
        this.tired.set(slot, tick + 1.5 * TICK);
      }
    }
    const n = Math.min(3, this.holds.size),
      few = this.team(1 - r.team).length < 3 && n ? 2 : 1;
    r.pace = DRAG[n];
    this.grip = Math.max(0, this.grip + WEIGH[n] * few * DT);
    if (this.grip >= 1) return this.end(tick, "tackle");
    if (tick >= this.at + BREATH * TICK) this.end(tick, "breath");
  }
  mask(list) {
    let bits = 0;
    for (const slot of list) bits |= 1 << slot;
    return bits;
  }
  state() {
    return [
      this.phase,
      this.at,
      this.raider.slot,
      ...this.score,
      Math.round(this.grip * 100),
      this.mask(this.holds.keys()),
      this.mask(this.touched),
    ];
  }
}
