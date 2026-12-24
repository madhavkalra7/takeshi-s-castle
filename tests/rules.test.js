import test from "node:test";
import assert from "node:assert/strict";
import {
  World,
  newPlayer,
  step,
  separate,
  shove,
  crack,
  tideAt,
  EV,
  TICK,
} from "../shared/sim.js";
import { WEATHERS, buildCourse } from "../shared/courses.js";

const M = [1, 0, 0, 0, 1, 0, 0, 0, 1],
  idle = { x: 0, z: 0 },
  north = { x: 0, z: -1 };
const flat = (over = {}) => {
  const course = {
    parts: [{ id: 0, shape: "box", p: [0, -0.25, 0], s: [50, 0.25, 50], m: M }],
    checkpoints: [{ at: 99, p: [0, 0, 0], w: 0 }],
    hints: [],
    killY: -5,
    finishZ: -1e9,
    ...over,
  };
  return { course, world: new World(course), p: newPlayer(course, 0) };
};
const run = (world, p, input, ticks, from = 1) => {
  let ev = 0;
  for (let t = from; t < from + ticks; t++) {
    step(world, p, input, t);
    ev |= p.ev;
  }
  return ev;
};

test("an egg survives running and jumping, but not a long drop", () => {
  const { world, p } = flat({ egg: true });
  let ev = 0;
  for (let t = 1; t < 240; t++) {
    step(world, p, { ...north, jump: t % 60 === 0 }, t);
    ev |= p.ev;
  }
  assert.ok(ev & EV.JUMP && !(ev & EV.EGG) && p.egg);
  p.y = 3;
  assert.ok(run(world, p, idle, 60) & EV.EGG);
  assert.ok(!p.egg && p.lost > 0);
});
test("a broken egg takes control away, then gives a new one at the nest", () => {
  const { world, p } = flat({ egg: true });
  run(world, p, north, 60);
  crack(p);
  crack(p);
  const z = p.z;
  run(world, p, north, 60);
  assert.ok(p.z > z - 3, "ran on without an egg");
  run(world, p, idle, 45);
  assert.ok(p.egg && !p.lost && Math.abs(p.z) < 0.1);
});
test("shoves, tackles and dives break eggs; team mates never do", () => {
  const { course, p } = flat({ egg: true });
  const a = Object.assign(p, { x: 0 }),
    b = { ...newPlayer(course, 1), x: 0, z: -1 };
  a.team = b.team = 1;
  assert.equal(shove([a, b], a), null);
  assert.equal(shove([a, { ...b, team: 0 }], a).egg, 0);
  Object.assign(a, { dive: 0.5, vz: -8 });
  b.z = -0.5;
  separate([a, b]);
  assert.ok(b.egg && !b.stun, "tackled a team mate");
  b.team = 0;
  b.z = a.z - 0.5;
  a.vz = -8;
  separate([a, b]);
  assert.ok(!b.egg && b.stun > 0);
});
test("rising water: a dry checkpoint saves you, a flooded one does not", () => {
  const tide = { wait: 2, v: 1, acc: 0, top: 6 };
  assert.equal(tideAt(tide, 1), 0);
  assert.equal(tideAt(tide, 5), 3);
  assert.equal(tideAt(tide, 60), 6);
  for (const [cp, out] of [
    [4, false],
    [1, true],
  ]) {
    const { world, p } = flat({
      tide,
      killY: -0.7,
      checkpoints: [{ at: 99, p: [0, cp, 0], w: 0 }],
    });
    p.y = 0;
    const ev = run(world, p, idle, 85, 4 * TICK);
    assert.ok(ev & EV.SPLASH);
    assert.equal(!!p.out, out);
  }
});
test("nobody holding the rope moves by themselves, and a dunking is final", () => {
  const { world, p } = flat({ arena: true });
  p.rope = 1;
  run(world, p, north, 30);
  assert.equal(p.z, 0);
  p.rope = 0;
  p.y = -9;
  run(world, p, idle, 100);
  assert.ok(p.out);
});
test("wet boards take longer to stop on, and every weather keeps the layout", () => {
  const slide = (wet) => {
    const { world, p } = flat({ wet });
    run(world, p, north, 60);
    const z = p.z;
    run(world, p, idle, 60, 61);
    return z - p.z;
  };
  assert.ok(slide(true) > slide(false) * 1.8);
  const layout = (w) => JSON.stringify(buildCourse("longhaul", 7, w).parts);
  for (const w of WEATHERS) assert.equal(layout(w), layout("clear"));
  assert.ok(buildCourse("tug", 1, "storm").wet);
  assert.ok(buildCourse("tug", 1, "storm").night);
});
test("the warm-up teaches what it says: one gap to jump, one that needs a dive", () => {
  const c = buildCourse("practice"),
    [, jump, dive] = c.steps;
  const cross = (edge, width, input) => {
    const world = new World(c),
      p = newPlayer(c, 0);
    Object.assign(p, { x: 0, y: c.topY + 0.05, z: edge + 4 });
    for (let t = 1; t < 240; t++) {
      const near = p.ground && p.z - edge < 0.3 && p.z > edge;
      step(
        world,
        p,
        {
          ...north,
          jump: near && input.jump,
          dive: input.dive && !p.ground && p.vy < -2 && p.z < edge,
        },
        t,
      );
      if (p.down > 0) return false;
      if (p.ground && p.z < edge - width) return true;
    }
  };
  const one = [jump.z + 2.4, 2.4],
    two = [dive.z + 5.7, 5.7];
  assert.equal(cross(...one, {}), false);
  assert.equal(cross(...one, { jump: true }), true);
  assert.equal(cross(...two, { jump: true }), false);
  assert.equal(cross(...two, { jump: true, dive: true }), true);
  assert.ok(newPlayer(c, 1, c.stooge).z < dive.z);
});
