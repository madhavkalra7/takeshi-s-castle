// How a rickshaw drives. On its own, because sim.js needs it as well.
export const YARD = 14.5,
  CAR = 1;
const TOP = 7.4,
  BOOST = 13.5;
export const YARD_BLOCKS = [
  { x: 0, z: 0, r: 2.1 },
  ...[0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2 + 0.785;
    return { x: Math.sin(a) * 7.6, z: Math.cos(a) * 7.6, r: 1.15 };
  }),
];
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// One tick of a rickshaw: it goes where it points, and slides a little.
// -> did it just boost?
export function drive(course, p, input, dt) {
  for (const k of ["stun", "safe", "diveCd", "dive"])
    p[k] = Math.max(0, p[k] - dt);
  p.y = course.topY;
  p.vy = 0;
  p.ground = 1;
  const free = p.stun <= 0,
    il = free ? Math.min(1, Math.hypot(input.x, input.z)) : 0;
  let off = 0;
  if (il > 0.1) {
    off = wrap(Math.atan2(input.x, input.z) - p.yaw);
    const turn = 4.2 * dt;
    p.yaw = wrap(p.yaw + Math.max(-turn, Math.min(turn, off)));
  }
  const sx = Math.sin(p.yaw),
    cz = Math.cos(p.yaw);
  let boosted = false,
    f = p.vx * sx + p.vz * cz,
    s = p.vx * cz - p.vz * sx;
  if (free && (input.dive || input.jump) && p.diveCd <= 0) {
    p.dive = 0.4;
    p.diveCd = 2.6;
    f = BOOST;
    boosted = true;
  }
  const want = il > 0.1 ? TOP * il * Math.max(0.4, Math.cos(off)) : 0,
    rate = (p.dive > 0 ? 3 : free ? 17 : 5) * dt;
  f += Math.max(-rate, Math.min(rate, want - f));
  s *= Math.exp(-(free ? 6 : 2.5) * dt);
  p.vx = sx * f + cz * s;
  p.vz = cz * f - sx * s;
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  const out = (nx, nz, deep) => {
    p.x += nx * deep;
    p.z += nz * deep;
    const v = p.vx * nx + p.vz * nz;
    if (v < 0) {
      p.vx -= nx * v * 1.35;
      p.vz -= nz * v * 1.35;
    }
  };
  for (const b of course.blocks) {
    const dx = p.x - b.x,
      dz = p.z - b.z,
      d = Math.hypot(dx, dz) || 1e-6;
    if (d < b.r + CAR) out(dx / d, dz / d, b.r + CAR - d);
  }
  const d = Math.hypot(p.x, p.z);
  if (d > YARD - CAR) out(-p.x / d, -p.z / d, d - YARD + CAR);
  return boosted;
}
