import test from "node:test";
import assert from "node:assert/strict";
import { World, newPlayer, step, separate, TICK } from "../shared/sim.js";
import { COURSES, buildCourse } from "../shared/courses.js";
import { newBrain, botInput } from "../server/bots.js";
// COURSE_SHARD=1/3 splits the list so shards can run side by side.
const [k, n] = (process.env.COURSE_SHARD || "1/1").split("/").map(Number);
COURSES.filter((_, i) => i % n === k - 1).forEach(({ id }) =>
  test(`${id} plays through with twelve bots`, () => {
    const c = buildCourse(id, 1234),
      w = new World(c),
      ps = Array.from({ length: 12 }, (_, i) => newPlayer(c, i)),
      brains = ps.map(() => newBrain("normal"));
    let t = 0;
    w.onTouch = (q) => w.touch(q, t);
    const began = performance.now();
    for (t = 1; t < c.time * TICK; t++) {
      for (const p of ps) step(w, p, botInput(w, p, brains[p.slot], t), t);
      separate(ps);
      w.prune(t - 3);
      if (ps.every((p) => p.done || p.out)) break;
    }
    const load = (performance.now() - began) / 1000 / (t / TICK);
    if (c.survival)
      assert.ok(
        ps.filter((p) => p.out).length >= 8,
        "survival should thin the field",
      );
    else
      assert.ok(
        ps.filter((p) => p.done).length >= 6,
        `only ${ps.filter((p) => p.done).length} finished`,
      );
    assert.ok(
      load < 0.5,
      `simulation used ${Math.round(load * 100)}% of a core`,
    );
  }),
);
