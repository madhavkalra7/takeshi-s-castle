// Crown Chase: hold the crown as long as you can. Anyone who touches the king
// takes it. In the water it is lost, and waits in the middle again.
import { TICK } from "./sim.js";
const REACH = 1,
  SAFE = 1.6 * TICK; // a new king gets a moment to run
export const GOAL_TIME = 20, // seconds that win at once
  HEAVY = 0.95; // a crown is heavy
export class Crown {
  constructor(course, players) {
    this.players = players;
    this.home = [0, course.topY + course.stage, 0];
    this.king = null;
    this.got = 0;
    this.won = null;
    this.held = new Map(players.map((p) => [p.slot, 0]));
    for (const p of players) ((p.crown = 0), (p.pace = 1));
  }
  put(p, tick) {
    if (this.king) Object.assign(this.king, { crown: 0, pace: 1 });
    this.king = p;
    this.got = tick;
    if (p) Object.assign(p, { crown: 1, pace: HEAVY });
  }
  // -> {to, from} when it changes hands (slots, null for the middle), or null.
  step(tick) {
    const { king } = this;
    if (this.won !== null) return null;
    if (king && king.down > 0) {
      this.put(null, tick);
      return { from: king.slot, to: null };
    }
    if (king) {
      const n = this.held.get(king.slot) + 1;
      this.held.set(king.slot, n);
      if (n >= GOAL_TIME * TICK) {
        this.won = king.slot;
        return null;
      }
      if (tick < this.got + SAFE) return null;
    }
    const at = king || { x: this.home[0], y: this.home[1], z: this.home[2] };
    let best = null,
      near = REACH;
    for (const p of this.players) {
      if (p === king || p.down > 0 || p.out || p.stun > 0) continue;
      if (king && p.team !== undefined && p.team === king.team) continue;
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      if (d < near && Math.abs(p.y - at.y) < 1.4) ((near = d), (best = p));
    }
    if (!best) return null;
    this.put(best, tick);
    return { from: king ? king.slot : null, to: best.slot };
  }
  seconds(slot) {
    return this.held.get(slot) / TICK;
  }
  // The king's slot or -1, then what everybody has, in tenths of a second.
  state() {
    return [
      this.king ? this.king.slot : -1,
      ...[...this.held].flatMap(([slot, n]) => [slot, Math.round(n / 6)]),
    ];
  }
}
