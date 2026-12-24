import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { COURSES, buildCourse } from "../shared/courses.js";
import { pose } from "../shared/sim.js";
import { standPlan, waterMaterial, uLamps, uFlash } from "../src/world.js";
import {
  Weather,
  Lightning,
  mastPlan,
  warmPlan,
  edgePlan,
  lampMap,
  roofMap,
  builtOn,
} from "../src/weather.js";

const every = (f) => {
  for (const { id } of COURSES)
    for (const seed of [3, 1234]) f(buildCourse(id, seed, "storm"), id);
};
// Half the size of a part along x and z, however it is turned.
const reach = (p, m) => {
  const [a, b, c] = p.s || [p.r, p.h ? p.h / 2 : p.r, p.r];
  return [0, 2].map(
    (k) =>
      Math.abs(m[k * 3]) * a +
      Math.abs(m[k * 3 + 1]) * b +
      Math.abs(m[k * 3 + 2]) * c,
  );
};

test("floodlight masts never stand in the course, a stand or a line of fire", () => {
  every((c, id) => {
    const stands = standPlan(c),
      masts = mastPlan(c, stands);
    assert.ok(masts.length >= 6 && masts.length <= 32, id);
    for (const p of c.parts) {
      const shot = p.motion?.k === "shot",
        end = p.motion ? 40 : 0;
      for (let t = 0; t <= end; t += shot ? 0.03 : 0.2) {
        const o = pose(p, t);
        if (!o.on) continue;
        const [x, z] = reach(p, o.m),
          // A ball passes over the pontoon but not through the mast.
          wide = shot ? 0.45 : 1.35;
        for (const q of masts)
          if (Math.abs(o.x - q.x) < x + wide && Math.abs(o.z - q.z) < z + wide)
            assert.fail(
              `${id}: mast at ${q.x.toFixed(1)}, ${q.z.toFixed(1)} in ${p.mat}`,
            );
      }
    }
    for (const q of masts) {
      for (const [x, z, turn, w] of stands) {
        const dx = q.x - x,
          dz = q.z - z,
          side = dx * Math.cos(turn) - dz * Math.sin(turn),
          front = dx * Math.sin(turn) + dz * Math.cos(turn);
        assert.ok(
          Math.abs(side) > w / 2 + 0.6 || front > 1 || front < -5,
          `${id}: mast in a stand`,
        );
      }
      for (const p of c.props)
        if (p.model === "cannon")
          assert.ok(Math.hypot(p.p[0] - q.x, p.p[2] - q.z) > 3, id);
    }
  });
});

test("masts step aside for scenery built beside the course", () => {
  const c = buildCourse("punch", 3, "night"),
    group = new THREE.Group(),
    wall = new THREE.Mesh(new THREE.BoxGeometry(1, 9, 60));
  wall.position.set(13, 4, -40);
  group.add(wall);
  const masts = mastPlan(c, standPlan(c), builtOn(group));
  for (const q of masts)
    if (Math.abs(q.z + 40) < 31) assert.ok(Math.abs(q.x) > 14.8, String(q.x));
  assert.ok(masts.some((q) => Math.abs(q.x) < 14));
});

test("every deck is lit and the light map fades out at its rim", () => {
  every((c, id) => {
    const masts = mastPlan(c, standPlan(c)),
      { data, w, h, box } = lampMap(c, masts, warmPlan(c));
    for (let i = 0; i < w; i++)
      for (const j of [0, h - 1])
        assert.equal(data[(j * w + i) * 4], 0, id + " rim");
    for (const p of c.parts) {
      if (p.mat !== "deck" || p.motion) continue;
      const i = Math.floor(p.p[0] - box[0]),
        j = Math.floor(p.p[2] - box[1]);
      assert.ok(data[(j * w + i) * 4] > 80, `${id}: dark at ${p.p}`);
    }
    const edge = edgePlan(c);
    assert.ok(edge.length < 1200 && edge.flat().every(Number.isFinite), id);
  });
});

test("raindrops land on decks, on tiles that still hang, or on the lake", () => {
  const c = buildCourse("springs", 3, "rain"),
    { data, w, box } = roofMap(c),
    at = (x, z) =>
      data[Math.floor((z - box[1]) * 4) * w + Math.floor((x - box[0]) * 4)];
  const deck = c.parts.find((p) => p.mat === "deck");
  assert.ok(
    Math.abs(at(deck.p[0], deck.p[2]) - deck.p[1] - deck.s[1]) < 0.01 + 1e-6,
  );
  assert.equal(data[0], -1);
  const f = roofMap(buildCourse("fallthrough", 3, "rain"));
  assert.ok(f.tiles.length > 50);
  assert.ok(f.base.every((y) => y === -1) && f.data.some((y) => y > 10));
});

test("lightning is rare, soft and never flickers", () => {
  for (const dt of [1 / 60, 1 / 20]) {
    const l = new Lightning(),
      flashes = [],
      booms = [];
    let last = 0,
      rising = false,
      peaks = 0;
    for (let t = 0; t < 900; t += dt) {
      const k = l.step(dt);
      if (l.fresh) (flashes.push(t), (l.fresh = false));
      if (l.boom) (booms.push(t), (l.boom = false));
      assert.ok(k >= 0 && k <= 1.01);
      if (dt < 0.02) assert.ok(Math.abs(k - last) < 0.12, "jumps");
      if (k < last - 1e-4 && rising) ((rising = false), peaks++);
      else if (k > last + 1e-4) rising = true;
      last = k;
    }
    assert.ok(flashes.length > 50);
    flashes.forEach((t, i) => {
      if (i) assert.ok(t - flashes[i - 1] >= 7.9);
      if (booms[i]) assert.ok(booms[i] - t > 1.4 && booms[i] - t < 4.2);
    });
    assert.ok(peaks <= flashes.length * 2);
  }
});

test("no lightning for people who asked for less motion", async () => {
  const weather = new Weather(new THREE.Scene()),
    course = buildCourse("sweep", 3, "storm"),
    played = [],
    audio = { ambient() {}, play: (name) => played.push(name) },
    fill = { intensity: 1 },
    camera = new THREE.PerspectiveCamera();
  for (const matches of [false, true]) {
    let glow = 0;
    weather.calm = { matches };
    await weather.set(
      course,
      { shadow: 0 },
      {
        env: { stands: standPlan(course), fans: [], fill },
        mesh: { group: new THREE.Group(), mats: {}, movers: [] },
      },
    );
    for (let i = 0; i < 2400; i++) {
      weather.update(1 / 60, camera, { audio });
      glow = Math.max(glow, uFlash.value.w);
    }
    assert.equal(glow > 0, !matches);
  }
  assert.ok(played.length >= 4 && played.every((n) => n === "thunder"));
  weather.dispose();
});

test("weather comes and goes without a trace", async () => {
  const scene = new THREE.Scene(),
    weather = new Weather(scene),
    heard = [],
    audio = { ambient: (...a) => heard.push(a[0]), play() {} },
    camera = new THREE.PerspectiveCamera(),
    tier = { pbr: true, normals: true, shadow: 2048 },
    group = new THREE.Group(),
    mats = {
      wood: new THREE.MeshStandardMaterial(),
      cloth: new THREE.MeshLambertMaterial(),
    },
    neon = new THREE.MeshBasicMaterial({ color: 0xffffff }),
    pool = waterMaterial(0x224433),
    own = () => {};
  mats.cloth.onBeforeCompile = own;
  for (const m of [...Object.values(mats), neon, pool])
    group.add(new THREE.Mesh(new THREE.BoxGeometry(), m));
  const water = pool.onBeforeCompile,
    keys = Object.values(mats).map((m) => m.customProgramCacheKey());
  for (const id of ["fallthrough", "tug", "gully"])
    for (const kind of ["storm", "clear", "rain", "night", "clear"]) {
      const course = buildCourse(id, 3, kind),
        env = {
          stands: standPlan(course),
          fans: [{ x: 9, y: 3, z: 9, h: 2.3, a: [0, 0, 0, 0] }],
          fill: { intensity: 1 },
        };
      scene.environmentIntensity = 0.5;
      await weather.set(course, tier, {
        env,
        mesh: { group, mats, movers: [] },
      });
      for (let i = 0; i < 40; i++) weather.update(0.5, camera, { audio });
      assert.equal(pool.onBeforeCompile, water, "a pool is left alone");
      if (kind === "clear") {
        assert.equal(scene.children.length, 0);
        assert.equal(uLamps.value, null);
        assert.equal(uFlash.value.w, 0);
        assert.equal(neon.color.getHex(), 0xffffff);
        assert.equal(mats.cloth.onBeforeCompile, own);
        assert.ok(!Object.hasOwn(mats.wood, "onBeforeCompile"));
        assert.deepEqual(
          Object.values(mats).map((m) => m.customProgramCacheKey()),
          keys,
        );
        assert.equal(heard.at(-1), null);
      } else {
        assert.equal(scene.children.length, 1);
        assert.equal(heard.at(-1), course.wet ? "rain_loop" : null);
        // Each shader hook still finds the places it hooks into.
        for (const [k, lib] of [
          ["wood", "standard"],
          ["cloth", "lambert"],
        ]) {
          const s = {
            uniforms: {},
            vertexShader: THREE.ShaderLib[lib].vertexShader,
            fragmentShader: THREE.ShaderLib[lib].fragmentShader,
          };
          mats[k].onBeforeCompile(s);
          for (const u of ["uLamps", "uLampBox", "uRip", "uRing", "uHigh"])
            assert.ok(u in s.uniforms, "every variant has all uniforms");
          if (course.night)
            assert.match(s.fragmentShader, /vec3 lamp=lamps[^]*float edge=/);
          if (course.wet) assert.match(s.fragmentShader, /float open=/);
          assert.match(s.fragmentShader, /vec3 at=cameraPosition/);
        }
      }
    }
  weather.dispose();
  weather.dispose();
  assert.equal(scene.children.length, 0);
});
