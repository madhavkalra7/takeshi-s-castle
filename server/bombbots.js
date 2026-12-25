import { step, DT, TICK } from "../shared/sim.js";
import { strain } from "./bots.js";
// Bomb Tag and Crown Chase for bots: run after somebody, or away from everybody who holds one.
// As in bots.js they try out moves with the real physics.
const SKILL = {
  easy: { think: 0.45, slip: 0.3, pace: 0.86 },
  normal: { think: 0.27, slip: 0.12, pace: 0.94 },
  hard: { think: 0.15, slip: 0.03, pace: 1 },
};
const WAYS = 10,
  scratch = {};
export function bombInput(game, world, p, brain, tick, level, rand) {
  const idle = { x: 0, z: 0, jump: false, dive: false };
  if (p.out || p.down > 0 || p.stun > 0) return idle;
  if (tick < brain.next && brain.held === p.bomb)
    return { ...brain.input, jump: false, dive: false };
  const k = SKILL[level] || SKILL.normal,
    R = world.course.reach,
    others = game.players.filter((q) => q !== p && !q.out && q.down <= 0),
    foe = (q) => game.all || p.team === undefined || q.team !== p.team;
  brain.held = p.bomb;
  brain.next =
    tick + Math.round((k.think * strain.k * (0.7 + rand() * 0.6)) / DT);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  let prey = null;
  if (p.bomb) {
    // The nearest, but not the one it came from, who may not take it back yet.
    let low = Infinity;
    for (const q of others) {
      if (q.bomb || !foe(q)) continue;
      const d =
        dist(p, q) +
        (q.slot === p.from ? 6 : 0) +
        (q === brain.prey ? -1.5 : 0);
      if (d < low) ((low = d), (prey = q));
    }
    brain.prey = prey;
  }
  const danger = others.filter((q) => q.bomb && foe(q));
  // Nobody to fear and nobody to catch: a stroll.
  if (!brain.stroll || tick > brain.strollUntil) {
    brain.stroll = { x: (rand() - 0.5) * R * 1.3, z: (rand() - 0.5) * R * 1.3 };
    brain.strollUntil = tick + (1.5 + rand() * 2) * TICK;
  }
  const lead = 0.35 * TICK,
    ahead = (q) => ({ x: q.x + q.vx * lead * DT, z: q.z + q.vz * lead * DT }),
    score = (s) => {
      if (s.down > 0) return -99;
      let v = s.stun > 0 ? -4 : 0;
      if (prey) return v - dist(s, ahead(prey)) - Math.abs(s.y - prey.y);
      for (const q of danger) v -= 26 / (0.8 + dist(s, ahead(q)));
      // Corners are where people get caught.
      v -=
        Math.max(0, Math.hypot(s.x, s.z) - R * 0.72) *
        (danger.length ? 1.1 : 2);
      return v - dist(s, brain.stroll) * (danger.length ? 0.12 : 0.8);
    };
  let best = -Infinity,
    pick = idle;
  const attempt = (a, power, jump, dive) => {
    const inp = { x: Math.sin(a) * power, z: Math.cos(a) * power, jump, dive };
    Object.assign(scratch, p);
    for (let i = 1; i <= 15; i++) {
      step(world, scratch, inp, tick + i * 2, DT * 2, true);
      inp.jump = inp.dive = false;
    }
    const v = score(scratch) - (jump ? 0.3 : 0) - (dive ? 0.7 : 0);
    if (v > best) ((best = v), (pick = { ...inp, jump, dive }));
  };
  const off = rand() * 6.28;
  if (rand() < k.slip) attempt(off, 0.8, rand() < 0.3, false);
  else {
    for (let i = 0; i < WAYS; i++)
      attempt(off + (i / WAYS) * Math.PI * 2, k.pace, false, false);
    const to = prey || brain.stroll,
      a = Math.atan2(to.x - p.x, to.z - p.z);
    attempt(a, k.pace, false, false);
    attempt(a, k.pace, true, false);
    if (danger.length) attempt(p.yaw, k.pace, true, false);
    if (prey && dist(p, prey) < 3.4 && dist(p, prey) > 1.4 && rand() < 0.5)
      attempt(a, 1, false, true);
  }
  brain.input = pick;
  return pick;
}

// Crown Chase: everyone runs after the king, who runs away from everyone.
export function crownInput(game, world, p, brain, tick, level, rand) {
  const idle = { x: 0, z: 0, jump: false, dive: false };
  if (p.out || p.down > 0 || p.stun > 0) return idle;
  if (tick < brain.next && brain.held === p.crown)
    return { ...brain.input, jump: false, dive: false };
  const k = SKILL[level] || SKILL.normal,
    { king, home } = game,
    foe = (q) => p.team === undefined || q.team !== p.team;
  brain.held = p.crown;
  brain.next =
    tick + Math.round((k.think * strain.k * (0.7 + rand() * 0.6)) / DT);
  // Not everybody hunts all the time, or the king would never get away.
  if (!brain.stroll || tick > brain.strollUntil) {
    const R = world.course.reach;
    brain.stroll = { x: (rand() - 0.5) * R * 1.6, z: (rand() - 0.5) * R * 1.6 };
    brain.strollUntil = tick + (2 + rand() * 3) * TICK;
    brain.keen =
      rand() < { easy: 0.45, normal: 0.65, hard: 0.85 }[level || "normal"];
  }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    ahead = (q) => ({ x: q.x + q.vx * 0.3, z: q.z + q.vz * 0.3 }),
    free = { x: home[0], y: home[1], z: home[2] },
    hunters = game.players.filter((q) => q !== p && q.down <= 0 && foe(q)),
    goal = king ? (foe(king) && brain.keen ? ahead(king) : brain.stroll) : free;
  let best = -Infinity,
    pick = idle;
  const attempt = (a, power, jump, dive) => {
    const inp = { x: Math.sin(a) * power, z: Math.cos(a) * power, jump, dive };
    Object.assign(scratch, p);
    for (let i = 1; i <= 18; i++) {
      step(world, scratch, inp, tick + i * 2, DT * 2, true);
      inp.jump = inp.dive = false;
    }
    let v = (jump ? -0.3 : 0) - (dive ? 0.7 : 0);
    if (scratch.down > 0) v -= 99;
    else if (scratch.stun > 0) v -= 4;
    // In the air with nothing below: probably the lake.
    if (!scratch.ground && scratch.y < world.course.topY - 0.3) v -= 40;
    // The edge is where people get pushed in.
    const rim = Math.max(Math.abs(scratch.x), Math.abs(scratch.z));
    v -= Math.max(0, rim - world.course.reach + 1.6) * 2.5;
    if (p.crown) {
      for (const q of hunters) v -= 14 / (0.7 + dist(scratch, ahead(q)));
    } else v -= dist(scratch, goal);
    if (v > best) ((best = v), (pick = { ...inp, jump, dive }));
  };
  const off = rand() * 6.28;
  for (let i = 0; i < WAYS; i++)
    attempt(off + (i / WAYS) * Math.PI * 2, k.pace, false, false);
  if (!p.crown) {
    const a = Math.atan2(goal.x - p.x, goal.z - p.z);
    attempt(a, k.pace, false, false);
    attempt(a, k.pace, true, false);
    if (king && brain.keen && dist(p, king) < 3.2 && rand() < 0.3)
      attempt(a, 1, false, true);
  } else attempt(p.yaw, k.pace, true, false);
  if (rand() < k.slip) pick = { ...pick, x: pick.x * 0.4, z: pick.z * 0.4 };
  brain.input = pick;
  return pick;
}
