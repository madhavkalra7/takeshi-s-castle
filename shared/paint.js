// Colour Riot: whoever walks over a tile paints it. One's own colour is quick
// underfoot, everybody else's is sticky, and a bucket covers a whole patch.
// When time is up, the most tiles win.
import { TICK } from "./sim.js";
export const N = 16,
  TILE = 1.3,
  HALF = (N * TILE) / 2;
const BUCKETS = 3,
  AGAIN = 7 * TICK,
  SPLAT = 2.75;
export const cellAt = (x, z) => {
  const i = Math.floor((x + HALF) / TILE),
    j = Math.floor((z + HALF) / TILE);
  return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i;
};
export const cellPos = (c) => [
  ((c % N) + 0.5) * TILE - HALF,
  (Math.floor(c / N) + 0.5) * TILE - HALF,
];
export class Paint {
  constructor(course, players, random = Math.random) {
    this.course = course;
    this.players = players;
    this.random = random;
    this.floor = new Array(N * N).fill(-1);
    this.fresh = [];
    this.buckets = [];
    this.next = 4 * TICK;
    for (const p of players) p.pace = 1;
  }
  // Teams share a colour: the number of their first slot stands for it.
  colour(p) {
    return p.team === undefined ? p.slot : p.team;
  }
  put(cell, c) {
    if (cell < 0 || this.floor[cell] === c) return;
    this.floor[cell] = c;
    this.fresh.push(cell, c);
  }
  splat(x, z, c, r) {
    for (let i = 0; i < N * N; i++) {
      const [a, b] = cellPos(i);
      if (Math.hypot(a - x, b - z) < r) this.put(i, c);
    }
  }
  // -> who emptied a bucket, as [slot, x, z].
  step(tick) {
    const news = [];
    for (const p of this.players) {
      const cell = cellAt(p.x, p.z),
        c = this.colour(p);
      if (cell < 0 || p.stun > 0) continue;
      const was = this.floor[cell];
      p.pace = was === c ? 1.12 : was < 0 ? 1 : 0.84;
      if (p.dive > 0) this.splat(p.x, p.z, c, TILE * 1.05);
      else if (p.ground) this.put(cell, c);
      const k = this.buckets.findIndex((b) => {
        const [x, z] = cellPos(b);
        return Math.hypot(p.x - x, p.z - z) < 0.95;
      });
      if (k < 0) continue;
      const [x, z] = cellPos(this.buckets.splice(k, 1)[0]);
      this.splat(x, z, c, SPLAT);
      this.next = Math.max(this.next, tick + AGAIN / 2);
      news.push([p.slot, x, z]);
    }
    if (tick >= this.next && this.buckets.length < BUCKETS) {
      const free = [];
      for (let i = 0; i < N * N; i++) {
        const [x, z] = cellPos(i);
        if (this.players.every((p) => Math.hypot(p.x - x, p.z - z) > 2.4))
          free.push(i);
      }
      if (free.length)
        this.buckets.push(free[Math.floor(this.random() * free.length)]);
      this.next = tick + AGAIN / (this.buckets.length < 2 ? 2 : 1);
    }
    return news;
  }
  count(c) {
    return this.floor.reduce((n, v) => n + (v === c), 0);
  }
  worth(slot) {
    const p = this.players.find((q) => q.slot === slot);
    return p ? this.count(this.colour(p)) : 0;
  }
  state() {
    return this.buckets;
  }
}
