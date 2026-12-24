import test from "node:test";
import assert from "node:assert/strict";
import {
  World,
  newPlayer,
  pose,
  separate,
  shove,
  spawnPoint,
  step,
  tideAt,
  EV,
  TICK,
} from "../shared/sim.js";
import { buildCourse } from "../shared/courses.js";
import { newBrain, botInput } from "../server/bots.js";

const idle = { x: 0, z: 0, jump: false, dive: false },
  SHOVY = { easy: 0, normal: 0.12, hard: 0.3 };
// The bots roll dice; seeded ones keep every run the same.
function dice(seed) {
  let s = seed * 7919 + 17;
  return (Math.random = () =>
    (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
}
function play(seed, weather, skill, n = 12, still = false) {
  const course = buildCourse("hightide", seed, weather);
  // Without a tide everybody has all the time they need.
  if (still) course.tide.wait = Infinity;
  const world = new World(course),
    rand = dice(seed),
    ps = Array.from({ length: n }, (_, i) => newPlayer(course, i)),
    brains = ps.map(() => newBrain(skill));
  let t = 0;
  world.onTouch = (p) => world.touch(p, t);
  for (t = 1; t < course.time * TICK; t++) {
    for (const p of ps) {
      if ((t + p.slot * 7) % 40 === 0 && !p.done && rand() < SHOVY[skill])
        shove(ps, p);
      step(world, p, botInput(world, p, brains[p.slot], t, rand), t);
    }
    separate(ps);
    world.prune(t - 3);
    if (ps.every((p) => p.done || p.out)) break;
  }
  return { course, ps, t, done: ps.filter((p) => p.done).length };
}

test("every layout climbs, and its top stays dry", () => {
  const orders = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const c = buildCourse("hightide", seed),
      cps = c.checkpoints.map((q) => q.p);
    orders.add(c.checkpoints.map((q) => q.p[1].toFixed(1)).join());
    assert.ok(cps.length >= 5 && cps.length <= 7);
    for (let i = 1; i < cps.length; i++)
      assert.ok(cps[i][1] > cps[i - 1][1] && cps[i][2] < cps[i - 1][2]);
    assert.ok(c.topY >= 16 && c.topY <= 21, `top at ${c.topY}`);
    assert.ok(c.tide.top < c.topY - 0.7, "the finish floods");
    // Everyone still on the way is wet well before the time is up.
    assert.ok(tideAt(c.tide, c.time - 15) > cps.at(-1)[1] + 0.5);
  }
  assert.ok(orders.size >= 8, `only ${orders.size} layouts`);
});

test("the same seed gives the same course, another weather keeps its shape", () => {
  const a = buildCourse("hightide", 77),
    b = buildCourse("hightide", 77),
    wet = buildCourse("hightide", 77, "rain");
  assert.deepEqual(a.parts, b.parts);
  assert.deepEqual(
    a.parts.map((p) => p.p),
    wet.parts.map((p) => p.p),
  );
});

test("a lone climber can get up every layout", () => {
  for (let seed = 1; seed <= 10; seed++) {
    const { done, ps } = play(
      seed,
      seed % 2 ? "clear" : "rain",
      "hard",
      1,
      true,
    );
    assert.equal(done, 1, `seed ${seed}: stuck at ${ps[0].z.toFixed(1)}`);
  }
});

for (const [skill, low, high] of [
  ["easy", 3.5, 7.5],
  ["normal", 6.5, 10.5],
  ["hard", 8.5, 11.8],
])
  test(`a fair share of ${skill} bots makes it, dry or in the rain`, () => {
    const all = [];
    for (const [seed, weather] of [
      [2, "clear"],
      [5, "rain"],
      [9, "clear"],
      [14, "rain"],
      // Hard bots think so often that two games have to do.
    ].slice(skill === "hard" ? 2 : 0)) {
      const { done, ps, t, course } = play(seed, weather, skill);
      assert.ok(done > 0, `seed ${seed}: all twelve swept away`);
      assert.ok(t < course.time * TICK - 1, "somebody outlasted the tide");
      for (const p of ps) assert.ok(p.done || p.out);
      all.push(done);
    }
    const sum = all.reduce((a, b) => a + b) / all.length;
    assert.ok(sum >= low && sum <= high, `finishers: ${all}`);
  });

test("whoever stands still is swept away", () => {
  const course = buildCourse("hightide", 4),
    world = new World(course);
  for (const cp of course.checkpoints.keys()) {
    const p = newPlayer(course, 3);
    p.cp = cp;
    [p.x, p.y, p.z] = spawnPoint(course, cp, 3);
    let t = 1;
    for (; t < course.time * TICK && !p.out; t++) step(world, p, idle, t);
    assert.ok(p.out, `still dry on checkpoint ${cp}`);
    assert.ok(world.water(t) > course.checkpoints[cp].p[1]);
  }
});

test("a fall costs time while the checkpoint is dry, and the round once it is not", () => {
  const course = buildCourse("hightide", 4),
    world = new World(course),
    [, y] = spawnPoint(course, 2, 0);
  let flood = 1;
  while (world.water(flood) < y + 0.1) flood++;
  for (const [tick, out] of [
    [flood - 900, false],
    [flood, true],
  ]) {
    const p = newPlayer(course, 0);
    p.cp = 2;
    // Beside the course, about to hit the water.
    [p.x, p.y, p.z] = [7.8, world.water(tick) - 0.6, -44];
    p.vy = -5;
    let splash = 0;
    for (let t = tick; t < tick + 150; t++) {
      step(world, p, idle, t);
      splash += p.ev & EV.SPLASH ? 1 : 0;
    }
    assert.ok(splash > 0);
    assert.equal(!!p.out, out);
    if (!out) assert.ok(Math.abs(p.y - y) < 0.5, "back on the checkpoint");
  }
});

test("the clear walls hold until the far brim", () => {
  const course = buildCourse("hightide", 4),
    world = new World(course),
    { x, z0 } = course.tide,
    p = newPlayer(course, 0);
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
  ]) {
    [p.x, p.y, p.z] = [dx * (x - 1), 9, dz ? z0 - 1 : -40];
    p.down = p.out = 0;
    for (let t = 1; t < 25; t++) step(world, p, { ...idle, x: dx, z: dz }, t);
    assert.ok(Math.abs(p.x) < x && p.z < z0, `out at ${p.x} ${p.z}`);
  }
});

test("docks rest on their stands, float up with the tide and carry people", () => {
  const course = buildCourse("hightide", 4),
    world = new World(course),
    docks = course.parts.filter((p) => p.mat === "dock");
  assert.equal(docks.length, 4);
  for (const d of docks) {
    const m = d.motion;
    assert.equal(pose(d, 0).y, d.p[1]);
    let t = 0;
    while (tideAt(course.tide, t) + m.trim < m.stop) t += 0.1;
    assert.ok(Math.abs(pose(d, t + 5).y - m.stop) <= m.bob + 0.01);
    // Late in the round, so the grid has to know about it as well.
    const p = newPlayer(course, 0),
      at = Math.round(t * TICK);
    [p.x, p.y, p.z] = [d.p[0], m.stop + d.s[1] + 0.3, d.p[2]];
    p.cp = 5;
    let stood = false;
    for (let i = 0; i < 40; i++) {
      step(world, p, idle, at + i);
      stood ||= p.ground;
    }
    assert.ok(stood, "fell through a dock");
  }
});

test("the wheel turns its buckets level, always at arm's length", () => {
  const { parts } = buildCourse("hightide", 4),
    b = parts.find((p) => p.mat === "bucket");
  for (let t = 0; t < 30; t += 1.7) {
    const o = pose(b, t);
    assert.ok(
      Math.abs(Math.hypot(o.y - b.p[1], o.z - b.p[2]) - b.motion.r) < 1e-9,
    );
  }
});
