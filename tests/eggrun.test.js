import test from "node:test";
import assert from "node:assert/strict";
import {
  World,
  newPlayer,
  step,
  separate,
  TICK,
  EV,
  EGG_DROP,
} from "../shared/sim.js";
import { buildCourse, rng } from "../shared/courses.js";
import { newBrain, botInput } from "../server/bots.js";

const find = (c, mat, ok = () => true) =>
  c.parts.filter((p) => p.mat === mat && ok(p));
// Puts a lone runner somewhere and plays the given input until it is over.
function run(c, [x, y, z], input, ticks) {
  const w = new World(c),
    p = newPlayer(c, 0);
  Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, safe: 0 });
  let fastest = 0;
  for (let t = 1; t <= ticks && p.egg; t++) {
    fastest = Math.min(fastest, p.vy);
    step(w, p, input(p, t), t);
  }
  return { p, fastest };
}
const north = { x: 0, z: -1, jump: false, dive: false };

test("the farm has four nests and every section, whatever the seed", () => {
  const orders = new Set();
  for (let seed = 1; seed <= 40; seed++)
    for (const sky of ["clear", "rain"]) {
      const c = buildCourse("eggrun", seed, sky);
      assert.ok(c.egg);
      assert.equal(c.props.filter((q) => q.model === "nest").length, 4);
      assert.equal(c.checkpoints.length, 5);
      for (const mat of ["hurdle", "sack", "sail", "punt", "tramp", "field"])
        assert.ok(find(c, mat).length, `${mat} is missing (seed ${seed})`);
      assert.deepEqual(
        c.parts.map((p) => p.p),
        buildCourse("eggrun", seed, sky).parts.map((p) => p.p),
      );
      orders.add(
        ["sail", "punt", "tramp"]
          .sort((a, b) => find(c, b)[0].p[2] - find(c, a)[0].p[2])
          .join(),
      );
    }
  assert.ok(orders.size > 3, "the middle of the course is shuffled");
});
test("hopping about on the flat never breaks an egg", () => {
  const c = buildCourse("eggrun", 7, "clear");
  const { p, fastest } = run(
    c,
    [0, 2.4, -3],
    (q, t) => ({ ...north, z: q.z > -3 ? -1 : 1, jump: t % 5 === 0 }),
    900,
  );
  assert.equal(p.egg, 1);
  assert.ok(fastest < -6.5 && fastest > EGG_DROP, `landed at ${fastest}`);
});
test("off the haystack: a step is fine, a jump is not", () => {
  for (const seed of [3, 7, 21]) {
    const c = buildCourse("eggrun", seed, "clear"),
      top = find(c, "bales", (p) => p.s[0] > 3 && p.s[1] > 1)[0],
      edge = top.p[2] - top.s[2],
      from = [0, top.p[1] + top.s[1], edge + 1.6];
    const slow = run(c, from, () => ({ ...north, z: -0.6 }), 150);
    assert.equal(slow.p.egg, 1, `stepping off broke it (seed ${seed})`);
    const bold = run(
      c,
      from,
      (q) => ({ ...north, jump: q.z < edge + 0.5 }),
      150,
    );
    assert.equal(bold.p.egg, 0, `the jump should break it (seed ${seed})`);
  }
});
test("sacks, sails and round bales crack an egg", () => {
  const c = buildCourse("eggrun", 3, "clear");
  for (const mat of ["sack", "sail", "roundbale"])
    for (const p of find(c, mat)) assert.ok(p.hit, mat);
  const s = find(c, "sack").find((p) => p.p[0] === 0);
  assert.equal(run(c, [0, 2.4, s.p[2]], () => ({ x: 0, z: 0 }), 400).p.egg, 0);
});
for (const [seed, sky] of [
  [11, "clear"],
  [90, "clear"],
  [47, "rain"],
])
  test(`twelve bots carry their eggs home (seed ${seed}, ${sky})`, () => {
    const c = buildCourse("eggrun", seed, sky),
      w = new World(c),
      ps = Array.from({ length: 12 }, (_, i) => newPlayer(c, i)),
      rand = rng(seed),
      brains = ps.map(() => newBrain("normal"));
    let t = 0,
      broken = 0;
    w.onTouch = (q) => w.touch(q, t);
    for (t = 1; t < c.time * TICK; t++) {
      for (const p of ps) {
        step(w, p, botInput(w, p, brains[p.slot], t, rand), t);
        if (p.ev & EV.EGG) broken++;
      }
      separate(ps);
      w.prune(t - 3);
      if (ps.every((p) => p.done)) break;
    }
    const home = ps.filter((p) => p.done).map((p) => p.done / TICK);
    assert.ok(home.length >= 9, `only ${home.length} finished`);
    assert.ok(Math.min(...home) > 30, `too easy: ${Math.min(...home)} s`);
    assert.ok(broken >= 3 && broken <= 40, `${broken} eggs broken`);
  });
test("all eggs share four draws, and follow, crack, hide and mend", async () => {
  const old = globalThis.document,
    pen = new Proxy({}, { get: () => () => {}, set: () => true });
  globalThis.document = {
    createElement: () => ({ getContext: () => pen }),
  };
  try {
    const { Scene, Group, Vector3 } = await import("three"),
      { makeEgg } = await import("../src/egg.js"),
      scene = new Scene(),
      fx = { emit: () => drops++ },
      eggs = [0, 1, 2].map(() => makeEgg({ pbr: false, shadow: 0, tex: 512 })),
      heads = eggs.map((e, i) => {
        const h = new Group();
        h.position.set(i, 1.8, 0);
        h.add(e.object);
        scene.add(h);
        return h;
      });
    let drops = 0,
      triangles = 0;
    const frame = (dt = 1 / 60) => {
      for (const e of eggs) e.update(dt, 5);
      scene.updateMatrixWorld();
    };
    frame();
    const pools = scene.children.at(-1).children,
      count = () => pools.map((o) => o.count).join();
    assert.equal(pools.length, 4);
    assert.equal(count(), "3,3,0,0");
    for (const o of pools.slice(0, 2))
      triangles +=
        (o.geometry.index || o.geometry.attributes.position).count / 3;
    assert.ok(triangles <= 900, `${triangles} triangles`);
    // Element 12 to 14 of an instance's matrix is where it stands.
    assert.equal(Math.round(pools[1].instanceMatrix.array[16 * 2 + 12]), 2);
    const at = new Vector3(1, 1.8, 0);
    eggs[1].crack(fx, null, at);
    at.set(9, 9, 9);
    frame();
    assert.ok(drops > 20);
    assert.equal(count(), "3,2,1,12");
    heads[0].visible = false;
    for (let i = 0; i < 100; i++) frame();
    assert.equal(count(), "2,1,1,0");
    eggs[1].mend();
    frame();
    assert.equal(count(), "2,2,0,0");
    for (const e of eggs) e.dispose();
    assert.ok(!scene.children.some((o) => o.children.length === 4));
  } finally {
    globalThis.document = old;
  }
});
