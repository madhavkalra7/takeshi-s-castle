import { step, DT, TICK } from "../shared/sim.js";
import { buttonAt } from "../shared/boss.js";
import { strain } from "./bots.js";
// How bots play the modes where people work together, or stand in the way.
const IDLE = { x: 0, z: 0, jump: false, dive: false };
const walk = (p, x, z, pace = 1, near = 0.3) => {
  const dx = x - p.x,
    dz = z - p.z,
    d = Math.hypot(dx, dz);
  if (d < near) return { ...IDLE };
  const k = Math.min(pace, d * 1.6) / d;
  return { ...IDLE, x: dx * k, z: dz * k };
};
// Guards: wait on the landing, then step in front of whoever comes.
const KEEN = {
  easy: { see: 5, pace: 0.66, shove: 0.35 },
  normal: { see: 8, pace: 0.9, shove: 0.75 },
  hard: { see: 9, pace: 1, shove: 1 },
};
export function guardInput(world, p, runners, level) {
  if (p.down > 0 || p.stun > 0) return { ...IDLE };
  const k = KEEN[level] || KEEN.normal,
    c = world.course.checkpoints[p.cp],
    wide = (c.w || 7) / 2 - 0.3;
  let prey = null,
    low = k.see;
  for (const q of runners) {
    if (q.down > 0 || q.done || q.stun > 0 || q.safe > 0) continue;
    if (q.z < c.p[2] - 3.4 || Math.abs(q.y - p.y) > 1.5) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < low) ((low = d), (prey = q));
  }
  const home = p.slot % 2 ? 1 : -1;
  if (!prey) {
    const go = walk(p, home * 1.1, c.p[2] + 0.4, 0.6);
    if (!go.x && !go.z) p.yaw = 0;
    return go;
  }
  // On the landing only: chasing further is how guards get wet.
  const x = Math.max(-wide, Math.min(wide, prey.x + prey.vx * 0.2)),
    z = Math.max(c.p[2] - 2.6, Math.min(c.p[2] + 2.8, prey.z + prey.vz * 0.2));
  return walk(p, x, z, k.pace, 0.1);
}
export const guardShoves = (level, rand) =>
  rand() < (KEEN[level] || KEEN.normal).shove;

// Two's Company: hold the plate for the other one, go when it is held for you.
// -> an input, or null to run on like everybody else.
export function duoInput(world, p, mate, brain, tick) {
  const { stations } = world.course;
  if (p.down > 0 || p.stun > 0 || p.done) return null;
  for (const s of stations) {
    const before = p.z > s.near - 0.2,
      waits = mate && !mate.done && mate.z > s.near - 0.2;
    if (!before && !waits) continue;
    // Not there yet.
    if (before && p.z > s.a[2] + 6.2) return null;
    if (!before && p.z < s.far - 7.2) return null; // too late to help
    // On the way across.
    if (!before && p.z > s.far) return walk(p, 0, s.far - 1.4, 1, 0);
    if (!before) return walk(p, s.b[0], s.b[2], 0.9);
    const hit = world.touchedAt(s.id, tick),
      open =
        hit !== undefined &&
        (tick - hit) / TICK < world.course.parts[s.id].motion.hold - 0.35,
      on = (q) => mate && Math.hypot(mate.x - q[0], mate.z - q[2]) < 1;
    const gate = () =>
      Math.abs(p.x) > 0.35 && p.z > s.near + 0.9
        ? walk(p, 0, s.near + 1.3, 1, 0)
        : { ...IDLE, x: -p.x, z: -1 };
    if (waits) {
      // Both on this side: whoever is not on the plate goes.
      if (on(s.a)) return open ? gate() : walk(p, 0, s.near + 1.5);
      return walk(p, s.a[0], s.a[2], 0.9);
    }
    // The other one is over there and should hold it for us.
    return open && on(s.b) ? gate() : walk(p, 0, s.near + 1.5);
  }
  return null;
}

// The Grinder: to the nearest lit button, over the arms and out of the shots.
const SKILL = {
  easy: { think: 0.4, pace: 0.8, push: 0.12 },
  normal: { think: 0.26, pace: 0.92, push: 0.18 },
  hard: { think: 0.15, pace: 1, push: 0.3 },
};
const scratch = {};
export const bossPush = (level, rand) =>
  rand() < (SKILL[level] || SKILL.normal).push;
export function bossInput(boss, world, p, brain, tick, level, rand) {
  if (p.out || p.down > 0 || p.stun > 0) return { ...IDLE };
  if (tick < brain.next) return { ...brain.input, jump: false, dive: false };
  const k = SKILL[level] || SKILL.normal;
  brain.next =
    tick + Math.round((k.think * strain.k * (0.7 + rand() * 0.6)) / DT);
  // The lit ones are shared out, or all would crowd round the same.
  let goal = null,
    low = Infinity;
  for (const i of boss.lit.keys()) {
    const [x, z] = buttonAt(i),
      d =
        Math.hypot(p.x - x, p.z - z) +
        boss.players.filter(
          (q) => q !== p && Math.hypot(q.x - x, q.z - z) < 1.6,
        ).length *
          1.5;
    if (d < low) ((low = d), (goal = [x * 1.18, z * 1.18]));
  }
  goal ||= [Math.sin(p.slot) * 5.4, Math.cos(p.slot) * 5.4];
  let best = -Infinity,
    pick = { ...IDLE };
  const attempt = (a, power, jump) => {
    const inp = {
      x: Math.sin(a) * power,
      z: Math.cos(a) * power,
      jump,
      dive: false,
    };
    Object.assign(scratch, p);
    for (let i = 1; i <= 16; i++) {
      step(world, scratch, inp, tick + i * 2, DT * 2, true);
      inp.jump = false;
      if (scratch.stun > 0 || scratch.down > 0) break;
    }
    const v =
      -Math.hypot(scratch.x - goal[0], scratch.z - goal[1]) -
      (scratch.down > 0 ? 60 : scratch.stun > 0 ? 9 : 0) -
      Math.max(0, Math.hypot(scratch.x, scratch.z) - 8.6) * 6 -
      (jump ? 0.25 : 0);
    if (v > best) ((best = v), (pick = { ...inp, jump }));
  };
  const to = Math.atan2(goal[0] - p.x, goal[1] - p.z);
  attempt(0, 0, false);
  attempt(0, 0, true);
  for (const a of [0, 0.6, -0.6, 1.5, -1.5, Math.PI]) {
    attempt(to + a, k.pace, false);
    if (Math.abs(a) < 1) attempt(to + a, k.pace, true);
  }
  brain.input = pick;
  return pick;
}
