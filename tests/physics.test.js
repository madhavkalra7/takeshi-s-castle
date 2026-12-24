import test from "node:test";
import assert from "node:assert/strict";
import {
  World,
  newPlayer,
  step,
  separate,
  pose,
  euler,
  TICK,
  EV,
} from "../shared/sim.js";
import { COURSES, buildCourse } from "../shared/courses.js";

const north = { x: 0, z: -1 };
const arena = (extra = []) => {
  const parts = [
    { shape: "box", p: [0, -0.25, 0], s: [50, 0.25, 50], mat: "deck" },
    ...extra,
  ].map((p, id) => ({ m: euler(0, 0, 0), ...p, id }));
  const course = {
    parts,
    checkpoints: [{ at: 99, p: [0, 0, 0], w: 0 }],
    hints: [],
    killY: -5,
    finishZ: -1e9,
  };
  return { world: new World(course), course };
};

// How far a rolling or flying ball sinks into a solid part.
function overlap(part, ball, r) {
  const o = pose(part, 0),
    d = [ball.x - o.x, ball.y - o.y, ball.z - o.z],
    l = [0, 1, 2].map(
      (i) => o.m[i] * d[0] + o.m[i + 3] * d[1] + o.m[i + 6] * d[2],
    );
  const e =
    part.shape === "box"
      ? l.map((v, i) => Math.max(0, Math.abs(v) - part.s[i]))
      : [
          Math.max(0, Math.hypot(l[0], l[2]) - part.r),
          Math.max(0, Math.abs(l[1]) - part.h / 2),
        ];
  return r - Math.hypot(...e);
}
test("hazards never roll or fly through solid parts of a course", () => {
  for (const { id } of COURSES)
    for (const seed of [1, 7, 42]) {
      const { parts } = buildCourse(id, seed),
        solid = parts.filter((p) => !p.motion && !p.deco && !p.pass),
        balls = parts.filter((p) => p.shape === "sphere" && p.motion);
      for (let t = 0; t < 20; t += 0.1)
        for (const b of balls) {
          const o = pose(b, t);
          if (!o.on) continue;
          for (const s of solid)
            assert.ok(
              overlap(s, o, b.r) < 0.3,
              `${id}/${seed}: ${b.mat} inside ${s.mat} at ${t.toFixed(1)} s`,
            );
        }
    }
});
test("The Sweep's opposing arms pass without touching", () => {
  const arms = buildCourse("sweep", 1).parts.filter((p) => p.mat === "arm");
  const up = arms.filter((a) => a.motion.w > 0),
    down = arms.filter((a) => a.motion.w < 0);
  for (const a of up)
    for (const b of down) assert.ok(Math.abs(a.p[1] - b.p[1]) >= a.r + b.r);
});
test("nobody is struck in the first moments of a survival round", () => {
  for (const { id } of COURSES.filter((c) => c.type === "survival")) {
    const c = buildCourse(id, 1),
      w = new World(c);
    for (let slot = 0; slot < 12; slot++) {
      const p = newPlayer(c, slot);
      for (let t = 1; t < TICK; t++) {
        step(w, p, { x: 0, z: 0 }, t);
        assert.ok(!(p.ev & EV.HIT), `${id} slot ${slot} hit at tick ${t}`);
      }
    }
  }
});
test("running flat out into a solid door knocks the player back", () => {
  const door = {
    shape: "box",
    p: [0, 1.3, -4],
    s: [2, 1.3, 0.1],
    mat: "door",
    solid: true,
  };
  const { world, course } = arena([door]),
    p = newPlayer(course, 0);
  p.x = 0;
  let ev = 0;
  for (let t = 1; t < 60 && !(ev & EV.HIT); t++) {
    step(world, p, north, t);
    ev |= p.ev;
  }
  assert.ok(ev & EV.HIT);
  assert.ok(p.vz > 2 && p.stun > 0 && p.z > -4);
});
test("a dive tackles the rival in front, once", () => {
  const { course } = arena(),
    a = newPlayer(course, 0),
    b = newPlayer(course, 1);
  Object.assign(a, { x: 0, y: 0, z: 0, vz: -8, dive: 0.5 });
  Object.assign(b, { x: 0, y: 0, z: -0.5 });
  separate([a, b]);
  assert.ok(b.stun > 0.5 && b.vz < -3 && b.vy > 0);
  assert.ok(Math.abs(a.vz) < 8);
  b.stun = 0;
  a.vz = -8;
  separate([a, b]);
  assert.equal(b.stun, 0, "no chain stun while protected");
});
test("belts carry a standing player and trampolines launch one", () => {
  const belt = {
    shape: "box",
    p: [0, 0.1, 0],
    s: [3, 0.1, 20],
    mat: "belt",
    belt: [0, -2],
  };
  const one = arena([belt]),
    p = newPlayer(one.course, 0);
  p.x = 0;
  p.y = 0.25;
  for (let t = 1; t <= 2 * TICK; t++) step(one.world, p, { x: 0, z: 0 }, t);
  assert.ok(p.z < -3 && p.z > -4.5, `moved ${p.z}`);
  const pad = {
    shape: "cyl",
    p: [0, 0.2, 0],
    r: 2,
    h: 0.4,
    mat: "tramp",
    bounce: 10.4,
  };
  const two = arena([pad]),
    q = newPlayer(two.course, 0);
  q.x = 0;
  q.y = 1;
  let top = 0;
  for (let t = 1; t <= 90; t++) {
    step(two.world, q, { x: 0, z: 0 }, t);
    top = Math.max(top, q.y);
  }
  assert.ok(top > 2.6 && top < 3.6, `height ${top}`);
});
test("letting go of the stick keeps momentum in the air", () => {
  const { world, course } = arena(),
    p = newPlayer(course, 0);
  for (let t = 1; t <= 30; t++) step(world, p, north, t);
  step(world, p, { ...north, jump: true }, 31);
  for (let t = 32; t <= 50; t++) step(world, p, { x: 0, z: 0 }, t);
  assert.ok(p.vz < -4.5, `speed ${p.vz}`);
});

test("nobody hangs on the post beside an open door", () => {
  for (const seed of [1, 2, 3]) {
    const course = buildCourse("splinter", seed),
      world = new World(course);
    for (const door of course.parts.filter((q) => q.door && q.pass)) {
      world.touched.clear();
      world.touch(door, 0);
      for (let off = -1.3; off <= 1.31; off += 0.1)
        for (const angle of [-0.6, -0.3, 0, 0.3, 0.6])
          for (const jump of [false, true]) {
            const p = newPlayer(course, 0),
              z = door.p[2];
            p.x = door.p[0] + off - Math.sin(angle) * 2.5;
            p.z = z + 2.5;
            if (Math.abs(p.x) > 6) continue;
            let t = 1;
            for (; t < 120 && p.z > z - 0.7 && !p.stun; t++)
              step(
                world,
                p,
                {
                  x: Math.sin(angle),
                  z: -Math.cos(angle),
                  jump: jump && t === 8,
                },
                t,
              );
            // A wide run may still end at the locked door next to it.
            assert.ok(
              t < 120,
              `stuck: seed ${seed}, ${off.toFixed(1)}, ${angle}`,
            );
          }
    }
  }
});

test("a jump or a dive through an open doorway never stops short", () => {
  for (const seed of [1, 2]) {
    const course = buildCourse("splinter", seed),
      world = new World(course);
    for (const door of course.parts.filter((q) => q.door && q.pass)) {
      world.touched.clear();
      world.touch(door, 0);
      for (let off = -1.1; off <= 1.11; off += 0.2)
        for (const angle of [-0.5, 0, 0.5])
          for (const [jump, dive] of [
            [0, 6],
            [0, 14],
            [0, 22],
            [2, 0],
            [10, 0],
            [18, 0],
            [2, 10],
            [10, 18],
            [14, 22],
          ]) {
            const p = newPlayer(course, 0),
              z = door.p[2];
            p.x = door.p[0] + off - Math.sin(angle) * 2.5;
            p.z = z + 2.5;
            if (Math.abs(p.x) > 6) continue;
            const x = Math.sin(angle),
              run = -Math.cos(angle);
            let t = 1;
            for (; t < 60 && p.z > z - 0.7; t++)
              step(
                world,
                p,
                { x, z: run, jump: t === jump, dive: t === dive },
                t,
              );
            assert.ok(
              t < 60 && !p.stun,
              `seed ${seed}, off ${off.toFixed(1)}, angle ${angle}, jump ${jump}, dive ${dive}`,
            );
          }
    }
  }
});

test("a closed door that gives lets people through wherever they hit it", () => {
  let runs = 0,
    slow = 0;
  for (const seed of [1, 2, 3]) {
    const course = buildCourse("splinter", seed),
      world = new World(course);
    let tick = 0;
    world.onTouch = (q) => q.pass && world.touch(q, tick);
    for (const door of course.parts.filter((q) => q.door && q.pass))
      for (let off = -1.1; off <= 1.11; off += 0.05) {
        world.touched.clear();
        const p = newPlayer(course, 0),
          z = door.p[2];
        Object.assign(p, { x: door.p[0] + off, z: z + 2.5, vz: -6.3 });
        let least = 9;
        for (tick = 1; tick < 60 && p.z > z - 0.8; tick++) {
          step(world, p, north, tick);
          least = Math.min(least, -p.vz);
        }
        assert.ok(tick < 60 && !p.stun, `seed ${seed}, off ${off.toFixed(2)}`);
        runs++;
        if (least < 3) slow++;
      }
  }
  assert.equal(slow, 0, `${slow} of ${runs} were stopped by a post`);
});
