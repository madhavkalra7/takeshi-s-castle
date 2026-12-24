import test from "node:test";
import assert from "node:assert/strict";
import { World, newPlayer, step, separate, pose, TICK } from "../shared/sim.js";
import { COURSES, buildCourse, rng } from "../shared/courses.js";
import { newBrain, botInput } from "../server/bots.js";
import { Recorder, Replay } from "../src/replay.js";
import { podiumSpot } from "../src/podium.js";

// Bots draw their habits from here: the same rounds on every run.
Math.random = rng(1);

const r2 = (v) => Math.round(v * 100) / 100,
  snap = (t, ps) => ({
    t,
    p: ps.map((p, id) => [
      id + 1,
      ...[p.x, p.y, p.z, p.yaw].map(r2),
      r2(p.vx - (p.gx || 0)),
      r2(p.vy),
      r2(p.vz - (p.gz || 0)),
      (p.ground ? 1 : 0) |
        (p.stun > 0 ? 2 : 0) |
        (p.dive > 0 ? 4 : 0) |
        (p.down > 0 ? 8 : 0) |
        (p.out ? 16 : 0) |
        (p.done ? 32 : 0) |
        (p.egg ? 64 : 0) |
        (p.lost > 0 ? 128 : 0) |
        (p.rope ? 256 : 0),
    ]),
    e: 0,
  });
// A round of bots, recorded the way a client hears of it.
function round(id, seed = 5, seconds = 40, options) {
  const course = buildCourse(id, seed, "clear"),
    world = new World(course),
    ps = Array.from({ length: 12 }, (_, i) => newPlayer(course, i)),
    brains = ps.map(() => newBrain("normal")),
    rec = new Recorder();
  let s = seed * 7919,
    t = 0,
    touches = [];
  const rand = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  world.onTouch = (q) => world.touch(q, t) && touches.push([q.id, t]);
  rec.reset(course, world, options);
  for (t = 1; t < seconds * TICK; t++) {
    for (const p of ps)
      step(world, p, botInput(world, p, brains[p.slot], t, rand), t);
    separate(ps);
    world.prune(t - 40);
    if (t % 3) continue;
    const q = snap(t, ps);
    if (touches.length) ((q.x = touches), (touches = []));
    rec.add(q);
  }
  return { rec, world, course };
}
for (const id of [
  "splinter",
  "gully",
  "wrecking",
  "eggrun",
  "hightide",
  "fallthrough",
  "crossfire",
  "barrels",
])
  test(`${id}: finds a real fall and plays it smoothly`, () => {
    const { rec, world } = round(id),
      at = performance.now(),
      c = rec.best(),
      took = performance.now() - at;
    assert.ok(c, "something must have gone wrong for somebody");
    assert.ok(took < 1500, `took ${took.toFixed(0)} ms`);
    assert.ok(c.title.length > 2 && c.title.length <= 20, c.title);
    assert.ok(c.from <= c.hit && c.hit < c.end && c.end < c.to);
    assert.ok(c.to - c.from < 5 * TICK);
    const play = new Replay(c, world),
      seen = { stun: 0, down: 0, lost: 0 };
    let last = null,
      t = 0;
    do {
      const h = play.people.get(c.id);
      assert.ok(h, "the hero is there from start to end");
      for (const k in seen) seen[k] ||= h[k];
      if (last)
        assert.ok(
          Math.hypot(h.x - last[0], h.y - last[1], h.z - last[2]) < 0.75,
          "no jumps between frames",
        );
      last = [h.x, h.y, h.z];
      t += 1 / 60;
    } while (play.update(1 / 60) && t < 20);
    assert.ok(seen.stun || seen.down || seen.lost, "a fall is a fall");
    assert.ok(t > 1.8 && t < 7, `${t.toFixed(1)} s on screen`);
    assert.equal(play.update(1 / 60), false);
  });

test("memory stays bounded and a quiet round has no replay", () => {
  const course = buildCourse("splinter", 1, "clear"),
    world = new World(course),
    ps = Array.from({ length: 12 }, (_, i) => newPlayer(course, i)),
    rec = new Recorder();
  rec.reset(course, world);
  assert.equal(rec.best(), null);
  for (let t = 3; t < 400 * TICK; t += 3) rec.add(snap(t, ps));
  assert.equal(rec.best(), null);
  assert.ok(rec.bytes < 2e6, `${rec.bytes} bytes`);
  rec.add(snap(6, ps));
  assert.equal(rec.tickOf(rec.n - 1), 400 * TICK - 3, "old news is ignored");
});

test("a boosted player gets the replay", () => {
  const plain = round("wrecking").rec.best(),
    other = (plain.id % 12) + 1,
    mine = round("wrecking", 5, 40, { boost: new Map([[other, 50]]) }).rec;
  assert.equal(mine.best().id, other);
});

test("tiles are drawn as they were, not as they are", () => {
  const { rec, world } = round("barrels"),
    c = rec.best(),
    tile = world.colliders.find((p) => p.motion?.k === "tile"),
    rare = Math.floor(c.hit) - 30;
  rec.touches.set(tile.id, [rare, rare + 2000]);
  world.setTouched(tile.id, rare + 2000);
  const play = new Replay(c, world);
  assert.equal(world.touchedAt(tile.id, c.hit), rare);
  play.stop();
  assert.equal(world.touchedAt(tile.id, c.hit), undefined);
});

// The stage and the way to its camera, against everything on the course.
test("the podium stands free on every course", () => {
  // On the pitch it takes the centre circle, clear of the boards.
  const spot = podiumSpot(buildCourse("football", 1));
  assert.ok(Math.abs(spot.p[2]) + 2.8 < 12 && spot.p[1] === 2.4);
  const half = [4.6, 2.8],
    front = 7.6; // the camera never backs off further where it is tight
  for (const { id } of COURSES.filter((c) => c.id !== "football"))
    for (const seed of [1, 2, 3, 4]) {
      const c = buildCourse(id, seed, "clear"),
        { p, yaw } = podiumSpot(c),
        [sin, cos] = [Math.sin(yaw), Math.cos(yaw)],
        local = (x, z) => [
          (x - p[0]) * cos - (z - p[2]) * sin,
          (x - p[0]) * sin + (z - p[2]) * cos,
        ],
        // How far a disc at (x, z) is outside the stage.
        off = (x, z, r) => {
          const [u, v] = local(x, z);
          return (
            Math.hypot(
              Math.max(0, Math.abs(u) - half[0]),
              Math.max(0, Math.abs(v) - half[1]),
            ) - r
          );
        };
      for (const q of c.parts) {
        const r = q.s ? Math.hypot(q.s[0], q.s[2]) : Math.max(q.r, 0),
          reach = q.shape === "cyl" ? Math.hypot(q.r, q.h / 2) : r;
        if (!c.arena && q.p[2] < c.endZ + 19) continue; // the finish deck
        for (let t = 0; t < (q.motion ? 40 : 1); t += 0.05) {
          const o = pose(q, t);
          if (o.on && Math.abs(o.y - p[1]) < 6)
            assert.ok(off(o.x, o.z, reach) > 0, `${id}: ${q.mat} in the way`);
        }
      }
      for (const q of c.props)
        assert.ok(off(q.p[0], q.p[2], 1.6) > 0, `${id}: ${q.model}`);
      if (c.arena) {
        // Behind the stage a stand, in front of the lens nothing.
        assert.ok(Math.hypot(half[0], half[1] + Math.hypot(p[0], p[2])) < 22.8);
        const lens = [p[0] + sin * front, p[2] + cos * front];
        for (const q of c.parts)
          if (q.mat !== "arm" && !q.motion?.life)
            assert.ok(
              Math.hypot(q.p[0] - lens[0], q.p[2] - lens[1]) >
                Math.hypot(q.s?.[0] ?? q.r, q.s?.[2] ?? 0) - 0.6 ||
                Math.abs(q.p[1] - p[1] - 2.7) > 0.8,
              `${id}: ${q.mat} at the lens`,
            );
      } else {
        assert.equal(p[1], c.topY);
        assert.ok(p[2] - half[1] > c.endZ + 0.4, "clear of the end wall");
        assert.ok(p[2] + half[1] < c.finishZ - 4, "clear of the finish");
      }
    }
  const c = buildCourse("hightide", 1, "clear");
  assert.ok(podiumSpot(c, 12).p[1] > 12, "it floats when the tide is in");
});
