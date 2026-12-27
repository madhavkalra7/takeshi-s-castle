// Bots for the games where nobody runs to a finish: they drive, shoot,
// remember and paint, each about as well as their level says.
import { TICK, RUN } from "../shared/sim.js";
import { YARD, wrap } from "../shared/drive.js";
import { FAR, JET } from "../shared/rumble.js";
import { LOADED, targetsAt } from "../shared/gallery.js";
import { N, cellPos } from "../shared/paint.js";
import { tilePos, turnAt } from "../shared/memory.js";
const SKILL = {
  easy: { calm: 2.1, miss: 0.3, forget: 0.3, pace: 0.8, slow: 1.5 },
  normal: { calm: 1.25, miss: 0.17, forget: 0.13, pace: 0.92, slow: 1 },
  hard: { calm: 0.7, miss: 0.08, forget: 0.04, pace: 1, slow: 0.65 },
};
const skill = (level) => SKILL[level] || SKILL.normal,
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  idle = () => ({ x: 0, z: 0 });

// Rickshaw Rumble ------------------------------------------------------------
const foes = (game, p) =>
  game.players.filter(
    (q) => q !== p && !q.out && !(p.team !== undefined && q.team === p.team),
  );
export function rumbleInput(game, p, brain, tick, level, rand) {
  if (p.out) return idle();
  const k = skill(level);
  if (tick >= (brain.next || 0)) {
    brain.next = tick + (0.35 + rand() * 0.4) * TICK * k.slow;
    const list = foes(game, p);
    // The nearest, but rather the same one than another.
    brain.foe = list.reduce(
      (a, q) => {
        const d =
          dist(p, q) -
          (q.slot === brain.foe ? 3 : 0) +
          rand() * 2 +
          // Those who are hurt already get a moment, early in the match.
          (tick < 30 * TICK && game.hp.get(q.slot) < 2 ? 8 : 0);
        return d < a[1] ? [q.slot, d] : a;
      },
      [null, 1e9],
    )[0];
    brain.side = rand() < 0.5 ? -1 : 1;
  }
  const foe = game.players.find((q) => q.slot === brain.foe);
  if (!foe) return idle();
  // To a spot beside and behind them, where their pot is.
  const back = foe.yaw + Math.PI + brain.side * 0.7,
    to = {
      x: foe.x + Math.sin(back) * 4.2,
      z: foe.z + Math.cos(back) * 4.2,
    },
    d = Math.hypot(to.x, to.z);
  if (d > YARD - 2) ((to.x *= (YARD - 2) / d), (to.z *= (YARD - 2) / d));
  let a = Math.atan2(to.x - p.x, to.z - p.z);
  // Round whatever stands in the way.
  for (const b of game.course.blocks) {
    const at = Math.hypot(b.x - p.x, b.z - p.z);
    if (at > b.r + 4) continue;
    const off = wrap(Math.atan2(b.x - p.x, b.z - p.z) - a);
    if (Math.abs(off) < 0.9) a -= Math.sign(off || 1) * (1.1 - Math.abs(off));
  }
  return {
    x: Math.sin(a) * k.pace,
    z: Math.cos(a) * k.pace,
    dive:
      dist(p, foe) < 5 &&
      Math.abs(wrap(Math.atan2(foe.x - p.x, foe.z - p.z) - p.yaw)) < 0.25 &&
      rand() < 0.012 / k.slow,
  };
}
export function rumbleShot(game, p, brain, tick, level, rand) {
  if (p.out || tick < (brain.shoot ||= tick + (2 + rand() * 5) * TICK))
    return null;
  const k = skill(level),
    // At the one they are after, or whoever is nearest.
    list = foes(game, p),
    q =
      list.find((b) => b.slot === brain.foe) ||
      list.reduce((a, b) => (!a || dist(p, b) < dist(p, a) ? b : a), null);
  if (!q || dist(p, q) > JET * FAR - 1) return null;
  // They warm up: a match has to last longer than the first exchange.
  brain.shoot =
    tick + k.calm * (0.9 + rand()) * (tick < 25 * TICK ? 3.2 : 1.7) * TICK;
  const t = dist(p, q) / JET;
  return (
    Math.atan2(q.x + q.vx * t - p.x, q.z + q.vz * t - p.z) +
    (rand() - 0.5) * 5 * k.miss
  );
}
// Balloon Gallery ------------------------------------------------------------
export function galleryShot(game, p, brain, tick, level, rand) {
  if (tick < (brain.shoot ||= tick + rand() * TICK)) return null;
  const k = skill(level);
  brain.shoot = tick + Math.max(LOADED, k.calm * (1.6 + rand()) * TICK);
  const list = targetsAt(game.course, tick / TICK).filter(
    (q) =>
      !game.gone.has(q.id) &&
      Math.abs(q.x) < 12.5 &&
      (q.kind !== 2 || rand() < k.miss * 0.4),
  );
  if (!list.length) return null;
  const pick = () => list[Math.floor(rand() * list.length)];
  let q = pick();
  // Good ones see the stars.
  if (rand() > k.forget * 3) q = list.find((x) => x.kind === 1) || q;
  const from = [p.x, p.y + 1.6, p.z],
    wild = rand() < k.miss * 1.6 ? 0.16 : 0.02;
  return [
    ...from,
    ...[q.x, q.y, q.z]
      .map((v, i) => v - from[i])
      .map((v, i, w) => {
        const l = Math.hypot(...w);
        return v / l + (i < 2 ? (rand() - 0.5) * wild : 0);
      }),
    tick,
  ];
}
// Memory Floor ---------------------------------------------------------------
export function memoryInput(course, p, brain, tick, level, rand) {
  if (p.out || p.down > 0) return idle();
  const k = skill(level),
    now = turnAt(course.quiz, tick / TICK);
  if (now.k >= 0 && now.part === "call" && brain.turn !== now.k) {
    brain.turn = now.k;
    brain.wake = tick + (0.35 + rand() * 0.8) * TICK * k.slow;
    const right = now.q.signs.flatMap((s, i) => (s === now.q.ask ? [i] : [])),
      // The later it gets, the easier one forgets.
      lost = rand() < k.forget * (0.5 + now.k * 0.16);
    const near = right
      .map((i) => {
        const [x, z] = tilePos(i);
        return [dist(p, { x, z }) + rand() * 5, i];
      })
      .sort((a, b) => a[0] - b[0]);
    const i = lost ? Math.floor(rand() * now.q.signs.length) : near[0][1],
      [x, z] = tilePos(i);
    brain.to = { x: x + (rand() - 0.5) * 1.7, z: z + (rand() - 0.5) * 1.7 };
  } else if (now.part === "show" && brain.stroll !== now.k) {
    // While the pictures are up they stay around the middle.
    brain.stroll = now.k;
    brain.wake = 0;
    brain.to = { x: (rand() - 0.5) * 8, z: (rand() - 0.5) * 8 };
  }
  if (!brain.to || tick < brain.wake || now.part === "drop") return idle();
  const d = dist(p, brain.to);
  if (d < 0.35) return idle();
  const f = Math.min(k.pace, d * 0.9);
  return {
    x: ((brain.to.x - p.x) / d) * f,
    z: ((brain.to.z - p.z) / d) * f,
  };
}
// Kursi ----------------------------------------------------------------------
export function kursiInput(game, p, brain, tick, level, rand) {
  if (p.out || p.sit || p.stun > 0) return idle();
  const k = skill(level),
    run = (x, z, pace) => {
      const d = Math.hypot(x - p.x, z - p.z);
      return d < 0.2
        ? idle()
        : { x: ((x - p.x) / d) * pace, z: ((z - p.z) / d) * pace };
    };
  if (game.phase !== 1) {
    // Round and round, each at their own distance.
    const r = 4.2 + (p.slot % 4) * 1.1,
      a = Math.atan2(p.x, p.z) + 0.5;
    brain.rush = 0;
    return run(Math.sin(a) * r, Math.cos(a) * r, 0.62);
  }
  brain.rush ||= tick + (0.18 + rand() * 0.6) * TICK * k.slow;
  if (tick < brain.rush) return idle();
  if (tick >= (brain.next || 0)) {
    brain.next = tick + (0.12 + rand() * 0.3) * TICK * k.slow;
    let low = 1e9;
    brain.to = null;
    for (const s of game.stools) {
      if (s[2] >= 0) continue;
      const d = Math.hypot(s[0] - p.x, s[1] - p.z) + rand() * 3 * k.slow;
      if (d < low) ((low = d), (brain.to = s));
    }
  }
  return brain.to ? run(brain.to[0], brain.to[1], k.pace) : idle();
}
// Colour Riot ----------------------------------------------------------------
export function paintInput(game, p, brain, tick, level, rand) {
  if (p.stun > 0) return idle();
  const k = skill(level),
    c = game.colour(p);
  if (
    !brain.to ||
    tick >= (brain.next || 0) ||
    game.floor[brain.cell] === c ||
    dist(p, brain.to) < 0.4
  ) {
    let best = -1e9;
    for (let n = 0; n < 26; n++) {
      const cell = Math.floor(rand() * N * N),
        [x, z] = cellPos(cell),
        d = dist(p, { x, z });
      if (game.floor[cell] === c || d < 0.5) continue;
      // Near, ahead, and rather somebody else's than nobody's.
      const ahead = ((x - p.x) * p.vx + (z - p.z) * p.vz) / (d * RUN),
        v = -d + ahead * 2 + (game.floor[cell] >= 0 ? 0.6 : 0) + rand();
      if (v > best) ((best = v), (brain.to = { x, z }), (brain.cell = cell));
    }
    for (const b of game.buckets) {
      const [x, z] = cellPos(b),
        d = dist(p, { x, z });
      if (d < 9 / k.slow && -d + 7 > best)
        ((best = 7 - d), (brain.to = { x, z }), (brain.cell = -1));
    }
    brain.next = tick + (0.5 + rand() * 0.6) * TICK * k.slow;
  }
  if (!brain.to) return idle();
  const d = dist(p, brain.to) || 1;
  return {
    x: ((brain.to.x - p.x) / d) * k.pace,
    z: ((brain.to.z - p.z) / d) * k.pace,
    dive: d > 3 && rand() < 0.004 / k.slow,
  };
}
