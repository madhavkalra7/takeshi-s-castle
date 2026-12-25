// Kabaddi and Statue! for bots.
import { LONG, WIDE } from "../shared/kabaddi.js";
import { TICK } from "../shared/sim.js";
import { WARN, music } from "../shared/statue.js";
const SKILL = {
  // pace, courage of the raider, how often a defender goes for it (per second)
  easy: { pace: 0.8, greed: 1, dare: 1.1, free: 0.8 },
  normal: { pace: 0.92, greed: 1.6, dare: 2.2, free: 1.6 },
  hard: { pace: 1, greed: 2.2, dare: 4, free: 3 },
};
const idle = { x: 0, z: 0, jump: false, dive: false };
const go = (p, x, z, pace, stop = 0.3) => {
  const dx = x - p.x,
    dz = z - p.z,
    d = Math.hypot(dx, dz);
  if (d < stop) return { ...idle };
  const k = pace * Math.min(1, d / 0.8);
  return { ...idle, x: (dx / d) * k, z: (dz / d) * k };
};
// The answer may say `push`: the shove button.
export function kabaddiInput(game, p, brain, tick, level, rand) {
  if (p.sit || p.stun > 0) return idle;
  const k = SKILL[level] || SKILL.normal,
    r = game.raider,
    way = p.team ? -1 : 1, // toward the others
    chance = (perSecond) => rand() < perSecond / TICK;
  if (p === r && game.phase === 1) {
    if (brain.raid !== game.at) {
      brain.raid = game.at;
      brain.want = 1 + Math.floor(rand() * k.greed);
      brain.side = rand() < 0.5 ? -1 : 1;
      brain.fear = 4 + rand() * 4;
    }
    const foes = game
        .team(1 - p.team)
        .filter((q) => !game.touched.has(q.slot))
        .sort(
          (a, b) =>
            Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z),
        ),
      left = game.breath(tick),
      home =
        !foes.length ||
        game.holds.size ||
        game.touched.size >= brain.want ||
        left < brain.fear - 1 + game.depth() * 0.25;
    if (game.holds.size && chance(k.free))
      return { ...go(p, -way * 3, p.z, 1), push: true };
    if (home) return go(p, -way * 2.5, p.z * 0.7, 1);
    const f = foes[0],
      d = Math.hypot(f.x - p.x, f.z - p.z);
    // Round them, then in.
    const swing = d > 2.6 ? brain.side * 1.5 : 0;
    return {
      ...go(p, f.x + f.vx * 0.15, f.z + f.vz * 0.15 + swing, k.pace, 0),
      dive: d < 2.8 && d > 1.7 && chance(0.8),
    };
  }
  const slotZ = ((p.slot % 6) / 5 - 0.5) * 2 * (WIDE - 1.2);
  if (game.phase === 1 && r.team !== p.team && game.crossed) {
    const d = Math.hypot(r.x - p.x, r.z - p.z),
      leaving = r.vx * way > 1.5,
      worn = game.holds.size > 0,
      reached = game.touched.has(p.slot);
    // Hold on once you have them.
    if (game.holds.has(p.slot)) return go(p, r.x, r.z, 1, 0.5);
    // Nothing to lose any more, or a team mate needs help.
    if (chance(k.dare * (worn ? 3 : leaving || reached ? 1.6 : 0.25)))
      brain.hunt = tick + TICK;
    if (tick < (brain.hunt || 0) || reached)
      return {
        ...go(p, r.x + r.vx * 0.12, r.z + r.vz * 0.12, 1, 0),
        push: d < 1.7 && chance(k.dare * 4),
      };
    // Out of reach, and back towards the own line.
    if (d < 3.4) {
      const dx = (p.x - r.x) / d,
        dz = (p.z - r.z) / d,
        tight = Math.abs(p.x) > LONG - 1.2;
      return go(
        p,
        p.x + (tight ? 0 : dx * 2),
        p.z + (tight ? Math.sign(dz || slotZ || 1) * 2 : dz * 2),
        k.pace,
      );
    }
    return go(p, -way * (LONG - 2.2), slotZ, 0.7);
  }
  // The raider to come walks up to the line.
  if (p === r && game.phase === 0) return go(p, -way * 1.2, slotZ * 0.5, 0.6);
  return go(p, -way * (4.6 + (p.slot % 2) * 1.6), slotZ, 0.55, 0.5);
}

// Reaction time in seconds, and how often one is too late.
const NERVES = { easy: [0.38, 0.1], normal: [0.28, 0.05], hard: [0.2, 0.02] };
// Wraps what a runner wants to do: stand while there is no music.
export function statueInput(course, p, brain, tick, level, rand, run) {
  const m = music(course, tick);
  if (brain.beat !== m.at) {
    brain.beat = m.at;
    const [slow, late] = NERVES[level] || NERVES.normal;
    brain.react =
      (slow * (0.6 + rand() * 0.8) + (!m.on && rand() < late ? 0.5 : 0)) * TICK;
    // Some start to brake while the lamp is yellow.
    brain.shy = rand() < 0.6 ? WARN * rand() : 0;
  }
  const still = m.on
    ? tick < m.at + brain.react * 0.6 || tick > m.next - brain.shy
    : tick > m.at + brain.react;
  if (still) return idle;
  const inp = run();
  // Nobody jumps into a silence.
  return m.on && tick > m.next - TICK
    ? { ...inp, jump: false, dive: false }
    : inp;
}
