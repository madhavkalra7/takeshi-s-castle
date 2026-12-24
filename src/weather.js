// Rain, night and storm on top of a built course: what falls, what glows and
// what shines. The sky, the light, the lake and the hills belong to world.js.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { rng } from "../shared/courses.js";
import {
  uTime,
  uHype,
  uLamps,
  uLampBox,
  uFlash,
  LAMPS,
  PLACE,
  RINGS,
  ringMap,
  rippleNormals,
} from "./world.js";

const WARM = [1, 0.62, 0.27],
  COOL = [0.86, 0.94, 1.08],
  HEAD = 8.8, // lamp height above the deck
  SIDE = 13.2; // how far from the middle of a race the masts stand
// How dark a soaked surface gets: timber and soil drink the rain, steel and
// vinyl only shine.
const SOAK = {
  wood: 0.56,
  bark: 0.56,
  mud: 0.55,
  dirt: 0.58,
  rock: 0.62,
  board: 0.6,
  rubber: 0.7,
  rust: 0.66,
  steel: 0.72,
  metal: 0.82,
  cloth: 0.78,
  straw: 0.6,
  litter: 0.6,
  jute: 0.6,
  painted: 0.75,
  farmsign: 0.75,
};
// Weight of rain per graphics tier, and how each weather uses it.
const DROPS = { low: 420, medium: 850, high: 1500, ultra: 2200 },
  HITS = { low: 70, medium: 130, high: 220, ultra: 280 };
const FALL = {
  rain: { wind: [0.9, 0.5], speed: 9, drops: 1.2, light: 0.55, bed: 0.34 },
  storm: { wind: [3.8, 2.3], speed: 11, drops: 2.1, light: 0.72, bed: 0.55 },
};
// What wet or floodlit course materials share. A film of water mirrors the dark
// shore low down (uLow) and the sky above it (uHigh).
const FILM = {
  uTime,
  uLamps,
  uLampBox,
  uRip: { value: null },
  uRing: { value: null },
  uLow: { value: new THREE.Color() },
  uHigh: { value: new THREE.Color() },
};
const tierName = (t) =>
  t.pbr ? (t.post ? "ultra" : "high") : t.shadow ? "medium" : "low";

// Layout (no drawing: tested in Node) ---------------------------------------
// Height of the running surface at z; checkpoints know it.
export function floorAt(course, z) {
  if (course.arena) return course.topY;
  const c = [
    ...course.checkpoints.map((q) => [q.p[2], q.p[1]]),
    [course.endZ, course.topY],
  ];
  if (z >= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++)
    if (z >= c[i][0])
      return (
        c[i - 1][1] +
        ((c[i][1] - c[i - 1][1]) * (z - c[i - 1][0])) / (c[i][0] - c[i - 1][0])
      );
  return course.topY;
}
// Which square metres outside the running lanes are built on, by whatever the
// course has there: cranes, cannons, tanks, jetties.
export function builtOn(group) {
  const cells = new Set(),
    v = new THREE.Vector3();
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    o.updateWorldMatrix(true, false);
    const p = o.geometry.attributes.position,
      ix = o.geometry.index;
    for (let i = 0; i < (ix || p).count; i += 3) {
      let a = 1e9,
        b = -1e9,
        c = 1e9,
        d = -1e9;
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k);
        v.applyMatrix4(o.matrixWorld);
        a = Math.min(a, v.x);
        b = Math.max(b, v.x);
        c = Math.min(c, v.z);
        d = Math.max(d, v.z);
      }
      if (b < 10 && a > -10) continue;
      for (let x = Math.floor(a); x <= b; x++)
        for (let z = Math.floor(c); z <= d; z++) cells.add(x + "," + z);
    }
  });
  return (x, z, r = 1.5) => {
    for (let i = Math.floor(x - r); i <= x + r; i++)
      for (let j = Math.floor(z - r); j <= z + r; j++)
        if (cells.has(i + "," + j)) return true;
    return false;
  };
}
// Where the floodlight masts stand: in pairs along a race, in a ring around an
// arena, clear of cannon fire and, where possible, of the crowd's view.
export function mastPlan(course, stands = [], taken = () => false) {
  const out = [];
  if (course.type === "football") {
    // Behind the long stand, and in the near corners, out of the camera's way.
    for (const [x, z] of [
      [-26, -23],
      [-9, -23],
      [9, -23],
      [26, -23],
      [-24.5, 21.5],
      [24.5, 21.5],
    ])
      out.push({ x, y: course.topY + HEAD, z, to: [x * 0.35, 0] });
    return out;
  }
  if (course.arena) {
    const n = 6,
      y = course.topY + HEAD;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2 + 0.05;
      out.push({ x: Math.sin(a) * 29.5, y, z: Math.cos(a) * 29.5, to: [0, 0] });
    }
    return out;
  }
  const shots = course.parts
      .filter((p) => p.motion?.k === "shot")
      .map((p) => p.p[2]),
    rows = stands.filter((s) => Math.abs(s[0]) > 8),
    from = 3,
    to = course.endZ + 1,
    n = Math.max(2, Math.round((from - to) / 19));
  // Standing in something is worst, then cannon fire, then blocking a view.
  const cost = (x, z) => {
    const row = rows.some((s) => Math.abs(s[1] - z) < s[3] / 2 + 1.4);
    return (
      (taken(x, z) || taken(-x, z) || (row && x > SIDE) ? 1000 : 0) +
      (shots.some((s) => Math.abs(s - z) < 1) ? 100 : 0) +
      (row ? 10 : 0) +
      (x - SIDE) * 2
    );
  };
  for (let i = 0; i <= n; i++) {
    const want = from + ((to - from) * i) / n;
    let best = 1e9,
      x = SIDE,
      z = want;
    for (let a = SIDE; a < SIDE + 9; a++)
      for (let d = -7; d <= 7; d += 0.5) {
        const c = cost(a, want + d) + Math.abs(d);
        if (c < best) ((best = c), (x = a), (z = want + d));
      }
    const y = floorAt(course, z) + HEAD;
    for (const s of [-1, 1]) out.push({ x: s * x, y, z, to: [s * 2, z + 5] });
  }
  return out;
}
// Warm lamps: a row on the start and finish gantries, strings of bulbs between
// the flags of a checkpoint.
export function warmPlan(course) {
  const out = [],
    flags = course.props.filter((p) => p.model === "flag");
  for (const g of course.props)
    if (g.model === "gantry" || g.model === "finish")
      for (let i = 0; i < 6; i++)
        out.push({
          x: g.p[0] + (i - 2.5) * (g.s / 6),
          y: g.p[1] + 6.95,
          z: g.p[2] + 0.42,
          gate: true,
        });
  for (let i = 0; i + 1 < flags.length; i += 2) {
    const [a, b] = [flags[i].p, flags[i + 1].p];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      out.push({
        x: a[0] + (b[0] - a[0]) * t,
        y: a[1] + 3.98 - Math.sin(t * Math.PI) * 0.42,
        z: a[2] + (b[2] - a[2]) * t,
        string: i / 2,
        // No bulb where the cord is tied, nor behind the flag of the left pole.
        bare: k === 10 || t * (b[0] - a[0]) < 1.4,
      });
    }
  }
  return out;
}
// Little lamps along the edges of the decks, so nobody runs off in the dark.
export function edgePlan(course) {
  const out = [],
    v = new THREE.Vector3(),
    m = new THREE.Matrix4(),
    e = new THREE.Euler(0, 0, 0, "YXZ"),
    floors = course.parts.filter(
      (p) =>
        p.shape === "box" &&
        !p.motion &&
        /^(deck|mud|steel|belt|dirt|slick|stack)$/.test(p.mat),
    );
  const open = (x, y, z) =>
    !floors.some(
      (q) =>
        Math.abs(x - q.p[0]) < q.s[0] &&
        Math.abs(z - q.p[2]) < q.s[2] &&
        Math.abs(q.p[1] + q.s[1] - y) < 0.6 + Math.abs(q.rot[0]) * q.s[2],
    );
  for (const p of floors) {
    e.set(...p.rot);
    m.makeRotationFromEuler(e).setPosition(...p.p);
    const add = (x, z) =>
      out.push(
        v
          .set(x, p.s[1] + 0.04, z)
          .applyMatrix4(m)
          .toArray(),
      );
    const long = p.s[2] >= p.s[0] ? 2 : 0,
      wide = 2 - long,
      n = Math.max(1, Math.round((p.s[long] * 2) / 2.6));
    for (const s of [-1, 1]) {
      const side = s * (p.s[wide] - 0.07);
      v.setComponent(wide, side + s * 0.3);
      v.setComponent(long, 0);
      v.y = p.s[1];
      v.applyMatrix4(m);
      if (open(v.x, v.y, v.z))
        for (let i = 0; i <= n; i++) {
          const t = (i / n - 0.5) * (p.s[long] * 2 - 0.2);
          long === 2 ? add(side, t) : add(t, side);
        }
      const end = s * (p.s[long] - 0.07),
        k = Math.max(1, Math.round((p.s[wide] * 2) / 1.7));
      v.setComponent(long, end + s * 0.4);
      v.setComponent(wide, 0);
      v.y = p.s[1];
      v.applyMatrix4(m);
      if (open(v.x, v.y, v.z))
        for (let i = 1; i < k; i++) {
          const t = (i / k - 0.5) * p.s[wide] * 2;
          long === 2 ? add(t, end) : add(end, t);
        }
    }
  }
  for (const p of course.parts)
    if (p.mat === "disc" && !p.motion)
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        out.push([
          p.p[0] + Math.sin(a) * (p.r - 0.35),
          p.p[1] + p.h / 2 + 0.05,
          p.p[2] + Math.cos(a) * (p.r - 0.35),
        ]);
      }
  return out;
}
// The light map: one texel per metre, straight down. rgb is half the strength
// of the floodlight there, alpha marks the lamps for wet decks to mirror.
export function lampMap(course, masts, warm) {
  let hx = 7,
    z0 = 2,
    z1 = course.endZ;
  if (course.arena) {
    hx = z0 = 1;
    for (const p of course.parts) {
      if (p.hit) continue;
      hx = Math.max(hx, Math.abs(p.p[0]) + (p.s ? p.s[0] : p.r));
      z0 = Math.max(z0, Math.abs(p.p[2]) + (p.s ? p.s[2] : p.r));
    }
    z1 = -z0;
  }
  const X = 46,
    top = z0 + 44,
    w = X * 2,
    h = Math.ceil(top - z1 + 44),
    data = new Uint8Array(w * h * 4),
    pool = new Float32Array(h);
  for (let j = 0; j < h; j++) {
    const z = z1 - 44 + j + 0.5;
    for (const q of masts)
      if (q.x > 0) pool[j] += Math.exp(-(((q.z - z) / 9.5) ** 2));
  }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = i - X + 0.5,
        z = z1 - 44 + j + 0.5,
        d = Math.hypot(
          Math.max(0, Math.abs(x) - hx),
          Math.max(0, z - z0, z1 - z),
        ),
        // Lamps fade with distance; nothing is left at the rim of the map.
        base =
          (1 + (d / 19) ** 2) ** -1.35 *
          Math.min(1, Math.max(0, (43 - d) / 14)),
        even = course.arena ? 0.5 : Math.min(1, pool[j]),
        near = Math.exp(-((x / 9) ** 2)),
        k = base * (0.86 + (even - 0.6) * 0.42 * near + 0.1 * near);
      const c = [k, k, k];
      let mirror = 0;
      if (Math.abs(x) < 16)
        for (const q of warm) {
          const g = (x - q.x) ** 2 + (z - q.z) ** 2;
          if (g > 60) continue;
          const f = Math.exp(-g / (q.gate ? 14 : 7)) * (q.gate ? 0.14 : 0.05);
          for (let n = 0; n < 3; n++) c[n] += WARM[n] * f;
          mirror += Math.exp(-g / 1.6) * 0.35;
        }
      for (const q of masts) {
        const dx = (x - q.x) / 1.3,
          dz = (z - q.z) / (course.arena ? 2.4 : 5.5);
        if (Math.abs(dx) < 3) mirror += Math.exp(-dx * dx - dz * dz);
      }
      const o = (j * w + i) * 4;
      for (let n = 0; n < 3; n++) data[o + n] = Math.min(255, c[n] * 127.5);
      data[o + 3] = Math.min(255, mirror * 255);
    }
  return { data, w, h, box: [-X, z1 - 44, 1 / w, 1 / h] };
}
const CELL = 0.25;
// How high the topmost surface is above each quarter metre, for raindrops to
// land on. -1 is open water. Tiles that drop away are kept apart in `tiles`.
export function roofMap(course) {
  const solid = [],
    tiles = [];
  let a = 1e9,
    b = -1e9,
    c = 1e9,
    d = -1e9;
  for (const p of course.parts) {
    const k = p.motion?.k;
    if (p.hit || p.door || (k && k !== "tile" && !(k === "spin" && !p.rot[2])))
      continue;
    if (p.rot[1] || p.rot[2] || p.shape === "sphere") continue;
    if (p.shape === "cyl" && Math.abs(p.rot[0]) > 0.5) continue;
    const x = p.s ? p.s[0] : p.r,
      z = p.s ? p.s[2] : p.r;
    a = Math.min(a, p.p[0] - x);
    b = Math.max(b, p.p[0] + x);
    c = Math.min(c, p.p[2] - z);
    d = Math.max(d, p.p[2] + z);
    (k === "tile" ? tiles : solid).push(p);
  }
  if (a > b) a = b = c = d = 0;
  a -= 1;
  c -= 1;
  const w = Math.ceil((b - a + 1) / CELL),
    h = Math.ceil((d - c + 1) / CELL),
    data = new Float32Array(w * h).fill(-1);
  const roof = { data, w, h, box: [a, c, 1 / (w * CELL), 1 / (h * CELL)] };
  for (const p of solid) stamp(roof, p);
  roof.tiles = tiles.sort((p, q) => p.p[1] - q.p[1]);
  roof.base = tiles.length ? data.slice() : null;
  for (const p of tiles) stamp(roof, p);
  return roof;
}
function stamp({ data, w, h, box }, p) {
  const X = p.s ? p.s[0] : p.r * 0.96,
    Z = p.s ? p.s[2] * Math.cos(p.rot[0]) : p.r * 0.96,
    t = Math.tan(p.rot[0]),
    top = p.s ? p.s[1] / Math.cos(p.rot[0]) : p.h / 2;
  for (
    let j = Math.max(0, Math.ceil((p.p[2] - Z - box[1]) / CELL - 0.5));
    j < h;
    j++
  ) {
    const z = box[1] + (j + 0.5) * CELL - p.p[2];
    if (z > Z) break;
    for (
      let i = Math.max(0, Math.ceil((p.p[0] - X - box[0]) / CELL - 0.5));
      i < w;
      i++
    ) {
      const x = box[0] + (i + 0.5) * CELL - p.p[0];
      if (x > X) break;
      if (!p.s && x * x + z * z > X * X) continue;
      const y = p.p[1] + top - z * t;
      if (y > data[j * w + i]) data[j * w + i] = y;
    }
  }
}
// Lightning far behind the hills: one slow swell of light at a time, 8 to 15
// seconds apart, and thunder a while later. Nothing ever flickers.
export class Lightning {
  constructor(rand = Math.random) {
    this.rand = rand;
    this.wait = 4 + rand() * 6;
    this.t = 99;
    this.far = this.rumble = 0;
  }
  // -> how bright it is now, 0..1
  step(dt) {
    this.t += dt;
    if (this.rumble > 0 && (this.rumble -= dt) <= 0) this.boom = true;
    if ((this.wait -= dt) <= 0) {
      this.wait = 8 + this.rand() * 7;
      this.t = 0;
      this.far = this.rand();
      this.rumble = 1.5 + this.far * 2.5;
      this.fresh = true;
    }
    const t = this.t,
      rise = Math.min(1, t / 0.28);
    if (t > 4) return 0;
    return (
      rise * rise * (3 - 2 * rise) * Math.exp(-Math.max(0, t - 0.28) / 0.5) +
      0.3 * Math.exp(-(((t - 1) / 0.28) ** 2))
    );
  }
}

// Drawing --------------------------------------------------------------------
const quad = () => new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0);
// One small mesh drawn many times, with per-copy numbers.
function copies(base, attrs, n) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
  for (const [k, [a, size]] of Object.entries(attrs))
    g.setAttribute(k, new THREE.InstancedBufferAttribute(a, size));
  g.instanceCount = n;
  return g;
}
const glow = (o) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    ...o,
  });
// Vertex-coloured, two-sided, and as cheap as the graphics tier asks for.
const matte = (tier, p) =>
  new THREE[tier.pbr ? "MeshStandardMaterial" : "MeshLambertMaterial"]({
    vertexColors: true,
    side: THREE.DoubleSide,
    ...(tier.pbr && p),
  });
const OUT =
  "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";
function rod(a, b, r, color, seg = 5) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
    g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, true);
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      d.clone().normalize(),
    ),
  );
  return paint(
    g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
    color,
  );
}
const tone = new THREE.Color();
function paint(g, color) {
  if (Array.isArray(color)) tone.setRGB(...color);
  else tone.set(color);
  const n = g.attributes.position.count,
    c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([tone.r, tone.g, tone.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.deleteAttribute("uv");
  return g;
}
// A lattice mast on a pontoon with two rows of floodlights. -> where they are
function mast(q, out) {
  const base = -3,
    top = q.y + 0.5,
    bays = Math.round((top - base) / 1.7),
    w = (y) => 0.52 - 0.24 * ((y - base) / (top - base)),
    at = (k, y) => [
      q.x + (k === 0 || k === 3 ? -1 : 1) * w(y),
      y,
      q.z + (k < 2 ? -1 : 1) * w(y),
    ],
    steel = 0x3f484e;
  for (let k = 0; k < 4; k++) {
    out.push(rod(at(k, base), at(k, top), 0.05, steel));
    for (let i = 1; i < bays; i++) {
      const y = base + (i / bays) * (top - base),
        y2 = base + ((i + 1) / bays) * (top - base);
      out.push(
        rod(
          at((k + (i % 2)) % 4, y),
          at((k + 1 - (i % 2)) % 4, y2),
          0.032,
          steel,
          3,
        ),
      );
    }
  }
  const box = (w, h, d, x, y, z, c) =>
    out.push(
      paint(new THREE.BoxGeometry(w, h, d).translate(q.x + x, y, q.z + z), c),
    );
  box(2.6, 0.7, 2.6, 0, 0.04, 0, 0x262d33);
  box(2.5, 0.04, 2.5, 0, 0.4, 0, 0x515a61);
  for (const s of [-1, 1]) {
    box(2.66, 0.12, 0.08, 0, 0.38, s * 1.3, 0xa87f22);
    box(0.08, 0.12, 2.66, s * 1.3, 0.38, 0, 0xa87f22);
    for (const t of [-1, 1])
      box(0.6, 0.44, 0.6, s * 0.72, 0.64, t * 0.72, 0x6f726f);
  }
  box(0.42, 0.6, 0.8, Math.sign(q.x) * 1.02, 0.72, 0, 0x2f4a3e);
  const turn = Math.atan2(q.to[0] - q.x, q.to[1] - q.z),
    head = new THREE.Matrix4().makeRotationY(turn).setPosition(q.x, q.y, q.z);
  const add = (g) => out.push(g.applyMatrix4(head)),
    lamps = [];
  for (const y of [-0.42, 0.42])
    add(rod([-1.75, y, 0.12], [1.75, y, 0.12], 0.045, steel));
  for (const y of [-0.42, 0.42])
    for (const x of [-1.32, -0.44, 0.44, 1.32]) {
      add(
        paint(
          new THREE.CylinderGeometry(0.36, 0.24, 0.34, 12, 1, true)
            .rotateX(Math.PI / 2 + 0.42)
            .translate(x, y - 0.05, 0.36),
          0x1c2125,
        ),
      );
      const glass = paint(
        new THREE.CircleGeometry(0.33, 14)
          .rotateX(0.42)
          .translate(x, y - 0.1, 0.49),
        [0.42, 0.47, 0.56],
      );
      glass.attributes.color.setXYZ(0, 3.4, 3.7, 4.2);
      add(glass);
      add(
        paint(
          new THREE.CircleGeometry(0.14, 10)
            .rotateX(0.42)
            .translate(x, y - 0.105, 0.5),
          [10, 11, 13],
        ),
      );
      lamps.push(new THREE.Vector3(x, y - 0.12, 0.55).applyMatrix4(head));
    }
  return lamps;
}

export class Weather {
  constructor(scene) {
    this.scene = scene;
    this.undo = [];
    this.owned = [];
    this.group = null;
    this.calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
  }
  async set(course, tier, { env, mesh }) {
    this.dispose();
    const { wet, night } = course,
      kind = course.weather;
    this.bed = wet ? ["rain_loop", FALL[kind].bed] : [null];
    if (!wet && !night) return;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.env = env;
    this.eye = null;
    if (night) this.lights(course, tier, env, mesh);
    if (wet) this.rain(course, tier, FALL[kind], night, mesh, env);
    this.surfaces(mesh, {
      wet,
      night,
      kind,
      rich: tier.pbr,
      rings: wet && tier.normals,
    });
    if (kind === "storm") {
      this.bolt = new Lightning();
      this.base = {
        fill: env.fill.intensity,
        env: this.scene.environmentIntensity,
      };
    }
  }
  add(geometry, material, order) {
    const o = new THREE.Mesh(geometry, material);
    o.frustumCulled = false;
    o.renderOrder = order;
    this.owned.push(geometry, material);
    this.group.add(o);
    return o;
  }

  // Masts, lamps, their glow and their reflections ---------------------------
  lights(course, tier, env, mesh) {
    const masts = mastPlan(course, env.stands, builtOn(mesh.group)),
      warm = warmPlan(course),
      edge = edgePlan(course),
      map = lampMap(course, masts, warm);
    this.top = Math.max(...masts.map((q) => q.y));
    const t = new THREE.DataTexture(map.data, map.w, map.h);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.owned.push(t);
    uLamps.value = t;
    uLampBox.value.set(...map.box);
    const parts = [];
    for (const q of masts) q.lamps = mast(q, parts);
    let last = null;
    for (const q of warm) {
      if (q.gate) {
        parts.push(
          rod(
            [q.x, q.y - 0.3, q.z - 0.42],
            [q.x, q.y, q.z - 0.1],
            0.03,
            0x59636b,
            4,
          ),
          paint(
            new THREE.CylinderGeometry(0.07, 0.2, 0.24, 10, 1, true)
              .rotateX(-0.5)
              .translate(q.x, q.y, q.z),
            0x24292d,
          ),
          paint(
            new THREE.CircleGeometry(0.17, 10)
              .rotateX(Math.PI / 2 - 0.5)
              .translate(q.x, q.y - 0.1, q.z + 0.05),
            [9, 5.6, 2.6],
          ),
        );
        last = null;
      } else {
        const p = [q.x, q.y, q.z];
        if (last?.s === q.string)
          parts.push(rod(last.p, p, 0.012, 0x15181a, 3));
        last = { s: q.string, p };
        if (q.bare) continue;
        parts.push(
          paint(
            new THREE.IcosahedronGeometry(0.055, 1).translate(
              q.x,
              q.y - 0.07,
              q.z,
            ),
            [9, 5.6, 2.6],
          ),
        );
      }
    }
    for (const g of parts)
      for (const k of Object.keys(g.attributes))
        if (!["position", "normal", "color"].includes(k)) g.deleteAttribute(k);
    const steel = matte(tier, { roughness: 0.55, metalness: 0.3 });
    // Colours above white are lamps that are on.
    steel.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        "totalEmissiveRadiance+=max(vColor-1.,0.);diffuseColor.rgb=min(diffuseColor.rgb,1.);",
      );
    };
    steel.customProgramCacheKey = () => "masts";
    this.add(
      mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))),
      steel,
      1,
    );
    // Glow around every lamp: place and radius, colour and how much of it is
    // hidden from behind, aim. Rain spreads the light further.
    const P = [],
      C = [],
      D = [];
    const lamp = (x, y, z, r, c, k, hide = 0, aim = [0, 0, 0]) => {
      P.push(x, y, z, r);
      C.push(...c.map((v) => v * k), hide);
      D.push(...aim);
    };
    const dir = new THREE.Vector3();
    for (const q of masts) {
      dir.set(q.to[0] - q.x, -HEAD * 0.7, q.to[1] - q.z).normalize();
      const aim = dir.toArray();
      lamp(
        q.x,
        q.y,
        q.z,
        course.wet ? 5.4 : 4,
        COOL,
        course.wet ? 0.55 : 0.4,
        0.6,
        aim,
      );
      for (const l of q.lamps) lamp(...l.toArray(), 1.15, COOL, 0.8, 1, aim);
    }
    for (const q of warm)
      if (!q.bare)
        lamp(
          q.x,
          q.y - 0.08,
          q.z,
          q.gate ? 0.95 : 0.36,
          WARM,
          q.gate ? 0.8 : 0.7,
        );
    for (const q of edge) lamp(...q, 0.17, WARM, 0.55);
    this.add(
      copies(
        quad(),
        {
          aP: [new Float32Array(P), 4],
          aC: [new Float32Array(C), 4],
          aD: [new Float32Array(D), 3],
        },
        P.length / 4,
      ),
      glow({
        vertexShader: `attribute vec4 aP,aC;attribute vec3 aD;varying vec3 c;varying vec2 q;varying float core;
        void main(){
          vec3 e=cameraPosition-aP.xyz;float l=length(e);e/=l;
          vec4 m=viewMatrix*vec4(aP.xyz+e*min(.8,l*.25),1.);
          q=vec2(position.x,position.y*2.-1.);core=aP.w>3.?0.:1.4;
          m.xy+=q*aP.w*(1.+l*.011);
          c=aC.rgb*(1.-aC.w*(1.-smoothstep(-.1,.6,dot(e,aD))))*exp(-l*.0045);
          gl_Position=projectionMatrix*m;
        }`,
        fragmentShader: `varying vec3 c;varying vec2 q;varying float core;
        void main(){float d=length(q);if(d>1.)discard;
          gl_FragColor=vec4(c*(core*exp(-d*d*34.)+(1.-d)*(1.-d)*exp(-d*3.6)*.42),1.);${OUT}}`,
      }),
      7,
    );
    // The long reflection of each lamp on the lake: a strip from the viewer
    // toward the lamp in which every ripple that tilts the right way glints.
    const lights = [
      ...masts.map((q) => [q.x, q.y, q.z, 1, ...COOL]),
      ...course.props
        .filter((q) => q.model === "gantry" || q.model === "finish")
        .flatMap((q) =>
          [-1, 1].map((s) => [s * 4.6, q.p[1] + 6.9, q.p[2], 0.5, ...WARM]),
        ),
    ];
    this.add(
      copies(
        quad(),
        {
          aL: [new Float32Array(lights.flatMap((l) => l.slice(0, 4))), 4],
          aC: [new Float32Array(lights.flatMap((l) => l.slice(4))), 3],
        },
        lights.length,
      ),
      glow({
        uniforms: { uTime, uRip: { value: rippleNormals() } },
        vertexShader: `attribute vec4 aL;attribute vec3 aC;varying vec3 w,l,c;varying float s;
        void main(){
          vec2 d=aL.xz-cameraPosition.xz;float D=max(length(d),.1);d/=D;
          float h=max(cameraPosition.y,.4),m=D*h/(h+aL.y),a=mix(m*.3,mix(m,D,.62),position.y);
          vec2 p=cameraPosition.xz+d*a+vec2(-d.y,d.x)*position.x*(1.+a*.075);s=position.x;
          w=vec3(p.x,.04,p.y);l=aL.xyz;c=aC*aL.w*exp(-D*.006);
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
        }`,
        // The ripples are the ones of waterMaterial().
        fragmentShader: `varying vec3 w,l,c;varying float s;uniform float uTime;uniform sampler2D uRip;
        void main(){
          vec3 v=cameraPosition-w;float far=length(v);v/=far;
          vec3 h=normalize(v+normalize(l-w));
          vec2 a=texture2D(uRip,w.xz*.11+vec2(uTime*.018,uTime*.026)).xy*2.-1.;
          vec2 b=texture2D(uRip,w.zx*.31+vec2(-uTime*.05,uTime*.035)).xy*2.-1.;
          vec2 e=h.xz/h.y-(a*.4+b*.42)*.34;
          float soft=mix(.0035,.011,smoothstep(10.,60.,far));
          float f=.1+.9*pow(1.-max(dot(v,h),0.),4.);
          gl_FragColor=vec4(c*f*1.5*exp(-dot(e,e)/soft)*(1.-s*s),1.);${OUT}}`,
      }),
      3,
    );
  }

  // Rain -----------------------------------------------------------------------
  rain(course, tier, fall, night, mesh, env) {
    const r = rng(course.seed + 41),
      name = tierName(tier),
      n = Math.round(DROPS[name] * fall.drops),
      seeds = (k) => new Float32Array(Array.from({ length: k * 4 }, () => r()));
    this.fall = fall;
    // Everything falls inside a box that travels with the viewer: near drops in
    // a small one, distant rain in a large one.
    const u = (this.u = {
      uEye: { value: new THREE.Vector3() },
      uFwd: { value: new THREE.Vector3(0, 0, -1) },
      uMove: { value: new THREE.Vector3() },
      uVel: { value: new THREE.Vector3(0, -9, 0) },
      uSize: { value: new THREE.Vector2(1280, 720) },
      uLight: {
        value: new THREE.Color(night ? 0x5d6f86 : 0xcfd8dc),
      },
      uThin: { value: fall.light },
      uTime,
      uLamps,
      uLampBox,
    });
    const lit = night
      ? LAMPS +
        // Brightest in the beams right below the lamps.
        `vec3 light(vec3 p){vec4 l=texture2D(uLamps,(p.xz-uLampBox.xy)*uLampBox.zw);
        return uLight*(.3+2.6*l.rgb+4.*l.a*(1.-smoothstep(${this.top.toFixed(1)},${(this.top + 2).toFixed(1)},p.y)));}`
      : "vec3 light(vec3 p){return uLight;}";
    const drops = this.add(
      copies(quad(), { aS: [seeds(n), 4] }, n),
      glow({
        uniforms: u,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: `attribute vec4 aS;uniform vec3 uEye,uFwd,uMove,uVel,uLight;uniform vec2 uSize;uniform float uThin;
        varying vec4 c;varying vec2 q;${lit}
        void main(){
          float k=fract(aS.w*57.),B=aS.w<.26?6.5:aS.w<.6?16.:40.;
          vec3 o=uEye+uFwd*B*.44-B*.5,p=aS.xyz*B+uMove*(.88+.24*k);
          p=o+mod(p-o,B);
          vec4 a=viewMatrix*vec4(p,1.),b=viewMatrix*vec4(p-uVel*(.017+.014*k)*(1.+B*.022),1.);
          if(max(a.z,b.z)>-.75){gl_Position=vec4(2.,2.,2.,1.);return;}
          vec4 A=projectionMatrix*a,Z=projectionMatrix*b;
          vec2 d=(A.xy/A.w-Z.xy/Z.w)*uSize;d/=max(length(d),1e-3);
          // Real drops are thinner than a pixel: draw one pixel, but fainter.
          float px=(.0026+.0001*B)*uSize.y*projectionMatrix[1][1]*.5/A.w,w=clamp(px,1.15,2.6);
          vec4 P=mix(Z,A,position.y);
          P.xy+=vec2(d.y,-d.x)*position.x*w/uSize*P.w;
          gl_Position=P;q=position.xy;
          float f=uThin*min(1.,px/w)*smoothstep(.75,2.2,-a.z)*(1.-smoothstep(B*.62,B*.9,-a.z));
          c=vec4(light(p),1.)*f;
        }`,
        fragmentShader: `varying vec4 c;varying vec2 q;
        void main(){gl_FragColor=c*(1.-q.x*q.x)*smoothstep(0.,.45,q.y)*(1.-smoothstep(.86,1.,q.y));gl_FragColor.a*=.6;}`,
      }),
      9,
    );
    drops.onBeforeRender = (renderer) =>
      renderer.getDrawingBufferSize(u.uSize.value);
    // Splashes: each one picks a new spot near the viewer every time it ends.
    const roof = (this.roof = roofMap(course)),
      t = new THREE.DataTexture(
        roof.data,
        roof.w,
        roof.h,
        THREE.RedFormat,
        THREE.FloatType,
      );
    t.needsUpdate = true;
    this.owned.push((this.roofTex = t));
    this.tiles = roof.tiles.length
      ? mesh.movers.filter((m) => m.list[0].motion?.k === "tile")
      : [];
    this.wait = 0;
    const m = Math.round(HITS[name] * Math.sqrt(fall.drops));
    this.add(
      copies(quad(), { aS: [seeds(m), 4] }, m),
      glow({
        uniforms: {
          ...u,
          uRoof: { value: t },
          uRoofBox: { value: new THREE.Vector4(...roof.box) },
        },
        blending: THREE.NormalBlending,
        vertexShader: `attribute vec4 aS;uniform vec3 uEye,uFwd,uLight;uniform float uTime;uniform sampler2D uRoof;uniform vec4 uRoofBox;
        varying vec3 c;varying vec4 q;${lit}
        void main(){
          float t=uTime*(1.7+aS.w*.8)+aS.z*17.,n=floor(t),f=(t-n)*1.9;
          gl_Position=vec4(2.,2.,2.,1.);
          if(f>1.)return;
          float R=19.;
          vec2 o=uEye.xz+uFwd.xz*R*.42-R*.5,p=fract(aS.xy+n*vec2(.7549,.5698))*R;
          p=o+mod(p-o,R);
          vec2 uv=(p-uRoofBox.xy)*uRoofBox.zw;
          float y=texture2D(uRoof,uv).r;
          if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))y=-1.;
          bool wet=y<0.;y=max(y,0.);
          vec3 w=vec3(p.x,y+.012,p.y),e=uEye-w;float l=length(e);
          if(e.y<.05||l<1.4)return;
          float s=(wet?.115:.085)*(.7+.6*aS.w)*(1.+l*.03);
          vec3 r=normalize(vec3(e.z,0.,-e.x));
          w+=r*position.x*s+vec3(0.,(position.y*2.-.35)*s,0.);
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
          c=light(w);q=vec4(position.x,position.y*2.-.35,f,(1.-smoothstep(9.,17.,l)));
        }`,
        // A ring that spreads on the floor and a few drops thrown up from it.
        fragmentShader: `varying vec3 c;varying vec4 q;
        void main(){
          float f=q.z,r=length(q.xy*vec2(1.,2.9))-f*.85;
          float a=(1.-smoothstep(0.,.2,abs(r)))*(1.-f)*.55;
          for(float i=0.;i<4.;i++){
            float s=(i-1.5)*.36;
            vec2 d=q.xy-vec2(s*f*1.5,(2.9-abs(s)*1.6)*f*(1.-f)*.9);
            a+=(1.-smoothstep(.02,.13,length(d)))*(1.-f*f);
          }
          gl_FragColor=vec4(c,min(a,1.)*q.w*.62);
        }`,
      }),
      8,
    );
    this.umbrellas(env.fans, r, night, tier);
  }
  // About a third of the crowd came prepared.
  umbrellas(fans, r, night, tier) {
    const who = (fans || []).filter(() => r() < 0.3);
    if (!who.length) return;
    const N = 8,
      pos = [],
      nor = [],
      col = [],
      v = [
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
      ],
      n = new THREE.Vector3(),
      e = new THREE.Vector3(),
      at = (o, i, k) => {
        const a = (i / N) * Math.PI * 2,
          [rad, y] = [
            [0.02, 0.27],
            [0.34, 0.2],
            [0.56, 0.02],
          ][k];
        return o.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
      };
    for (let i = 0; i < N; i++)
      for (let k = 0; k < 2; k++) {
        at(v[0], i, k);
        at(v[1], i + 1, k);
        at(v[2], i, k + 1);
        at(v[3], i + 1, k + 1);
        n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])).normalize();
        for (const j of [0, 1, 2, 1, 3, 2]) {
          pos.push(...v[j].toArray());
          nor.push(...n.toArray());
          const s = i % 2 ? 1 : 0.86;
          col.push(s, s, s);
        }
      }
    const handle = rod([0, -0.75, 0], [0, 0.32, 0], 0.012, 0x2a2d30, 3);
    const h = handle.toNonIndexed();
    pos.push(...h.attributes.position.array);
    nor.push(...h.attributes.normal.array);
    col.push(...h.attributes.color.array);
    const g = new THREE.BufferGeometry();
    for (const [k, a] of [
      ["position", pos],
      ["normal", nor],
      ["color", col],
    ])
      g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
    const m = matte(tier, { roughness: 0.42 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime, uHype, uLamps, uLampBox });
      s.vertexShader = s.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute vec4 aInst;uniform float uTime,uHype;",
        )
        .replace(
          "#include <project_vertex>",
          // The same hop as the spectator underneath, see billboard().
          "#include <project_vertex>\nmvPosition=viewMatrix*(modelMatrix*instanceMatrix*vec4(transformed,1.)+vec4(0.,abs(sin(uTime*(6.+aInst.y*4.)+aInst.z*20.))*.16*uHype*aInst.w,0.,0.));gl_Position=projectionMatrix*mvPosition;",
        );
      if (night)
        s.fragmentShader = s.fragmentShader
          .replace("#include <common>", "#include <common>\n" + LAMPS)
          .replace(
            "#include <aomap_fragment>",
            PLACE +
              "vec3 lamp=lamps(at)*.7;reflectedLight.directDiffuse*=lamp;reflectedLight.directSpecular*=lamp;reflectedLight.indirectDiffuse*=lamp;",
          );
    };
    m.customProgramCacheKey = () => "umbrella" + night;
    const o = new THREE.InstancedMesh(g, m, who.length),
      M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      E = new THREE.Euler(),
      colours = [
        0x1b2230, 0x24282b, 0x24282b, 0x1d2124, 0x6d2b29, 0x32585b, 0x9b8048,
        0xaab0b1, 0x34496a, 0x47543d,
      ],
      data = new Float32Array(who.length * 4);
    who.forEach((f, i) => {
      E.set((r() - 0.5) * 0.34, r() * 6.3, (r() - 0.5) * 0.34);
      M.compose(
        v[0].set(f.x + (r() - 0.5) * 0.2, f.y + f.h * 0.84, f.z),
        q.setFromEuler(E),
        v[1].setScalar(0.95 + r() * 0.2),
      );
      o.setMatrixAt(i, M);
      o.setColorAt(i, tone.set(colours[Math.floor(r() * colours.length)]));
      data.set(f.a, i * 4);
    });
    g.setAttribute("aInst", new THREE.InstancedBufferAttribute(data, 4));
    o.frustumCulled = false;
    o.renderOrder = 1;
    this.owned.push(g, m, o);
    this.group.add(o);
  }

  // Everything the course is made of gets wet, or stands in lamp light. ---------
  surfaces(mesh, { wet, night, kind, rich, rings }) {
    const seen = new Map();
    mesh.group.traverse((o) => {
      for (const m of [o.material].flat())
        if (m && !seen.has(m)) seen.set(m, "");
    });
    for (const k in mesh.mats)
      if (seen.has(mesh.mats[k])) seen.set(mesh.mats[k], k);
    FILM.uRip.value = rippleNormals();
    if (rings) FILM.uRing.value = ringMap();
    FILM.uLow.value.set(night ? 0x05080b : 0x4a5653);
    FILM.uHigh.value.set(night ? 0x26303c : 0xc9d1d4);
    for (const [m, name] of seen) {
      const pbr = m.isMeshStandardMaterial;
      // Lake water was made for this weather already.
      if (m.userData.weather) continue;
      if (!pbr && !m.isMeshLambertMaterial && !m.isMeshPhongMaterial) {
        // Unlit paint must not glow in the dark.
        if (
          night &&
          m.isMeshBasicMaterial &&
          m.blending === THREE.NormalBlending
        ) {
          const c = m.color.clone();
          this.undo.push(() => m.color.copy(c));
          m.color.multiplyScalar(0.42);
        }
        continue;
      }
      // Under lamps the dark of soaked wood would swallow the course.
      const soak = 1 - (1 - (SOAK[name] ?? 0.86)) * (night ? 0.6 : 1),
        old = ["onBeforeCompile", "customProgramCacheKey"].map((k) => [
          k,
          Object.hasOwn(m, k) ? m[k] : null,
        ]),
        before = m.onBeforeCompile,
        key = m.customProgramCacheKey();
      this.undo.push(() => {
        for (const [k, f] of old)
          if (f) m[k] = f;
          else delete m[k];
        m.needsUpdate = true;
      });
      m.customProgramCacheKey = () => `${key}|${kind}${soak}${rich}${rings}`;
      m.onBeforeCompile = (s, r) => {
        before.call(m, s, r);
        // The renderer keeps every variant of a shader but only the uniforms of
        // the one it compiled last, so all variants get all of them.
        Object.assign(s.uniforms, FILM);
        if (kind === "storm" && name === "cloth")
          s.vertexShader = s.vertexShader
            .replace("uTime*5.", "uTime*14.")
            .replace("uTime*3.", "uTime*9.")
            .replace("k*.16", "k*.23");
        let f = s.fragmentShader.replace(
          "#include <common>",
          `#include <common>
          ${night ? LAMPS + "float gleam(vec2 p){return texture2D(uLamps,(p-uLampBox.xy)*uLampBox.zw).a;}" : ""}${wet ? "uniform sampler2D uRip;uniform vec3 uLow,uHigh;" : ""}${wet && rings ? "uniform float uTime;" + RINGS : ""}`,
        );
        f = f.replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
          ${PLACE}
          ${
            wet
              ? `vec3 wn=(vec4(nonPerturbedNormal,0.)*viewMatrix).xyz;
          float level=smoothstep(.45,.95,wn.y);
          ${rings ? "vec3 rg=ring(at.xz*.47,uTime*1.2);" : ""}
          vec2 pud=texture2D(uRip,at.xz*.037).xy*.62+texture2D(uRip,at.zx*.121).xy*.38;
          float film=level*smoothstep(0.,.05,pud.x-.515-(min(dot(diffuseColor.rgb,vec3(.33)),.3)-.1)*.35);
          diffuseColor.rgb*=mix(1.,${soak.toFixed(2)},.45+.55*level)*(1.-.2*film);
          ${
            pbr
              ? `roughnessFactor=mix(roughnessFactor*mix(.8,.5,level),.07,film);
          normal=normalize(mix(normal,nonPerturbedNormal,film*.88));
          ${rings ? "normal=normalize(normal+(viewMatrix*vec4(rg.x,0.,rg.y,0.)).xyz*film*.7);" : ""}`
              : ""
          }`
              : ""
          }`,
        );
        if (night)
          f = f
            .replace(
              "#include <aomap_fragment>",
              `#include <aomap_fragment>
            vec3 lamp=lamps(at)*mix(.3,1.,smoothstep(-.6,2.1,at.y));
            reflectedLight.directDiffuse*=lamp;reflectedLight.directSpecular*=lamp;reflectedLight.indirectDiffuse*=.3+.7*lamp;`,
            )
            .replace(
              "#include <opaque_fragment>",
              // Lamps on every side draw a thin bright edge, even around black
              // iron, and black rubber turns grey at a flat angle.
              `float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
            outgoingLight+=lamp*edge*edge*mix(edge*vec3(.17,.19,.22),vec3(.062,.068,.077),smoothstep(.3,.8,(vec4(normal,0.)*viewMatrix).y));
            #include <opaque_fragment>`,
            );
        if (wet)
          f = f
            .replace(
              "#include <aomap_fragment>",
              // A film of water mirrors the misty trees at a flat angle and the
              // sky only above them.
              `#include <aomap_fragment>
            vec3 wv=(vec4(geometryViewDir,0.)*viewMatrix).xyz,wr=reflect(-wv,normalize(wn+vec3(pud.x-.5,0.,pud.y-.5)*.12${rings ? "+vec3(rg.x,0.,rg.y)*film*.4" : ""}));
            float fr=.045+.955*pow(1.-clamp(dot(wn,wv),0.,1.),4.),sheen=level*mix(.42*clamp(dot(diffuseColor.rgb,vec3(4.)),.4,1.),1.,film);
            float open=smoothstep(.2,.5,wr.y+(texture2D(uRip,wr.xz*.55).x-.5)*.9);
            reflectedLight.indirectSpecular*=mix(.22,1.,open);`,
            )
            .replace(
              "#include <opaque_fragment>",
              `${pbr && rich ? "" : "outgoingLight=mix(outgoingLight,mix(uLow,uHigh,open),sheen*(fr*.85+.05*film));"}
            ${
              night
                ? // Wet planks smear a lamp into a long streak toward the viewer.
                  `vec2 hit=wr.xz*(${HEAD.toFixed(1)}/max(wr.y,.05));
            outgoingLight+=(gleam(at.xz+hit*.62)*.55+gleam(at.xz+hit)+gleam(at.xz+hit*1.6)*.6)*sheen*(.12+fr)*(.55+1.1*pud.y)*vec3(1.5,1.65,1.85);`
                : ""
            }
            #include <opaque_fragment>`,
            );
        s.fragmentShader = f;
      };
      m.needsUpdate = true;
    }
  }

  update(dt, camera, { audio } = {}) {
    if (this.bed && audio) {
      audio.ambient?.(...this.bed);
      this.bed = null;
    }
    if (!this.group) return;
    if (this.fall) this.pour(dt, camera);
    if (this.bolt) this.storm(dt, camera, audio);
  }
  pour(dt, camera) {
    const u = this.u,
      { wind, speed } = this.fall,
      t = uTime.value,
      gust = 1 + 0.35 * Math.sin(t * 0.7) + 0.2 * Math.sin(t * 1.9 + 1),
      p = camera.position;
    this.eye ||= p.clone();
    this.run ||= new THREE.Vector3();
    // Someone who runs through rain sees it come at them.
    const v = u.uVel.value.subVectors(p, this.eye).divideScalar(dt || 1);
    if (v.length() > 25) v.set(0, 0, 0);
    this.run.lerp(v, 1 - Math.exp(-6 * dt));
    this.eye.copy(p);
    v.set(wind[0] * gust, -speed, wind[1] * gust);
    u.uMove.value.addScaledVector(v, dt);
    if (u.uMove.value.length() > 4000) u.uMove.value.set(0, 0, 0);
    v.addScaledVector(this.run, -0.7);
    u.uEye.value.copy(p);
    camera.getWorldDirection(u.uFwd.value);
    // Fallen tiles no longer catch rain.
    if (this.tiles.length && (this.wait -= dt) < 0) {
      this.wait = 0.2;
      let sum = 0;
      const up = new Set();
      for (const { list, meshes } of this.tiles) {
        const a = meshes[0].instanceMatrix.array;
        list.forEach((q, i) => {
          if (Math.abs(a[i * 16 + 13] - q.p[1]) < 0.35)
            (up.add(q), (sum += q.id + 1));
        });
      }
      if (sum !== this.sum) {
        this.sum = sum;
        const { data, base, tiles } = this.roof;
        data.set(base);
        for (const q of tiles) if (up.has(q)) stamp(this.roof, q);
        this.roofTex.needsUpdate = true;
      }
    }
  }
  storm(dt, camera, audio) {
    const b = this.bolt,
      light = b.step(dt),
      calm = this.calm?.matches;
    if (b.fresh) {
      b.fresh = false;
      // Ahead of the viewer, low over the hills, where it can be seen.
      const d = camera.getWorldDirection(new THREE.Vector3()),
        a = Math.atan2(d.x, d.z) + (b.rand() - 0.5) * 1.3;
      uFlash.value.set(Math.sin(a) * 0.93, 0.36, Math.cos(a) * 0.93, 0);
    }
    const k = calm ? 0 : light * (1 - b.far * 0.45);
    uFlash.value.w = k * 0.5;
    this.env.fill.intensity = this.base.fill * (1 + k * 0.45);
    this.scene.environmentIntensity = this.base.env * (1 + k * 0.6);
    if (b.boom) {
      b.boom = false;
      audio?.play("thunder", 0.95 - b.far * 0.5, 1 - b.far * 0.14);
    }
  }
  // Undoes everything, so the next round starts from a dry, sunny course.
  dispose() {
    for (const f of this.undo) f();
    for (const o of this.owned) o.dispose();
    if (this.group) this.scene.remove(this.group);
    this.undo = [];
    this.owned = [];
    this.group = this.fall = this.bolt = this.u = null;
    this.tiles = [];
    uFlash.value.w = 0;
    uLamps.value = null;
    this.bed = [null];
  }
}
