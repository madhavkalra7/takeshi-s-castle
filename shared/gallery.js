// Balloon Gallery: everybody stands still and shoots at what drifts past.
// Where a target is follows from the seed and the clock alone; the server only
// says which ones are gone.
import { TICK } from "./sim.js";
export const WIDE = 15,
  LOADED = 0.36 * TICK,
  KINDS = [
    { name: "balloon", points: 1, r: 0.56 },
    { name: "star", points: 3, r: 0.44 },
    { name: "bomb", points: -2, r: 0.6 },
  ],
  STREAK = 3; // from the third in a row each is worth one more
export const LANES = [
  { z: -4.5, y: 0.9, v: 3, gap: 1.9 },
  { z: -7, y: 2.6, v: -3.8, gap: 2 },
  { z: -9.5, y: 4.4, v: 4.6, gap: 2.1 },
  { z: -12, y: 6.3, v: -5.4, gap: 2.3 },
  { z: -14.5, y: 3.4, v: 6.4, gap: 2.6 },
];
const hash = (a, b, c) => {
  let h = Math.imul(a ^ 0x9e3779b9, 2654435761) ^ Math.imul(b + 7, 1597334677);
  h = Math.imul(h ^ (c + 1013) ^ (h >>> 15), 3812015801);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
export const kindOf = (seed, lane, n) => {
  const k = hash(seed, lane, n);
  return k < 0.12 ? 1 : k < 0.22 ? 2 : 0;
};
// Everything in sight, t seconds after GO.
export function targetsAt(course, t) {
  const list = [];
  LANES.forEach((l, lane) => {
    const run = Math.abs(l.v) * t,
      lo = Math.ceil((run - 2 * WIDE) / l.gap),
      hi = Math.floor(run / l.gap);
    for (let n = lo; n <= hi; n++) {
      const along = run - n * l.gap - WIDE;
      list.push({
        id: (n + 1000) * 8 + lane,
        kind: kindOf(course.seed, lane, n),
        x: along * Math.sign(l.v),
        y: course.topY + l.y + Math.sin(t * 1.6 + n * 1.9) * 0.32,
        z: l.z,
      });
    }
  });
  return list;
}
// What a line of sight meets, with a little help. `gone` holds what has burst.
export function aim(course, gone, from, way, t) {
  let best = null,
    low = 1;
  for (const q of targetsAt(course, t)) {
    if (gone.has(q.id)) continue;
    const dx = q.x - from[0],
      dy = q.y - from[1],
      dz = q.z - from[2],
      far = dx * way[0] + dy * way[1] + dz * way[2];
    if (far < 1) continue;
    const off = Math.hypot(
        dx - way[0] * far,
        dy - way[1] * far,
        dz - way[2] * far,
      ),
      // Nobody is helped to hit a bomb.
      k = off / (KINDS[q.kind].r + (q.kind === 2 ? -0.08 : 0.012 * far));
    if (k < low) ((low = k), (best = q));
  }
  return best;
}
export class Gallery {
  constructor(course, players) {
    this.course = course;
    this.players = players;
    this.gone = new Set();
    this.points = new Map(players.map((p) => [p.slot, 0]));
    this.row = new Map(players.map((p) => [p.slot, 0]));
    this.ready = new Map(players.map((p) => [p.slot, 0]));
    for (const p of players) p.yaw = Math.PI;
  }
  // shot: [x, y, z, dx, dy, dz, tick] -> what came of it, or null.
  fire(p, shot, tick) {
    if (!Array.isArray(shot) || shot.length !== 7) return null;
    if (!shot.every(Number.isFinite) || tick < this.ready.get(p.slot))
      return null;
    const from = shot.slice(0, 3),
      l = Math.hypot(shot[3], shot[4], shot[5]);
    if (l < 0.5 || Math.hypot(from[0] - p.x, from[1] - p.y, from[2] - p.z) > 7)
      return null;
    // A little early or late, as far as a slow connection explains it.
    this.ready.set(p.slot, tick + LOADED - 3);
    const way = shot.slice(3, 6).map((v) => v / l),
      at = Math.max(tick - 40, Math.min(tick + 40, shot[6])),
      hit = aim(this.course, this.gone, from, way, at / TICK);
    p.yaw = Math.atan2(way[0], way[2]);
    if (!hit) {
      this.row.set(p.slot, 0);
      return { way, target: 0 };
    }
    this.gone.add(hit.id);
    const good = hit.kind !== 2,
      row = good ? this.row.get(p.slot) + 1 : 0,
      points = KINDS[hit.kind].points + (row >= STREAK ? 1 : 0);
    this.row.set(p.slot, row);
    this.points.set(p.slot, Math.max(0, this.points.get(p.slot) + points));
    return { way, target: hit.id, kind: hit.kind, points, row };
  }
  worth(slot) {
    return this.points.get(slot);
  }
  state() {
    return [...this.points].flat();
  }
}
