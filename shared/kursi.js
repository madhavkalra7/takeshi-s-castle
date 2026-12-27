// Kursi: the music plays and there is nothing to stand on. It stops, stools
// come up all over the floor, one too few, and whoever has none is out.
import { TICK } from "./sim.js";
export const FIELD = 9.4,
  STOOL = 0.55, // how high one stands on it
  RUSH = 7 * TICK;
const REST = 2 * TICK,
  APART = 2.4,
  NEAR = 0.85;
export class Kursi {
  // keep: how many go on to the next round, or 0.
  constructor(course, players, { keep = 0, random = Math.random } = {}) {
    this.course = course;
    this.players = players;
    this.keep = Math.max(1, keep);
    this.random = random;
    this.phase = 0; // 0 music, 1 the rush, 2 everybody stands
    this.at = 0;
    this.stools = []; // [x, z, slot or -1]
    this.play();
  }
  get left() {
    return this.players.filter((p) => !p.out);
  }
  play() {
    this.phase = 0;
    this.long = (3.6 + this.random() * 4.4) * TICK;
  }
  lay() {
    const n = this.left.length,
      // Two at a time while there are many, but never more than have to go.
      gone = Math.min(n > 8 && n - this.keep > 1 ? 2 : 1, n - this.keep),
      want = Math.max(1, n - Math.max(1, gone));
    this.stools = [];
    const spot = () => (this.random() - 0.5) * 2 * (FIELD - 1.2);
    for (let tries = 0; this.stools.length < want && tries < 4000; tries++) {
      const x = spot(),
        z = spot(),
        // Fair at first, and if that is impossible at least somewhere.
        wide = tries < 1500 ? 2 : tries < 3000 ? 1 : 0;
      if (this.stools.some((s) => Math.hypot(s[0] - x, s[1] - z) < APART))
        continue;
      if (this.left.some((p) => Math.hypot(p.x - x, p.z - z) < wide)) continue;
      this.stools.push([x, z, -1]);
    }
  }
  // -> what happened: {stop: n}, {seat: slot}, {end: [slots]}, {play: true}
  step(tick) {
    const news = [];
    if (this.phase === 0 && tick >= this.at + this.long) {
      this.lay();
      this.phase = 1;
      this.at = tick;
      news.push({ stop: this.stools.length });
    } else if (this.phase === 1) {
      for (const s of this.stools) {
        if (s[2] >= 0) continue;
        let best = null,
          near = NEAR;
        for (const p of this.left) {
          if (p.sit || p.stun > 0) continue;
          const d = Math.hypot(p.x - s[0], p.z - s[1]);
          if (d < near) ((near = d), (best = p));
        }
        if (!best) continue;
        s[2] = best.slot;
        Object.assign(best, {
          sit: 1,
          x: s[0],
          z: s[1],
          y: this.course.topY + STOOL,
          vx: 0,
          vy: 0,
          vz: 0,
          dive: 0,
          ground: 1,
        });
        news.push({ seat: best.slot });
      }
      if (this.stools.every((s) => s[2] >= 0) || tick >= this.at + RUSH) {
        const end = this.left.filter((p) => !p.sit);
        for (const p of end) p.out = tick;
        this.phase = 2;
        this.at = tick;
        news.push({ end: end.map((p) => p.slot) });
      }
    } else if (this.phase === 2 && tick >= this.at + REST) {
      for (const p of this.players) if (p.sit) ((p.sit = 0), (p.safe = 0.5));
      this.stools = [];
      this.at = tick;
      this.play();
      news.push({ play: true });
    }
    return news;
  }
  state() {
    return [
      this.phase,
      this.at,
      ...this.stools.flatMap(([x, z, s]) => [+x.toFixed(2), +z.toFixed(2), s]),
    ];
  }
}
