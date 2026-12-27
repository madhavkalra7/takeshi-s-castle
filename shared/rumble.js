// Rickshaw Rumble: twelve three-wheelers in a round market yard, each with a
// clay pot on the back. Jets of water crack the pots; the windscreen keeps out
// whatever comes from the front. Three cracks and the pot is gone, and so is
// the driver. The server runs this; driving itself is predicted.
import { TICK } from "./sim.js";
import { CAR, wrap } from "./drive.js";
export const FULL = 3,
  JET = 17, // metres a second
  FAR = 0.68, // seconds a jet flies
  RELOAD = 0.55 * TICK,
  LAST = 25; // seconds before the end every pot is down to its last crack
const mates = (a, b) => a.team !== undefined && a.team === b.team;
export class Rumble {
  constructor(course, players) {
    this.course = course;
    this.players = players;
    this.hp = new Map(players.map((p) => [p.slot, FULL]));
    this.hits = new Map(players.map((p) => [p.slot, 0]));
    this.ready = new Map(players.map((p) => [p.slot, 0]));
    this.jets = [];
    this.last = false;
    // Everybody looks at the middle.
    for (const p of players) p.yaw = Math.atan2(-p.x, -p.z);
  }
  // -> the jet, for everybody to draw, or null.
  fire(p, yaw, tick) {
    if (p.out || p.stun > 0 || tick < this.ready.get(p.slot)) return null;
    if (!Number.isFinite(yaw)) return null;
    this.ready.set(p.slot, tick + RELOAD);
    // Whoever stands almost in line is meant.
    let best = null,
      near = 0.3;
    for (const q of this.players) {
      if (q === p || q.out || mates(p, q)) continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d > JET * FAR + 1) continue;
      const t = d / JET,
        off = wrap(
          Math.atan2(q.x + q.vx * t - p.x, q.z + q.vz * t - p.z) - yaw,
        );
      if (Math.abs(off) < near) ((near = Math.abs(off)), (best = off));
    }
    yaw = wrap(yaw + (best || 0));
    const jet = {
      slot: p.slot,
      x: p.x + Math.sin(yaw) * 0.9,
      z: p.z + Math.cos(yaw) * 0.9,
      yaw,
      left: FAR * TICK,
    };
    this.jets.push(jet);
    return { x: jet.x, z: jet.z, yaw };
  }
  // -> what the jets did in this tick.
  step(tick, endAt) {
    const news = [];
    if (!this.last && tick >= endAt - LAST * TICK) {
      this.last = true;
      for (const p of this.players)
        if (!p.out) this.hp.set(p.slot, Math.min(1, this.hp.get(p.slot)));
      news.push({ last: true });
    }
    this.jets = this.jets.filter((j) => {
      const dx = Math.sin(j.yaw),
        dz = Math.cos(j.yaw);
      j.x += (dx * JET) / TICK;
      j.z += (dz * JET) / TICK;
      if (--j.left <= 0) return false;
      if (
        this.course.blocks.some((b) => Math.hypot(j.x - b.x, j.z - b.z) < b.r)
      )
        return false;
      const by = this.players.find((p) => p.slot === j.slot),
        q = this.players.find(
          (p) =>
            p !== by &&
            !p.out &&
            !(by && mates(by, p)) &&
            Math.hypot(p.x - j.x, p.z - j.z) < 1.15,
        );
      if (!q) return true;
      const front = dx * Math.sin(q.yaw) + dz * Math.cos(q.yaw) < -0.5;
      q.vx += dx * 3.5;
      q.vz += dz * 3.5;
      if (front || q.safe > 0) {
        news.push({ from: j.slot, to: q.slot, hp: -1 });
        return false;
      }
      const hp = this.hp.get(q.slot) - 1;
      this.hp.set(q.slot, hp);
      this.hits.set(j.slot, this.hits.get(j.slot) + 1);
      q.safe = 2;
      if (hp <= 0) q.out = tick;
      news.push({ from: j.slot, to: q.slot, hp });
      return false;
    });
    this.bump(news);
    return news;
  }
  bump(news) {
    const on = this.players.filter((p) => !p.out);
    for (let i = 0; i < on.length; i++)
      for (let k = i + 1; k < on.length; k++) {
        const a = on[i],
          b = on[k],
          dx = b.x - a.x,
          dz = b.z - a.z,
          d = Math.hypot(dx, dz) || 1e-6,
          deep = CAR * 2 - d;
        if (deep <= 0) continue;
        const nx = dx / d,
          nz = dz / d,
          v = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        a.x -= nx * deep * 0.5;
        a.z -= nz * deep * 0.5;
        b.x += nx * deep * 0.5;
        b.z += nz * deep * 0.5;
        if (v >= 0) continue;
        a.vx += nx * v * 0.8;
        a.vz += nz * v * 0.8;
        b.vx -= nx * v * 0.8;
        b.vz -= nz * v * 0.8;
        // A boosted ram leaves the other one spinning.
        for (const [p, q, s] of [
          [a, b, 1],
          [b, a, -1],
        ])
          if (p.dive > 0 && !(q.stun > 0) && !mates(p, q) && v < -5) {
            q.stun = 0.7;
            q.vx += nx * s * 4;
            q.vz += nz * s * 4;
            q.yaw = wrap(q.yaw + s * 1.2);
            news.push({ ram: p.slot, to: q.slot });
          }
      }
  }
  // For the ranking of those who are left: cracks, then hits.
  worth(slot) {
    return this.hp.get(slot) * 100 + this.hits.get(slot);
  }
  state() {
    return [...this.hp].flat();
  }
}
