import { step, DT } from "../shared/sim.js";
// Bots plan by rolling the real physics forward for a handful of candidate
// moves and keeping the one that makes the most progress without a dunking.
const ANGLES = [0, 0.45, -0.45, 1, -1];
const scratch = {};
export const BOT_NAMES = [
  "Rook",
  "Juno",
  "Mako",
  "Pip",
  "Vega",
  "Bram",
  "Tilly",
  "Otis",
  "Wren",
  "Gus",
  "Indy",
  "Sol",
];
const SKILL = { easy: [0.42, 0.3], normal: [0.26, 0.13], hard: [0.15, 0.03] };
export function newBrain(difficulty = "normal") {
  const [think, slip] = SKILL[difficulty] || SKILL.normal;
  return {
    next: 0,
    input: { x: 0, z: 0, jump: false, dive: false },
    think,
    slip,
    lane: null,
    laneKey: null,
    stuck: 0,
    lastZ: 0,
    lazy: 0.82 + Math.random() * 0.18,
  };
}
export function botInput(world, p, brain, tick, rand = Math.random) {
  const idle = { x: 0, z: 0, jump: false, dive: false };
  if (p.out || p.down > 0 || p.stun > 0 || p.done) return idle;
  if (tick < brain.next) return { ...brain.input, jump: false, dive: false };
  brain.next = tick + Math.round((brain.think * (0.7 + rand() * 0.6)) / DT);
  const course = world.course;
  let tx, tz;
  if (course.id === "fallthrough") {
    // Hold one tile until just before it drops, then move to a fresh one.
    const q = brain.tile,
      hit = q && world.touchedAt(q.id, tick);
    if (
      !q ||
      Math.abs(q.p[1] + 0.2 - p.y) > 2 ||
      (hit !== undefined && tick - hit > (q.motion.delay - 0.55) / DT)
    ) {
      let low = Infinity;
      for (const t of course.parts) {
        if (
          t.layer === undefined ||
          Math.abs(t.p[1] + 0.2 - p.y) > 2 ||
          world.touchedAt(t.id, tick) !== undefined
        )
          continue;
        const d =
          Math.hypot(t.p[0] - p.x, t.p[2] - p.z) +
          rand() * (1 + brain.slip * 12);
        if (d < low) ((low = d), (brain.tile = t));
      }
    }
    [tx, tz] = brain.tile ? [brain.tile.p[0], brain.tile.p[2]] : [0, 0];
  } else if (course.survival) {
    if (!brain.roam || tick > brain.roamUntil) {
      const a = rand() * 6.28,
        r = course.id === "crossfire" ? 1.5 : 1.5 + rand() * 4;
      brain.roam = [Math.sin(a) * r, Math.cos(a) * r];
      brain.roamUntil = tick + 90 + rand() * 120;
    }
    [tx, tz] = brain.roam;
  } else {
    const hint = course.hints.find((h) => p.z <= h.z0 + 2 && p.z > h.z1);
    let x = p.x * 0.6;
    if (hint) {
      if (brain.laneKey !== hint) {
        brain.laneKey = hint;
        brain.lane = hint.xs[Math.floor(rand() * hint.xs.length)];
        brain.tried = 0;
      }
      if (tick > brain.stuck + 70) {
        if (brain.lastZ - p.z < 0.6 && hint.xs.length > 1) {
          const other = hint.xs.filter((v) => v !== brain.lane);
          brain.lane = other[Math.floor(rand() * other.length)];
          brain.back = tick + 20;
        }
        brain.stuck = tick;
        brain.lastZ = p.z;
      }
      x = brain.lane + (hint.xs.length === 1 ? ((p.slot % 3) - 1) * 0.7 : 0);
    }
    tx = x;
    tz = p.z - (Math.abs(x - p.x) > 1.2 ? 2.2 : 6);
  }
  const base = Math.atan2(tx - p.x, tz - p.z),
    far = Math.hypot(tx - p.x, tz - p.z);
  let best = -Infinity,
    pick = idle;
  const horizon = 27;
  const tryMove = (angle, power, jump, dive) => {
    const inp = {
      x: Math.sin(base + angle) * power,
      z: Math.cos(base + angle) * power,
      jump,
      dive,
    };
    Object.assign(scratch, p);
    let score = 0;
    for (let i = 1; i <= horizon; i++) {
      step(world, scratch, inp, tick + i * 2, DT * 2, true);
      inp.jump = inp.dive = false;
      if (scratch.stun > 0.5) {
        score -= 9 - i * 0.1;
        break;
      }
      if (scratch.down > 0) {
        score -= 16 - i * 0.2;
        break;
      }
    }
    if (!scratch.ground && scratch.down <= 0)
      score -= world
        .near(scratch.z)
        .some(
          (q) =>
            !q.hit &&
            !q.pass &&
            Math.abs(q.p[2] - scratch.z) < q.br &&
            Math.abs(q.p[0] - scratch.x) < q.br &&
            q.p[1] < scratch.y + 0.3,
        )
        ? 0.4
        : 7;
    if (course.survival) {
      score -=
        Math.hypot(scratch.x - tx, scratch.z - tz) * 0.22 +
        Math.max(
          0,
          Math.hypot(scratch.x, scratch.z) -
            (course.id === "fallthrough" ? 11 : 6.5),
        ) *
          2;
      if (course.id === "fallthrough") score += scratch.y * 1.5;
    } else score += p.z - scratch.z - Math.abs(scratch.x - tx) * 0.6;
    if (jump) score -= 0.25;
    if (dive) score -= 0.8;
    if (score > best) {
      best = score;
      pick = { ...inp, jump, dive };
    }
  };
  if (rand() < brain.slip) {
    pick = {
      x: Math.sin(base) * 0.9,
      z: Math.cos(base) * 0.9,
      jump: rand() < 0.3,
      dive: false,
    };
  } else {
    for (const a of ANGLES) {
      tryMove(a, brain.lazy, false, false);
      tryMove(a, brain.lazy, true, false);
    }
    tryMove(0, 0, false, false);
    tryMove(0, 0, true, false);
    tryMove(Math.PI, 0.8, false, false);
    if (far > 3 && rand() < 0.3) tryMove(0, 1, false, true);
  }
  brain.input = pick;
  return pick;
}
