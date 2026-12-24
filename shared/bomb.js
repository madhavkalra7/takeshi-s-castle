// Bomb Tag: whoever holds a bomb when the fuse runs out is out. A touch hands it
// on. The server runs this; the client only draws it, and knows from `pace` that
// a holder runs a little faster.
import { TICK } from "./sim.js";
const REACH = 0.98,
  FIRST = 3 * TICK, // running apart, before the first bombs
  PAUSE = 2.2 * TICK, // between a bang and the next bombs
  HOLD = 0.45 * TICK, // nobody can hand it on sooner
  BACK = 1.6 * TICK, // nor straight back
  BLAST = 3.2;
export const FUSE = [15, 9]; // seconds: the first bombs, the last ones
export const CARRY = 1.1; // a holder's pace
export class Bomb {
  constructor(players, random = Math.random) {
    this.players = players;
    this.random = random;
    this.wave = 0;
    this.lit = 0; // when the present bombs were handed out
    this.at = 0; // when they go off
    this.next = FIRST;
    for (const p of players) ((p.bomb = 0), (p.pace = 1));
  }
  alive() {
    return this.players.filter((p) => !p.out);
  }
  give(p, tick, from = -1) {
    Object.assign(p, { bomb: 1, pace: CARRY });
    p.got = tick;
    p.from = from;
  }
  take(p) {
    Object.assign(p, { bomb: 0, pace: 1 });
  }
  // Returns what happened: {pass: [[from, to]], boom: [slots]}, or null.
  step(tick) {
    const alive = this.alive(),
      news = { pass: [], boom: [] };
    if (alive.length < 2) {
      for (const p of alive) this.take(p);
      this.at = 0;
      return null;
    }
    if (!this.at) {
      if (tick < this.next) return null;
      this.light(alive, tick);
      return { ...news, lit: true };
    }
    // Someone who went into the water took the bomb along: another one gets it.
    if (!alive.some((p) => p.bomb)) this.light(alive, tick, this.at);
    if (tick >= this.at) {
      for (const p of alive.filter((q) => q.bomb)) {
        this.take(p);
        p.out = tick;
        news.boom.push(p.slot);
        for (const q of alive) {
          const dx = q.x - p.x,
            dz = q.z - p.z,
            d = Math.hypot(dx, dz);
          if (q === p || q.out || q.bomb || q.down > 0 || d > BLAST) continue;
          const k = 9 * (1 - (d / BLAST) * 0.6);
          q.vx = (dx / (d || 1)) * k;
          q.vz = (dz / (d || 1)) * k;
          q.vy = 4;
          q.stun = 0.8;
          q.safe = 1.2;
          q.dive = q.ground = 0;
          q.jumped = 1;
        }
      }
      this.at = 0;
      this.next = tick + PAUSE;
      return news;
    }
    for (const a of alive) {
      if (!a.bomb || a.down > 0 || a.stun > 0 || tick < a.got + HOLD) continue;
      let best = null,
        near = REACH;
      for (const b of alive) {
        if (b === a || b.bomb || b.down > 0) continue;
        if (a.team !== undefined && a.team === b.team) continue;
        if (b.slot === a.from && tick < a.got + BACK) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < near && Math.abs(a.y - b.y) < 1.4) ((near = d), (best = b));
      }
      if (!best) continue;
      this.take(a);
      this.give(best, tick, a.slot);
      news.pass.push([a.slot, best.slot]);
    }
    return news.pass.length ? news : null;
  }
  light(alive, tick, at) {
    const n = alive.length > 8 ? 3 : alive.length > 4 ? 2 : 1,
      pool = alive.filter((p) => p.down <= 0);
    if (!pool.length) return;
    // Bombs go to people who can be blamed for nothing: at random.
    for (let i = 0; i < n && pool.length > 1; i++)
      this.give(
        pool.splice(Math.floor(this.random() * pool.length), 1)[0],
        tick,
      );
    if (!alive.some((p) => p.bomb)) this.give(pool[0], tick);
    this.lit = tick;
    const [slow, fast] = FUSE;
    this.at = at || tick + Math.max(fast, slow - this.wave * 1.2) * TICK;
    if (!at) this.wave++;
  }
  // [when they were lit, when they go off], in ticks.
  state() {
    return this.at ? [this.lit, Math.round(this.at)] : [0, 0];
  }
}
