import {
  step,
  spawnPoint,
  TICK,
  DT,
  GRAVITY,
  EGG_DROP,
  windAt,
} from "../shared/sim.js";
// Bots plan by rolling the real physics forward for a handful of candidate
// moves and keeping the one that makes the most progress without a dunking.
const ANGLES = [0, 0.45, -0.45, 1, -1];
const scratch = {};
// Planning is most of the server's work. When it falls behind, bots think less
// often, so that people never feel it: 1 is normal, 2.5 the most.
export const strain = { k: 1 };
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
// Seconds between thoughts, share of careless moves, and how many seconds the
// laziest rest on each ledge of a climb.
const SKILL = {
  easy: [0.42, 0.3, 5],
  normal: [0.26, 0.13, 9],
  hard: [0.15, 0.03, 6.5],
};
// With an egg to carry: their pace, and how many seconds they may dawdle at
// each nest.
const CARE = { easy: [0.5, 14], normal: [0.6, 10], hard: [0.85, 3] };
export function newBrain(difficulty = "normal") {
  const [think, slip, breath] = SKILL[difficulty] || SKILL.normal;
  return {
    next: 0,
    input: { x: 0, z: 0, jump: false, dive: false },
    think,
    slip,
    breath,
    lane: null,
    laneKey: null,
    stuck: 0,
    lastZ: 0,
    lazy: 0.82 + Math.random() * 0.18,
    care: CARE[difficulty] || CARE.normal,
  };
}
// What it is worth to be in the air with an egg: nothing good over water, and
// worst when the drop to whatever is below would break it.
function risk(world, p, tick) {
  let floor = -1;
  for (const q of world.around(p.x, p.z)) {
    if (q.hit || q.shape === "sphere") continue;
    const o = world.poseAt(q, tick),
      [w, h, d] = q.s || [q.r, q.h / 2, q.r],
      a = q.rot[0],
      top = o.y + h / Math.cos(a) - (p.z - o.z) * Math.tan(a);
    if (Math.abs(p.x - o.x) < w && Math.abs(p.z - o.z) < d && top < p.y + 0.3)
      floor = Math.max(floor, top);
  }
  if (floor < 0) return 7;
  const v = p.vy * p.vy + 2 * GRAVITY * (p.y - floor);
  return v > EGG_DROP * EGG_DROP * 0.96 ? 14 : 0.4;
}
export function botInput(world, p, brain, tick, rand = Math.random) {
  const idle = { x: 0, z: 0, jump: false, dive: false };
  if (p.out || p.down > 0 || p.stun > 0 || p.done) return idle;
  if (world.course.tide) {
    // On a climb they stop on every ledge to catch their breath, the lazy ones
    // longer, until the water is right behind them.
    const [x, y, z] = spawnPoint(world.course, p.cp, p.slot);
    if (p.cp !== (brain.cp || 0)) {
      brain.cp = p.cp;
      const idle = (1 - brain.lazy) / 0.18;
      brain.rest = tick + brain.breath * idle * (0.5 + rand()) * TICK;
    }
    if (tick < brain.rest && world.water(tick) < y - 1.3)
      return { ...idle, x: x - p.x, z: z - p.z };
  }
  if (world.course.egg) {
    // They stop at every nest to settle the egg, some longer than others.
    if (p.cp !== (brain.cp || 0)) {
      brain.cp = p.cp;
      brain.rest = tick + (rand() * brain.care[1]) / DT;
    }
    if (tick < brain.rest) {
      const [x, , z] = spawnPoint(world.course, p.cp, p.slot);
      return { ...idle, x: x - p.x, z: z - p.z };
    }
  }
  if (tick < brain.next) return { ...brain.input, jump: false, dive: false };
  brain.next =
    tick + Math.round((brain.think * strain.k * (0.7 + rand() * 0.6)) / DT);
  const course = world.course;
  // Whoever stands waiting with an egg pays attention.
  const still = course.egg && !brain.input.x && !brain.input.z;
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
    const hint = course.hints.find(
      (h) => p.z <= h.z0 + 2 && p.z > h.z1 && !(p.y < h.y),
    );
    let x = p.x * 0.6;
    if (hint) {
      if (brain.laneKey !== hint) {
        brain.laneKey = hint;
        brain.lane = hint.xs[Math.floor(rand() * hint.xs.length)];
        // On a stair only the nearest lane is within reach.
        if (hint.y)
          for (const v of hint.xs)
            if (Math.abs(v - p.x) < Math.abs(brain.lane - p.x)) brain.lane = v;
        brain.tried = 0;
      }
      if (tick > brain.stuck + (course.egg ? 240 : 70)) {
        if (brain.lastZ - p.z < 0.6 && hint.xs.length > 1) {
          const other = hint.xs.filter((v) => v !== brain.lane);
          brain.lane = other[Math.floor(rand() * other.length)];
          brain.back = tick + 20;
        }
        brain.stuck = tick;
        brain.lastZ = p.z;
      }
      // Once somebody has burst a door open, half a second later everyone has
      // seen it.
      let near = Infinity;
      for (const id of hint.doors || []) {
        const q = course.parts[id],
          d = Math.abs(q.p[0] - p.x);
        if (q.pass && world.touchedAt(id, tick - 30) !== undefined && d < near)
          ((near = d), (brain.lane = q.p[0] + ((p.slot % 3) - 1) * 0.4));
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
      // A broken egg costs as much as a dunking: both mean starting over.
      if (scratch.lost > 0) {
        score -= 16 - i * 0.2;
        break;
      }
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
      score -= course.egg
        ? risk(world, scratch, tick + horizon * 2)
        : // An updraft holds them; what comes after it is seen in time.
          windAt(course, scratch.x, scratch.y + 0.9, scratch.z, 0)[1] > 0 ||
            world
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
    } else {
      score += p.z - scratch.z - Math.abs(scratch.x - tx) * 0.6;
      // With the water rising, height is progress too, once it is solid.
      const up = scratch.y - p.y;
      if (course.tide) score += (scratch.ground ? up : Math.min(0, up)) * 1.5;
    }
    if (jump) score -= course.egg ? 2 : 0.25;
    if (dive) score -= 0.8;
    if (score > best) {
      best = score;
      pick = { ...inp, jump, dive };
    }
  };
  if (rand() < (still ? 0 : brain.slip)) {
    pick = {
      x: Math.sin(base) * 0.9,
      z: Math.cos(base) * 0.9,
      jump: rand() < 0.3,
      dive: false,
    };
  } else {
    const pace = brain.lazy * (course.egg ? brain.care[0] : 1);
    for (const a of ANGLES) {
      tryMove(a, pace, false, false);
      tryMove(a, brain.lazy, true, false);
    }
    tryMove(0, 0, false, false);
    // Edge closer before a jump.
    if (course.egg) tryMove(0, 0.3, false, false);
    tryMove(0, 0, true, false);
    tryMove(Math.PI, 0.8, false, false);
    if (far > 3 && !course.egg && rand() < 0.3) tryMove(0, 1, false, true);
  }
  brain.input = pick;
  return pick;
}
