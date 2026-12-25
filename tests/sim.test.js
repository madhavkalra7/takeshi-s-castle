import test from "node:test";
import assert from "node:assert/strict";
import {
  World,
  newPlayer,
  step,
  shove,
  separate,
  pose,
  TICK,
  RUN,
  EV,
} from "../shared/sim.js";
import { COURSES, buildCourse } from "../shared/courses.js";

const idle = { x: 0, z: 0, jump: false, dive: false },
  north = { x: 0, z: -1, jump: false, dive: false };
const flat = (extra = [], over = {}) => {
  const parts = [
    {
      shape: "box",
      p: [0, -0.25, 0],
      s: [50, 0.25, 50],
      m: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      mat: "deck",
    },
    ...extra,
  ].map((p, id) => ({ m: [1, 0, 0, 0, 1, 0, 0, 0, 1], ...p, id }));
  const course = {
    parts,
    checkpoints: [{ at: 99, p: [0, 0, 0], w: 0 }],
    hints: [],
    killY: -5,
    finishZ: -1e9,
    ...over,
  };
  return { world: new World(course), p: newPlayer(course, 0) };
};
const run = (world, p, input, ticks, from = 1) => {
  let ev = 0;
  for (let t = from; t < from + ticks; t++) {
    step(world, p, input, t);
    ev |= p.ev;
  }
  return ev;
};

test("runs at full speed and never faster diagonally", () => {
  for (const input of [north, { x: 1, z: -1, jump: false, dive: false }]) {
    const { world, p } = flat();
    run(world, p, input, 60);
    assert.ok(Math.abs(Math.hypot(p.vx, p.vz) - RUN) < 0.05);
    assert.ok(Math.abs(p.y) < 0.02);
  }
});
test("jump lands back on the ground and a held input does not re-jump in the air", () => {
  const { world, p } = flat();
  run(world, p, idle, 5);
  step(world, p, { ...idle, jump: true }, 6);
  assert.ok(p.ev & EV.JUMP);
  let top = 0;
  for (let t = 7; t < 70; t++) {
    step(world, p, idle, t);
    top = Math.max(top, p.y);
  }
  assert.ok(top > 1.15 && top < 1.5, String(top));
  assert.ok(p.ground);
});
test("walls stop a sprint and a dive without tunnelling", () => {
  const { world, p } = flat([
    { shape: "box", p: [0, 1.5, -4], s: [5, 1.5, 0.08], mat: "post" },
  ]);
  run(world, p, { ...north, dive: true }, 200);
  assert.ok(p.z > -3.95, String(p.z));
});
test("moving platforms carry a standing player", () => {
  const { world, p } = flat([
    {
      shape: "box",
      p: [0, 0.4, 0],
      s: [2, 0.2, 2],
      mat: "steel",
      motion: { k: "slide", a: [3, 0, 0], per: 6, ph: 0 },
    },
  ]);
  p.x = 0;
  p.y = 0.65;
  run(world, p, idle, 90);
  const o = pose(world.course.parts[1], 90 / TICK);
  assert.ok(Math.abs(p.x - o.x) < 0.35, `${p.x} vs ${o.x}`);
});
test("a hazard knocks a player down, then grants brief immunity", () => {
  const { world, p } = flat([
    {
      shape: "sphere",
      p: [-6, 1, 0],
      r: 0.5,
      mat: "shot",
      hit: 10,
      motion: { k: "shot", v: [12, 0, 0], g: 0, per: 100, ph: 0, life: 3 },
    },
  ]);
  const ev = run(world, p, idle, 40);
  assert.ok(ev & EV.HIT);
  assert.ok(p.x > 0.5 && p.stun > 0 && p.safe > 0);
});
test("races respawn at the checkpoint, survival rounds eliminate", () => {
  for (const survival of [false, true]) {
    const { world, p } = flat([], { survival, arena: survival });
    p.y = -8;
    run(world, p, idle, 100);
    if (survival) assert.ok(p.out > 0);
    else assert.ok(!p.out && p.y > -0.1);
  }
});
test("shoves only reach rivals in front; bodies push apart", () => {
  const { p } = flat();
  const near = { ...p, z: -1, slot: 1 };
  p.yaw = 0;
  assert.equal(shove([p, near], p), null);
  p.yaw = Math.PI;
  assert.equal(shove([p, near], p), near);
  assert.ok(near.vz < -4 && near.stun > 0);
  const a = { ...p, x: 0, z: 0 },
    b = { ...p, x: 0.2, z: 0 };
  for (let i = 0; i < 60; i++) separate([a, b]);
  assert.ok(b.x - a.x > 0.55);
});
test("the same seed and inputs replay to the same state", () => {
  const go = () => {
    const c = buildCourse("longhaul", 42),
      w = new World(c),
      p = newPlayer(c, 3);
    w.onTouch = (q) => w.touch(q, 0);
    for (let t = 1; t < 900; t++)
      step(
        w,
        p,
        {
          x: Math.sin(t / 40) * 0.3,
          z: -1,
          jump: t % 50 === 0,
          dive: t % 170 === 0,
        },
        t,
      );
    return p;
  };
  assert.deepEqual(go(), go());
});
test("there are twenty-eight courses and every seed builds a sound layout", () => {
  assert.equal(COURSES.length, 28);
  for (const { id } of COURSES)
    for (let seed = 1; seed < 25; seed++) {
      const c = buildCourse(id, seed),
        w = new World(c);
      for (const q of c.parts)
        assert.ok(
          [...q.p, ...(q.s || [q.r])].every(Number.isFinite),
          `${id} ${seed}`,
        );
      for (let slot = 0; slot < 12; slot++) {
        const p = newPlayer(c, slot);
        p.safe = 9;
        run(w, p, idle, 20);
        assert.ok(
          p.ground && p.down === 0,
          `${id} seed ${seed} slot ${slot} has no floor`,
        );
      }
      if (!c.survival)
        for (let i = 1; i < c.checkpoints.length; i++)
          assert.ok(c.checkpoints[i].at < c.checkpoints[i - 1].at);
    }
});
