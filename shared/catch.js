// Pakdam-Pakdai: one or two catchers at first, and whoever they touch catches
// too. The last ones free win; the first catchers win when nobody is. A catcher
// is marked like a bomb holder, so the snapshots and the bots know them already.
import { TICK } from "./sim.js";
const REACH = 0.92,
  FIRST = 4 * TICK, // running apart
  FRESH = 2.4 * TICK; // a new catcher needs a moment
// A catcher's pace: as fast as the rest, and faster late in the game.
const chase = (tick) =>
  1 + 0.16 * Math.max(0, Math.min(1, (tick / TICK - 30) / 45));
export class Catch {
  constructor(players, random = Math.random) {
    this.players = players;
    this.random = random;
    this.all = true; // no teams in here, for the bots
    this.caught = new Map(); // slot -> tick, 0 for the first ones
    this.count = new Map(players.map((p) => [p.slot, 0]));
    for (const p of players) ((p.bomb = 0), (p.pace = 1));
  }
  get free() {
    return this.players.filter((p) => !p.bomb);
  }
  turn(p, tick, first) {
    Object.assign(p, { bomb: 1, pace: chase(tick) });
    p.got = tick;
    this.caught.set(p.slot, first ? 0 : tick);
  }
  // -> {first: [slots]} or {pass: [[from, to]]}, or null.
  step(tick) {
    if (tick < FIRST) return null;
    if (!this.caught.size) {
      const pool = [...this.players],
        n = pool.length > 9 ? 2 : 1,
        first = [];
      while (first.length < n && pool.length > 1) {
        const [p] = pool.splice(Math.floor(this.random() * pool.length), 1);
        this.turn(p, tick, true);
        first.push(p.slot);
      }
      return { first };
    }
    const pass = [];
    for (const a of this.players) {
      if (!a.bomb) continue;
      a.pace = chase(tick);
      if (a.stun > 0 || tick < a.got + FRESH) continue;
      for (const b of this.players) {
        if (b.bomb || Math.abs(a.y - b.y) > 1.4) continue;
        if (Math.hypot(a.x - b.x, a.z - b.z) > REACH) continue;
        this.turn(b, tick);
        this.count.set(a.slot, this.count.get(a.slot) + 1);
        pass.push([a.slot, b.slot]);
      }
    }
    return pass.length ? { pass } : null;
  }
  over() {
    return this.caught.size > 0 && !this.free.length;
  }
  // How long somebody did well, in ticks, for the ranking.
  worth(slot, tick) {
    const at = this.caught.get(slot);
    if (at === undefined) return 1e9;
    if (at) return at;
    // The first catchers are measured by their catches.
    return this.free.length
      ? (tick * this.count.get(slot)) / Math.max(2, this.players.length / 2)
      : 1e9;
  }
  state() {
    return [this.free.length, this.caught.size];
  }
}
