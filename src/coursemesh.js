import * as THREE from "three";
import { STAGE_MATS } from "./stageview.js";
import {
  mergeGeometries,
  mergeVertices,
} from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { texture, model } from "./assets.js";
import { rng } from "../shared/courses.js";
import { uTime } from "./world.js";
import {
  Tank,
  tideMaterials,
  tideMover,
  tidePart,
  tideStand,
  squirt,
} from "./tank.js";
import { layPitch } from "./pitch.js";
import {
  PLACE_MATS,
  dress,
  extra,
  placeMaterials,
  placeMover,
  placePart,
  placeProp,
} from "./places.js";
import { farmMaterials, farmMover, farmPart, farmProp, strew } from "./farm.js";

const col = new THREE.Color();
function tint(g, color, jitter = 0) {
  g = g.index ? g : g;
  col.set(color);
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3),
    k = 1 + jitter;
  for (let i = 0; i < n; i++) a.set([col.r * k, col.g * k, col.b * k], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}
// Planar UVs in metres, chosen by the dominant face normal.
function planar(g, scale = 1, ou = 0, ov = 0, swap = false) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)),
      ay = Math.abs(n.getY(i)),
      az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) ((u = p.getX(i)), (v = p.getZ(i)));
    else if (ax >= az) ((u = p.getZ(i)), (v = p.getY(i)));
    else ((u = p.getX(i)), (v = p.getY(i)));
    uv[i * 2] = (swap ? v : u) * scale + ou;
    uv[i * 2 + 1] = (swap ? u : v) * scale + ov;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}
const M4 = new THREE.Matrix4(),
  E = new THREE.Euler(0, 0, 0, "YXZ"),
  V = new THREE.Vector3();
function matrixOf(p, rot = [0, 0, 0], out = new THREE.Matrix4()) {
  E.set(rot[0], rot[1], rot[2], "YXZ");
  return out.makeRotationFromEuler(E).setPosition(p[0], p[1], p[2]);
}
function rod(a, b, r, seg = 6) {
  const d = V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).clone(),
    l = d.length();
  const g = new THREE.CylinderGeometry(r, r, l, seg, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    d.normalize(),
  );
  return g
    .applyQuaternion(q)
    .translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}
// Lattice truss between two points, like real event rigging.
function truss(a, b, s = 0.32, r = 0.03) {
  const out = [],
    A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    d = B.clone().sub(A),
    L = d.length();
  d.normalize();
  const up =
      Math.abs(d.y) > 0.9
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3(0, 1, 0),
    s1 = new THREE.Vector3().crossVectors(d, up).normalize(),
    s2 = new THREE.Vector3().crossVectors(d, s1);
  const c = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(
    ([i, j]) =>
      (t) =>
        A.clone()
          .addScaledVector(d, t)
          .addScaledVector(s1, (i * s) / 2)
          .addScaledVector(s2, (j * s) / 2)
          .toArray(),
  );
  for (const f of c) out.push(rod(f(0), f(L), r));
  const n = Math.max(1, Math.round(L / (s * 1.6)));
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 4; k++)
      out.push(
        rod(c[k]((i / n) * L), c[(k + 1) % 4](((i + 1) / n) * L), r * 0.55, 4),
      );
  return out;
}
function planks(w, h, d, r, base = 0xe6d3b4) {
  const out = [],
    n = Math.max(1, Math.round(d / 0.26)),
    pd = d / n;
  for (let i = 0; i < n; i++) {
    const g = new RoundedBoxGeometry(
      w + (r() - 0.5) * 0.08,
      0.09,
      pd - 0.018,
      1,
      0.012,
    );
    planar(g, 0.55, r() * 7, r() * 7);
    tint(g, base, (r() - 0.5) * 0.42);
    g.rotateY((r() - 0.5) * 0.004).translate(
      (r() - 0.5) * 0.05,
      h / 2 - 0.045 + (r() - 0.5) * 0.007,
      -d / 2 + (i + 0.5) * pd,
    );
    out.push(g);
  }
  const beams = Math.max(2, Math.round(w / 2.4));
  for (let i = 0; i < beams; i++) {
    const g = new THREE.BoxGeometry(0.16, h - 0.1, d - 0.06);
    out.push(
      tint(planar(g, 0.6, r(), r(), true), 0x9c8468).translate(
        -w / 2 + 0.12 + (i / (beams - 1)) * (w - 0.24),
        -0.05,
        0,
      ),
    );
  }
  return out;
}
const flat = (gs) =>
  mergeGeometries(
    gs.map((g) => {
      const q = g.index ? g.toNonIndexed() : g;
      for (const k of Object.keys(q.attributes))
        if (!["position", "normal", "uv", "color"].includes(k))
          q.deleteAttribute(k);
      if (!q.attributes.color) tint(q, 0xffffff);
      if (!q.attributes.uv) planar(q);
      q.morphAttributes = {};
      return q;
    }),
  );
function sign(text, bg, fg = "#fff", w = 1024, h = 128) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  x.fillStyle = "rgba(0,0,0,.12)";
  for (let i = -2; i < 30; i++) {
    x.beginPath();
    x.moveTo(i * 60, 0);
    x.lineTo(i * 60 + 26, 0);
    x.lineTo(i * 60 - 40, h);
    x.lineTo(i * 60 - 66, h);
    x.fill();
  }
  x.fillStyle = fg;
  x.font = `italic 900 ${h * 0.74}px "Barlow Condensed", Impact, sans-serif`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(text, w / 2, h * 0.54);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export async function materials(tier) {
  const o = { max: tier.tex, anisotropy: tier.shadow ? 8 : 2 },
    N = (n) =>
      tier.normals ? texture(`tex/${n}_nor.webp`, { ...o, srgb: false }) : null,
    D = (n) => texture(`tex/${n}_diff.webp`, o),
    A = (n) =>
      tier.normals ? texture(`tex/${n}_arm.webp`, { ...o, srgb: false }) : null;
  const load = async (n, p = {}, arm = true) => {
    // Matte materials show the colours alone.
    if (!tier.pbr)
      return new THREE.MeshLambertMaterial({
        map: await D(n),
        vertexColors: true,
      });
    const [map, normalMap, a] = await Promise.all([
      D(n),
      N(n),
      arm ? A(n) : null,
    ]);
    const m = new THREE.MeshStandardMaterial({
      map,
      vertexColors: true,
      roughness: 0.85,
      ...p,
    });
    if (normalMap) m.normalMap = normalMap;
    if (a) {
      m.roughnessMap = m.metalnessMap = a;
      m.roughness = p.roughness ?? 1;
      m.metalness = p.metalness ?? 0;
    }
    return m;
  };
  const vinyl = async (roughness) => {
    const n = await N("leather_white");
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      metalness: 0,
    });
    if (n) ((m.normalMap = n), m.normalScale.set(0.45, 0.45));
    return m;
  };
  const [
    wood,
    bark,
    mud,
    dirt,
    rock,
    steel,
    metal,
    rust,
    board,
    rubber,
    pad,
    slick,
  ] = await Promise.all([
    load("plywood"),
    load("pine_bark"),
    load("brown_mud_02", { roughness: 0.62 }),
    load("forest_ground_04"),
    load("rock_face"),
    load("metal_plate", { metalness: 0.6 }),
    load("blue_metal_plate", { metalness: 0.35 }),
    load("rusty_painted_metal"),
    load("weathered_planks"),
    load("rubber_tiles", {}, false),
    vinyl(0.42),
    vinyl(0.1),
  ]);
  const paint = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.55,
  });
  const iron = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.38,
    metalness: 0.85,
  });
  const cloth = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  cloth.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nfloat k=uv.x;transformed.z+=sin(uTime*5.+k*7.+position.x)*k*.16;transformed.y+=sin(uTime*3.+k*4.)*k*.05;",
      );
  };
  return {
    wood,
    bark,
    mud,
    dirt,
    rock,
    steel,
    metal,
    rust,
    board,
    rubber,
    pad,
    slick,
    paint,
    iron,
    cloth,
  };
}
// A worn boulder: displaced icosphere with per-face planar UVs, so the
// texture has no poles or seams while it tumbles.
function rockShape(r, seed, detail) {
  const base = new THREE.IcosahedronGeometry(1, detail);
  base.deleteAttribute("uv");
  base.deleteAttribute("normal");
  const g = mergeVertices(base, 1e-4),
    p = g.attributes.position,
    R = rng(seed),
    k = Array.from({ length: 16 }, (_, i) => [
      (R() - 0.5) * (4 + i),
      (R() - 0.5) * (4 + i),
      (R() - 0.5) * (4 + i),
      R() * 6,
    ]);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    let d = 0;
    k.forEach(
      (q, j) =>
        (d +=
          Math.abs(Math.sin(q[0] * x + q[1] * y + q[2] * z + q[3])) /
          (1 + j * 0.4)),
    );
    const s = r * (0.8 + d * 0.036);
    p.setXYZ(i, x * s, y * s, z * s);
  }
  g.computeVertexNormals();
  const f = g.toNonIndexed(),
    P = f.attributes.position,
    uv = new Float32Array(P.count * 2);
  for (let t = 0; t < P.count; t += 3) {
    const c = [0, 1, 2].map((a) =>
        Math.abs(
          P.getComponent(t, a) +
            P.getComponent(t + 1, a) +
            P.getComponent(t + 2, a),
        ),
      ),
      a = c[0] > c[1] && c[0] > c[2] ? 0 : c[1] > c[2] ? 1 : 2;
    for (let q = t; q < t + 3; q++) {
      uv[q * 2] = P.getComponent(q, (a + 1) % 3) * 0.42;
      uv[q * 2 + 1] = P.getComponent(q, (a + 2) % 3) * 0.42;
    }
  }
  f.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return tint(f, 0xffffff, 0.2);
}
function normalised(gltf, size) {
  const gs = [];
  let mat;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.geometry,
      g = new THREE.BufferGeometry();
    for (const k of ["position", "normal", "uv"]) {
      const a = src.attributes[k],
        f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++)
        for (let j = 0; j < a.itemSize; j++)
          f[i * a.itemSize + j] = a.getComponent(i, j);
      g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
    }
    g.setIndex(src.index);
    gs.push(g.applyMatrix4(o.matrixWorld));
    mat ||= o.material;
  });
  const g = gs.length > 1 ? mergeGeometries(gs) : gs[0];
  g.computeBoundingBox();
  const b = g.boundingBox,
    c = b.getCenter(new THREE.Vector3()),
    s = b.getSize(new THREE.Vector3());
  g.translate(-c.x, -c.y, -c.z).scale(
    size[0] / s.x,
    size[1] / s.y,
    size[2] / s.z,
  );
  return [g, mat];
}
let belt;
function beltTexture() {
  if (belt) return belt;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = "#23282c";
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    x.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},.05)`;
    x.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
  }
  x.fillStyle = "rgba(0,0,0,.45)";
  for (let y = 0; y < 256; y += 32) x.fillRect(0, y, 256, 5);
  x.strokeStyle = "#e8b02a";
  x.lineWidth = 26;
  x.lineJoin = "round";
  x.beginPath();
  x.moveTo(62, 176);
  x.lineTo(128, 96);
  x.lineTo(194, 176);
  x.stroke();
  belt = new THREE.CanvasTexture(c);
  belt.colorSpace = THREE.SRGBColorSpace;
  belt.wrapS = belt.wrapT = THREE.RepeatWrapping;
  belt.anisotropy = 8;
  return belt;
}
const PAD = [0x1f8a8c, 0xe8dfca, 0xd9712b, 0xb8342c];

export { flat, planar, planks, rod, tint, truss };

export class CourseMesh {
  constructor(scene) {
    this.scene = scene;
    this.movers = [];
    this.group = null;
  }
  async build(course, tier) {
    const mats = (this.mats ||= await materials(tier)),
      r = rng(course.seed + 5);
    if (extra[course.scene] && !mats[extra[course.scene]])
      Object.assign(mats, await placeMaterials(tier, course.scene));
    if (course.egg && !mats.straw)
      Object.assign(mats, await farmMaterials(tier));
    // Only what this course has, and the light rocks for light devices.
    const has = (...m) => course.parts.some((p) => m.includes(p.mat)),
      lite = tier.pbr ? "" : ".lite",
      rocky = has("rock", "bank");
    const [crate, barrel, tyre, cannon, rockA, rockB] = await Promise.all(
      [
        has("crate") && "wooden_crate_01",
        has("barrel", "rust") && "Barrel_01",
        has("tyre") && "old_tyre",
        course.props.some((q) => q.model === "cannon") && "cannon_01",
        rocky && "rock_07" + lite,
        rocky && "namaqualand_boulder_03" + lite,
      ].map((m) => m && model(`models/${m}.glb`)),
    );
    this.dispose();
    if (course.tide && !mats.flow)
      Object.assign(mats, await tideMaterials(tier));
    const group = (this.group = new THREE.Group()),
      bins = {},
      movers = new Map();
    // Scanned rocks, instanced by source model.
    const rocks = [[], []],
      stone = (m, sx, sy, sz) =>
        rocks[r() < 0.5 ? 0 : 1].push(
          m
            .clone()
            .multiply(new THREE.Matrix4().makeRotationY(r() * 6.28))
            .scale(V.set(sx, sy, sz)),
        );
    this.owned = [];
    this.belts = [];
    const put = (mat, g, m) =>
      (bins[mat] ||= []).push(m ? g.applyMatrix4(m) : g);
    if (course.type === "football") {
      await layPitch(course, tier, { group, put, owned: this.owned });
      // The next round has begun meanwhile.
      if (this.group !== group) return;
    }
    const mover = (key, part, make) => {
      if (!movers.has(key)) movers.set(key, { list: [], make });
      movers.get(key).list.push(part);
    };
    // In the tank decks stand on steel towers instead, see tank.js.
    const pile = (x, y, z, rad = 0.17) =>
      course.tide ||
      put(
        "bark",
        planar(
          tint(new THREE.CylinderGeometry(rad, rad * 1.12, y + 4, 9), 0xd8c6b2),
          0.7,
        ).translate(x, (y - 4) / 2, z),
      );
    for (const p of course.parts) {
      // pitch.js has drawn these.
      if (p.mat === "turf" || p.mat === "boards") continue;
      // stageview.js draws these.
      if (STAGE_MATS.has(p.mat)) continue;
      // And these belong to arcadeview.js.
      if (p.mat === "own") continue;
      const m = matrixOf(p.p, p.rot),
        s = p.s && p.s.map((v) => v * 2);
      const key =
        p.mat +
        (p.s
          ? s.map((v) => v.toFixed(1)).join("x")
          : (p.r || 0).toFixed(1) + "h" + (p.h || 0).toFixed(1)) +
        (p.layer ?? "") +
        (p.mat === "cup" || p.mat === "stamper" ? p.tint : "");
      if (p.motion || p.door) {
        mover(p.door ? `door${p.tint}` : key, p, () =>
          PLACE_MATS.has(p.mat) ||
          (p.mat === "boulder" && course.scene === "snow")
            ? placeMover(p, s, r, course.scene)
            : this.moverGeometry(p, s, r, {
                crate,
                barrel,
                tyre,
                fine: tier.pbr,
              }),
        );
        if (course.tide) tideStand(p, put, course);
        continue;
      }
      if (course.scene && dress(p, s, m, course.scene, { put, r })) continue;
      if (PLACE_MATS.has(p.mat)) {
        placePart(p, s, m, { put, r });
        continue;
      }
      switch (course.tide && p.mat === "rail" ? "handrail" : p.mat) {
        case "deck":
          for (const g of planks(s[0], s[1], s[2], r)) put("wood", g, m);
          for (
            let z = -s[2] / 2 + 0.4;
            z <= s[2] / 2;
            z += Math.max(3, (s[2] - 0.8) / Math.ceil(s[2] / 5))
          )
            for (const x of [-1, 1])
              pile(p.p[0] + x * (s[0] / 2 - 0.25), p.p[1], p.p[2] + z);
          break;
        case "mud": {
          put(
            "mud",
            planar(
              tint(new RoundedBoxGeometry(...s, 2, 0.06), 0xfff0dc, 0.7),
              0.28,
              r(),
              r(),
            ),
            m,
          );
          for (let z = -s[2] / 2 + 0.6; z <= s[2] / 2; z += 4.2)
            for (const x of [-1, 1])
              pile(p.p[0] + x * (s[0] / 2 - 0.3), p.p[1], p.p[2] + z);
          break;
        }
        case "dirt":
          put(
            "dirt",
            planar(
              tint(new THREE.BoxGeometry(...s), 0xffffff, 0.35),
              0.24,
              r(),
              r(),
            ),
            m,
          );
          put(
            "rock",
            planar(
              tint(new THREE.BoxGeometry(s[0] + 1.4, 9, s[2]), 0xb9b4ac),
              0.14,
            ).translate(0, -4.7, 0),
            m,
          );
          break;
        case "bank": {
          const n = Math.round(s[2] / 2.1);
          for (let i = 0; i < n; i++) {
            const k = 2.7 + r() * 1.1;
            stone(
              m
                .clone()
                .multiply(
                  M4.makeTranslation(
                    Math.sign(p.p[0]) * (0.75 + r() * 0.5),
                    -0.35 + (r() - 0.5) * 0.6,
                    -s[2] / 2 + (i + 0.5) * (s[2] / n),
                  ),
                ),
              k,
              k * (0.85 + r() * 0.3),
              k,
            );
          }
          break;
        }
        case "rock":
          stone(m, p.r * 2.35, p.h * 1.12, p.r * 2.35);
          break;
        case "steel": {
          put(
            "steel",
            planar(
              tint(new RoundedBoxGeometry(s[0], 0.08, s[2], 1, 0.02), 0xf2f6f8),
              0.5,
            ),
            m.clone().multiply(M4.makeTranslation(0, s[1] / 2 - 0.04, 0)),
          );
          for (const x of [-1, 1]) {
            for (const g of truss(
              [
                p.p[0] + (x * (s[0] - 0.3)) / 2,
                p.p[1] - 0.12,
                p.p[2] - s[2] / 2,
              ],
              [
                p.p[0] + (x * (s[0] - 0.3)) / 2,
                p.p[1] - 0.12,
                p.p[2] + s[2] / 2,
              ],
              0.3,
              0.032,
            ))
              put("paint", tint(g, 0xc9ced2));
            put(
              "paint",
              tint(new THREE.BoxGeometry(0.07, 0.1, s[2]), 0xe0a81c).translate(
                (x * s[0]) / 2,
                s[1] / 2 + 0.02,
                0,
              ),
              m,
            );
          }
          break;
        }
        case "rail": {
          const long = s[0] > s[2] ? 0 : 2,
            L = s[long],
            n = Math.max(1, Math.round(L / 2));
          for (let i = 0; i <= n; i++) {
            const o = [0, 0, 0];
            o[long] = -L / 2 + 0.06 + (i / n) * (L - 0.12);
            put(
              "bark",
              planar(
                tint(
                  new THREE.CylinderGeometry(0.07, 0.08, s[1] + 0.25, 7),
                  0xf0dcc2,
                ),
                0.9,
              ).translate(...o),
              m,
            );
          }
          for (const y of [0.42, 0.02]) {
            const g = new THREE.CylinderGeometry(0.045, 0.045, L, 7);
            long ? g.rotateX(Math.PI / 2) : g.rotateZ(Math.PI / 2);
            put(
              "wood",
              planar(tint(g, 0xeed8b6), 0.6).translate(0, y * s[1], 0),
              m,
            );
          }
          break;
        }
        case "post":
        case "beam":
          put(
            "board",
            planar(
              tint(new RoundedBoxGeometry(...s, 1, 0.03), 0xe2d2ba, 0.35),
              0.5,
              r(),
              r(),
              p.mat === "beam",
            ),
            m,
          );
          break;
        case "pad":
          put(
            "pad",
            planar(
              tint(
                new RoundedBoxGeometry(...s, 3, Math.min(...s) * 0.34),
                p.tint || 0xd8342b,
              ),
              0.8,
            ),
            m,
          );
          break;
        case "slick": {
          const g = planar(
            tint(new RoundedBoxGeometry(...s, 1, 0.04), 0x2467a6),
            0.35,
          );
          put("slick", g, m);
          for (let i = 1; i < s[2] / 3; i++)
            put(
              "slick",
              tint(
                new THREE.BoxGeometry(s[0], 0.012, 0.09),
                0xdfe8ee,
              ).translate(0, s[1] / 2 + 0.004, -s[2] / 2 + i * 3),
              m,
            );
          for (let i = 0; i < s[2] / 5; i++)
            for (const x of [-1, 1]) {
              const w = V.set(x * (s[0] / 2 - 0.2), 0, -s[2] / 2 + 1 + i * 5)
                .applyMatrix4(m)
                .clone();
              for (const g2 of truss(
                [w.x, -3, w.z],
                [w.x, w.y - 0.2, w.z],
                0.35,
                0.035,
              ))
                put("paint", tint(g2, 0xc9ced2));
            }
          break;
        }
        case "housing": {
          put(
            "metal",
            planar(
              tint(new RoundedBoxGeometry(...s, 2, 0.08), 0xd6e2ea),
              0.4,
              r(),
              r(),
            ),
            m,
          );
          for (const x of [-1, 1])
            for (const z of [-1, 1])
              put(
                "paint",
                tint(
                  new THREE.BoxGeometry(0.14, s[1] + 0.06, 0.14),
                  0xe0a81c,
                ).translate(x * (s[0] / 2 - 0.04), 0, z * (s[2] / 2 - 0.04)),
                m,
              );
          // Low housings stand on their own piles; hoppers hang from a frame.
          if (Math.abs(p.p[0]) > 6)
            for (const x of [-1, 1])
              for (const z of [-1, 1])
                pile(
                  p.p[0] + x * (s[0] / 2 - 0.3),
                  p.p[1] - s[1] / 2,
                  p.p[2] + z * (s[2] / 2 - 0.3),
                  0.16,
                );
          break;
        }
        case "tramp": {
          const legs = p.p[1] + 3;
          put(
            "pad",
            tint(
              new THREE.TorusGeometry(p.r - 0.14, 0.17, 12, 40).rotateX(
                Math.PI / 2,
              ),
              0xd9712b,
            ).translate(0, p.h / 2 - 0.12, 0),
            m,
          );
          put(
            "rubber",
            planar(
              tint(
                new THREE.CylinderGeometry(p.r - 0.42, p.r - 0.42, 0.04, 36),
                0x4a5560,
              ),
              0.5,
            ).translate(0, p.h / 2 - 0.04, 0),
            m,
          );
          for (let i = 0; i < 26; i++)
            put(
              "iron",
              tint(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 5), 0xd5dadd)
                .rotateZ(Math.PI / 2)
                .translate(p.r - 0.36, p.h / 2 - 0.05, 0)
                .rotateY((i / 26) * 6.2832),
              m,
            );
          for (const q of [0.4, 1.4])
            put(
              "pad",
              tint(
                new THREE.RingGeometry(
                  p.r * 0.22 * q,
                  p.r * 0.22 * q + 0.07,
                  32,
                ).rotateX(-Math.PI / 2),
                0xf0ebe0,
              ).translate(0, p.h / 2 - 0.012, 0),
              m,
            );
          if (
            p.p[1] < course.topY + 9 &&
            !course.parts.some(
              (q) =>
                q.mat === "deck" &&
                Math.abs(q.p[2] - p.p[2]) < q.s?.[2] &&
                q.p[1] < p.p[1] &&
                p.p[1] - q.p[1] < 1,
            )
          )
            for (let i = 0; i < 4; i++)
              put(
                "paint",
                tint(new THREE.CylinderGeometry(0.06, 0.06, legs, 8), 0x59636b)
                  .translate(p.r - 0.25, -legs / 2, 0)
                  .rotateY((i / 4) * 6.2832 + 0.6),
                m,
              );
          break;
        }
        case "belt": {
          const g = new THREE.PlaneGeometry(s[0] - 0.36, s[2]).rotateX(
              -Math.PI / 2,
            ),
            map = beltTexture().clone();
          const dir = Math.sign(p.belt[1]);
          map.repeat.set(1, (s[2] / 1.6) * -dir);
          map.needsUpdate = true;
          const o = new THREE.Mesh(
            g,
            tier.pbr
              ? new THREE.MeshStandardMaterial({ map, roughness: 0.75 })
              : new THREE.MeshLambertMaterial({ map }),
          );
          o.position.set(p.p[0], p.p[1] + s[1] / 2 + 0.006, p.p[2]);
          o.receiveShadow = true;
          group.add(o);
          this.owned.push(g, o.material, map);
          this.belts.push({ map, v: Math.abs(p.belt[1]) / 1.6 });
          put(
            "iron",
            tint(new THREE.BoxGeometry(s[0], s[1], s[2]), 0x3a4148),
            m,
          );
          for (const x of [-1, 1])
            put(
              "paint",
              tint(new THREE.BoxGeometry(0.17, 0.05, s[2]), 0xe0a81c).translate(
                x * (s[0] / 2 - 0.09),
                s[1] / 2 + 0.012,
                0,
              ),
              m,
            );
          for (const e of [-1, 1])
            put(
              "iron",
              tint(
                new THREE.CylinderGeometry(
                  s[1] / 2 + 0.02,
                  s[1] / 2 + 0.02,
                  s[0] - 0.2,
                  20,
                ).rotateZ(Math.PI / 2),
                0x6a7279,
              ).translate(0, 0, (e * s[2]) / 2),
              m,
            );
          for (let z = -s[2] / 2 + 1; z <= s[2] / 2; z += 4)
            for (const x of [-1, 1])
              pile(p.p[0] + x * (s[0] / 2 - 0.3), p.p[1], p.p[2] + z, 0.13);
          break;
        }
        case "bales":
        case "hurdle":
        case "timber":
        case "chute":
        case "field":
          farmPart(p, s, m, { put, pile, r });
          break;
        case "stack": {
          const nx = Math.round(s[0] / 1.5),
            nz = Math.round(s[2] / 1.5),
            ny = Math.max(1, Math.round(s[1] / 1.25));
          for (let i = 0; i < nx; i++)
            for (let j = 0; j < nz; j++)
              for (let k = 0; k < ny; k++) {
                if (i && j && i < nx - 1 && j < nz - 1 && k < ny - 1) continue;
                put(
                  "board",
                  planar(
                    tint(
                      new RoundedBoxGeometry(
                        s[0] / nx - 0.02,
                        s[1] / ny - 0.02,
                        s[2] / nz - 0.02,
                        1,
                        0.04,
                      ),
                      0xe2d2ba,
                      0.6,
                    ),
                    0.5,
                    r(),
                    r(),
                  ).translate(
                    -s[0] / 2 + (i + 0.5) * (s[0] / nx),
                    -s[1] / 2 + (k + 0.5) * (s[1] / ny),
                    -s[2] / 2 + (j + 0.5) * (s[2] / nz),
                  ),
                  m,
                );
              }
          for (const x of [-1, 0, 1])
            for (const z of [-1, 1])
              pile(
                p.p[0] + x * (s[0] / 2 - 0.4),
                p.p[1] - s[1] / 2,
                p.p[2] + z * (s[2] / 2 - 0.4),
                0.2,
              );
          break;
        }
        case "cargo":
        case "flume":
        case "grate":
        case "catwalk":
        case "curb":
        case "valve":
        case "cleat":
        case "brim":
        case "handrail":
          tidePart(p, s, m, put, r, course);
          break;
        case "crate": {
          const [g, mt] = normalised(crate, s);
          const o = new THREE.Mesh(g, mt);
          o.position.set(...p.p);
          o.rotation.y = p.id;
          o.rotation.y = 0;
          group.add(o);
          break;
        }
        case "disc":
        case "hub": {
          const top = p.mat === "disc";
          for (const g of discParts(p, top)) put(g.mat, g.g, m);
          if (top)
            put(
              "paint",
              tint(
                new THREE.CylinderGeometry(1.1, 1.6, p.p[1] + 3, 20),
                0x59636b,
              ),
              M4.makeTranslation(
                p.p[0],
                (p.p[1] - 3) / 2 - 0.4,
                p.p[2],
              ).clone(),
            );
          break;
        }
        case "jetty":
        case "drum": {
          // Tug of War: old boards on steel, over open water. src/tugview.js
          // adds everything printed, padded or moving.
          const [W, H, D] = s,
            jetty = p.mat === "jetty",
            top = H / 2,
            steel = (g, c = 0xb4bbc0, k = 0) => put("paint", tint(g, c, k), m),
            tube = (a, b, r, c) => steel(rod(a, b, r), c),
            timber = (w, h, d, k, x, y, z, turn = 0) =>
              put(
                "board",
                planar(
                  tint(new THREE.BoxGeometry(w, h, d), 0xe2d2ba, k),
                  0.5,
                  r(),
                  r(),
                  w > d,
                )
                  .rotateZ(turn)
                  .translate(x, y, z),
                m,
              ),
            stake = (x, z) => pile(p.p[0] + x, p.p[1] - top + 0.1, p.p[2] + z);
          // Each board is cut from its own piece of the planks texture. Its top
          // is a little narrower than its foot, which leaves a groove.
          const n = Math.round(W / 0.215),
            pw = W / n;
          for (let i = 0; i < n; i++) {
            const g = new THREE.BoxGeometry(pw, 0.08, D),
              P = g.attributes.position,
              uv = g.attributes.uv,
              u0 = (69 + 114 * Math.floor(r() * 9)) / 1024,
              fu = r() < 0.5 ? 1 : -1,
              fv = r() < 0.5 ? 0.5 : -0.5;
            for (let k = 0; k < P.count; k++) {
              uv.setXY(
                k,
                u0 + ((P.getX(k) / pw) * fu + 0.5) * 0.098,
                (P.getZ(k) + P.getY(k)) * fv,
              );
              if (P.getY(k) > 0) P.setX(k, P.getX(k) * (1 - 0.018 / pw));
            }
            put(
              "board",
              tint(g, 0xffead2, 1.1 + (r() - 0.5) * 0.7).translate(
                (i + 0.5) * pw - W / 2,
                top - 0.04 + (r() - 0.5) * 0.004,
                0,
              ),
              m,
            );
          }
          timber(W - 0.06, H - 0.1, D - 0.06, -0.55, 0, -0.04, 0);
          for (const z of [-1, 1])
            steel(
              new THREE.BoxGeometry(W, H - 0.1, 0.05).translate(
                0,
                0.04,
                z * (D / 2 + 0.02),
              ),
              0x3a434b,
            );
          if (jetty) {
            const to = -Math.sign(p.p[0]),
              end = W / 2,
              rail = -D / 2 + 0.07;
            for (const g of truss(
              [-end + 0.15, -top - 0.24, D / 2 - 0.26],
              [end - 0.15, -top - 0.24, D / 2 - 0.26],
              0.44,
              0.032,
            ))
              steel(g);
            for (let i = 0; i <= 4; i++) {
              const x = (i / 4 - 0.5) * (W - 1.3);
              for (const z of [-1, 1]) stake(x, z * (D / 2 - 0.75));
              if (i < 4)
                for (const k of [0, 1])
                  tube(
                    [x, k ? -0.8 : 0.3 - p.p[1], D / 2 - 0.56],
                    [x + (W - 1.3) / 4, k ? 0.3 - p.p[1] : -0.8, D / 2 - 0.56],
                    0.024,
                    0x8f999f,
                  );
            }
            // Guard rail along the back and the far end.
            const c = 0xe6e8ea,
              far = -to * (end - 0.07);
            for (const [y, q] of [
              [1.05, 0.03],
              [0.58, 0.02],
            ]) {
              tube(
                [-end + 0.07, top + y, rail],
                [end - 0.07, top + y, rail],
                q,
                c,
              );
              tube([far, top + y, rail], [far, top + y, -rail], q, c);
            }
            for (let i = 0; i <= 6; i++)
              tube(
                [(i / 6 - 0.5) * (W - 0.14), top, rail],
                [(i / 6 - 0.5) * (W - 0.14), top + 1.05, rail],
                0.028,
                c,
              );
            for (const z of [0, -rail])
              tube([far, top, z], [far, top + 1.05, z], 0.028, c);
            // The way out of the water.
            for (const z of [1.9, 2.4])
              tube(
                [to * (end + 0.24), -2.9, z],
                [to * (end + 0.24), top - 0.05, z],
                0.024,
                c,
              );
            for (let y = -2.7; y < 0.1; y += 0.32)
              tube(
                [to * (end + 0.24), y, 1.9],
                [to * (end + 0.24), y, 2.4],
                0.016,
                c,
              );
          } else {
            for (const x of [-1, 1])
              for (const z of [-1, 1])
                stake(x * (W / 2 - 0.5), z * (D / 2 - 0.45));
            // One great barrel on a timber cradle, its face to the camera.
            const { R, z } = p.drum,
              y = top + p.drum.y,
              pts = [];
            for (let i = 0; i <= 8; i++) {
              const t = i / 4 - 1;
              pts.push(
                new THREE.Vector2(R * (1.16 - 0.16 * t * t), t * R * 0.68),
              );
            }
            const barrel = new THREE.LatheGeometry(pts, 36),
              uv = barrel.attributes.uv;
            for (let k = 0; k < uv.count; k++)
              uv.setXY(k, uv.getX(k) * 4, uv.getY(k) * 0.8);
            put(
              "board",
              tint(barrel, 0xd8633c, 1.5)
                .rotateX(Math.PI / 2)
                .translate(0, y, z),
              m,
            );
            for (const e of [-1, 1])
              steel(
                new THREE.CylinderGeometry(
                  R * 1.015,
                  R * 1.03,
                  0.1,
                  36,
                  1,
                  true,
                )
                  .rotateX((e * Math.PI) / 2)
                  .translate(0, y, z + e * (R * 0.68 - 0.04)),
                0x33302c,
              );
            for (const e of [-1, 1]) {
              for (const x of [-1, 1])
                timber(
                  0.17,
                  R * 1.25,
                  0.17,
                  0.5,
                  x * R * 0.98,
                  top + R * 0.52,
                  z + e * R * 0.42,
                  x * 0.62,
                );
              timber(
                R * 2.9,
                0.15,
                0.2,
                0.35,
                0,
                top + 0.075,
                z + e * R * 0.42,
              );
            }
            // The portal behind it carries the show's banner and the lamps.
            const pz = -D / 2 - 0.35,
              up = 9.4,
              wide = 4.3;
            for (const x of [-wide, wide])
              for (const g of truss([x, -3, pz], [x, up, pz], 0.42, 0.036))
                steel(g);
            for (const g of truss(
              [-wide - 0.2, up + 0.2, pz],
              [wide + 0.2, up + 0.2, pz],
              0.42,
              0.036,
            ))
              steel(g);
            for (const x of [-3.5, -2.4, 2.4, 3.5]) {
              const aim = (g) =>
                g.rotateX(-0.95).translate(x, up - 0.2, pz + 0.36);
              steel(
                aim(new THREE.CylinderGeometry(0.13, 0.17, 0.36, 12)),
                0x1b1e21,
              );
              steel(
                aim(
                  new THREE.CircleGeometry(0.15, 12)
                    .rotateX(Math.PI / 2)
                    .translate(0, -0.182, 0),
                ),
                0xfffaf0,
                2,
              );
            }
          }
          break;
        }
      }
    }
    for (const q of course.props) {
      this.prop(q, put, group, cannon, r, course);
      placeProp(q, { put });
      if (course.egg) farmProp(q, { put, pile, r });
    }
    if (course.egg) strew(course, { put, matrixOf, r });
    this.tank = course.tide && new Tank(course, tier, put, mats);
    if (this.tank) {
      group.add(this.tank.group);
      this.owned.push(...this.tank.owned);
    }
    // What is too fine or too much to be worth a shadow.
    const bare = !course.tide
      ? ["litter"]
      : ["print", "flow", "fall", tier.pbr ? "" : "paint"];
    for (const [name, gs] of Object.entries(bins)) {
      const o = new THREE.Mesh(flat(gs), mats[name]);
      this.owned.push(o.geometry);
      o.receiveShadow = !o.material.transparent;
      o.castShadow = !bare.includes(name);
      group.add(o);
    }
    [rockA, rockB].forEach((src, i) => {
      if (!rocks[i].length) return;
      const [g, m0] = normalised(src, [1, 1, 1]),
        mt = m0.clone();
      mt.metalness = 0;
      mt.metalnessMap = mt.roughnessMap = null;
      mt.roughness = 0.92;
      // rock_07 stores a scan mask in its vertex colours; it is not a tint.
      g.deleteAttribute("color");
      mt.vertexColors = false;
      const o = new THREE.InstancedMesh(g, mt, rocks[i].length);
      rocks[i].forEach((q, j) => o.setMatrixAt(j, q));
      this.owned.push(g);
      o.castShadow = o.receiveShadow = true;
      group.add(o);
    });
    // Everything that moves is drawn as GPU instances.
    this.movers = [];
    for (const { list, make } of movers.values()) {
      const pieces = make(),
        meshes = pieces.map(({ g, mat }) => {
          const o = new THREE.InstancedMesh(
            g,
            typeof mat === "string" ? mats[mat] : mat,
            list.length,
          );
          this.owned.push(g);
          o.receiveShadow = !o.material.transparent;
          o.castShadow = o.receiveShadow && mat !== "flow";
          o.frustumCulled = false;
          o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          group.add(o);
          return o;
        });
      this.movers.push({ list, meshes });
    }
    if (!tier.shadow)
      group.traverse((o) => (o.castShadow = o.receiveShadow = false));
    this.doors = new Map();
    this.scene.add(group);
  }
  moverGeometry(p, s, r, lib) {
    const one = (mat, gs) => [{ mat, g: flat(gs) }];
    if (p.door) {
      const g = [
        planar(
          tint(new RoundedBoxGeometry(s[0], s[1], s[2], 1, 0.03), p.tint, 1.4),
          0.42,
          r(),
          r(),
        ),
      ];
      const trim = [];
      for (const y of [-0.9, 0, 0.9])
        for (const z of [-1, 1])
          trim.push(
            planar(
              tint(
                new RoundedBoxGeometry(s[0] - 0.12, 0.16, 0.05, 1, 0.015),
                0xd9cdb8,
              ),
              0.6,
            ).translate(0, y, z * (s[2] / 2 + 0.02)),
          );
      return [
        { mat: "board", g: flat([...g, ...trim]) },
        {
          mat: "iron",
          g: flat(
            [1, -1].map((z) =>
              tint(
                new THREE.TorusGeometry(0.1, 0.022, 8, 16),
                0x9a9a98,
              ).translate(s[0] / 2 - 0.3, -0.15, z * (s[2] / 2 + 0.06)),
            ),
          ),
        },
      ];
    }
    switch (p.mat) {
      case "log": {
        const g = new THREE.CylinderGeometry(
            p.r,
            p.r * 0.97,
            p.h,
            26,
            10,
            true,
          ),
          a = g.attributes.position;
        for (let i = 0; i < a.count; i++) {
          const t = Math.atan2(a.getZ(i), a.getX(i)),
            k =
              1 +
              0.018 * Math.sin(t * 5 + a.getY(i) * 1.3) +
              0.012 * Math.sin(t * 9 - a.getY(i) * 2.1);
          a.setX(i, a.getX(i) * k);
          a.setZ(i, a.getZ(i) * k);
        }
        g.computeVertexNormals();
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++)
          uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * p.h * 0.55);
        const ends = [];
        for (const e of [-1, 1]) {
          ends.push(
            planar(
              tint(new THREE.CircleGeometry(p.r * 0.985, 26), 0xd9b98c).rotateX(
                (-e * Math.PI) / 2,
              ),
              0.6,
            ).translate(0, (e * p.h) / 2, 0),
          );
          for (let k = 1; k < 7; k++)
            ends.push(
              planar(
                tint(
                  new THREE.TorusGeometry(p.r * k * 0.138, 0.008, 4, 26),
                  0x7d5a36,
                ).rotateX(Math.PI / 2),
              ).translate(0, (e * p.h) / 2, 0),
            );
        }
        // Painted grip bands make the spin readable at a glance.
        const bands = [];
        for (let k = 0; k < 6; k++)
          bands.push(
            tint(
              new THREE.CylinderGeometry(
                p.r * 1.022,
                p.r * 1.022,
                p.h * 0.94,
                3,
                1,
                true,
                (k / 6) * Math.PI * 2,
                0.11,
              ),
              0xe9e2d2,
            ),
          );
        return [
          { mat: "bark", g: flat([tint(g, 0xffffff)]) },
          { mat: "wood", g: flat(ends) },
          { mat: "pad", g: flat(bands) },
        ];
      }
      case "ram": {
        // The glove leads; the rod trails back into its housing.
        const side = Math.sign(p.motion.a[0]);
        return [
          {
            mat: "pad",
            g: flat([
              tint(
                new RoundedBoxGeometry(0.55, s[1], s[2], 4, 0.2),
                0xc22f28,
              ).translate(side * (s[0] / 2 - 0.275), 0, 0),
              ...[-0.36, 0, 0.36].map((y) =>
                tint(
                  new RoundedBoxGeometry(0.05, 0.16, s[2] * 0.72, 2, 0.02),
                  0xf0ebe0,
                ).translate(side * (s[0] / 2 + 0.005), y, 0),
              ),
            ]),
          },
          {
            mat: "iron",
            g: flat([
              tint(
                new THREE.CylinderGeometry(0.2, 0.2, s[0] + 3, 16).rotateZ(
                  Math.PI / 2,
                ),
                0xb9c0c5,
              ).translate(-side * 1.8, 0, 0),
              tint(
                new THREE.CylinderGeometry(0.42, 0.42, 0.22, 20).rotateZ(
                  Math.PI / 2,
                ),
                0x59636b,
              ).translate(side * (s[0] / 2 - 0.62), 0, 0),
            ]),
          },
        ];
      }
      case "boulder":
        return one("rock", [rockShape(p.r, p.id, lib.fine ? 11 : 7)]);
      case "wreck": {
        const L = p.motion.len,
          chain = [];
        for (let y = p.r + 0.2; y < L; y += 0.27)
          chain.push(
            tint(new THREE.TorusGeometry(0.085, 0.028, 6, 10), 0x8b8d8e)
              .scale(0.75, 1.35, 1)
              .rotateY(chain.length % 2 ? Math.PI / 2 : 0)
              .translate(0, y, 0),
          );
        const body = tint(new THREE.SphereGeometry(p.r, 36, 24), 0x3b3f43);
        return [
          {
            mat: "iron",
            g: flat([
              body,
              tint(
                new THREE.CylinderGeometry(0.24, 0.42, 0.4, 16),
                0x55595c,
              ).translate(0, p.r, 0),
              ...chain,
            ]),
          },
          {
            mat: "paint",
            g: flat([
              tint(
                new THREE.CylinderGeometry(
                  p.r * 1.004,
                  p.r * 1.004,
                  0.3,
                  36,
                  1,
                  true,
                ),
                0xe2a512,
              ),
            ]),
          },
        ];
      }
      case "shot":
        return one("iron", [
          tint(new THREE.SphereGeometry(p.r, 20, 14), 0x2b2d2f),
        ]);
      case "tyre": {
        const [g, m] = normalised(lib.tyre, [p.r * 0.9, p.r * 2, p.r * 2]);
        return [{ mat: m, g }];
      }
      case "barrel":
      case "rust": {
        const safe = p.mat === "barrel",
          [g, m] = normalised(lib.barrel, [p.r * 1.7, p.h * 1.5, p.r * 1.7]),
          mt = m.clone();
        mt.color.set(safe ? 0xffffff : 0xb4562c);
        const c = safe ? 0x2f9a93 : 0xa8512a;
        return [
          { mat: mt, g: g.translate(0, -p.h * 0.32, 0) },
          {
            mat: safe ? "pad" : "rust",
            g: flat([
              planar(tint(puck(p.r, 0.2, 0.07), c), 0.4).translate(
                0,
                p.h / 2 - 0.1,
                0,
              ),
            ]),
          },
        ];
      }
      case "sack":
      case "roundbale":
      case "sail":
      case "punt":
        return farmMover(p, s, r);
      case "hex":
        return one("pad", [
          planar(tint(puck(p.r * 0.985, p.h, 0.12, 6), PAD[p.layer]), 0.8),
        ]);
      case "arm": {
        const g = [],
          n = Math.round(p.h / 0.7);
        for (let i = 0; i < n; i++)
          g.push(
            tint(
              new THREE.CylinderGeometry(
                p.r * 1.25,
                p.r * 1.25,
                p.h / n - 0.02,
                16,
              ),
              i % 2 ? 0xf0ebe0 : 0xc22f28,
            ).translate(0, -p.h / 2 + (i + 0.5) * (p.h / n), 0),
          );
        g.push(
          tint(
            new THREE.SphereGeometry(p.r * 1.25, 16, 10),
            0xc22f28,
          ).translate(0, -p.h / 2, 0),
        );
        return one("pad", g);
      }
      case "disc":
        return ["rubber", "pad", "paint"].map((mat) => ({
          mat,
          g: flat(
            discParts(p, true)
              .filter((q) => q.mat === mat)
              .map((q) => q.g),
          ),
        }));
      case "steel": {
        const g = [
            planar(
              tint(
                new RoundedBoxGeometry(s[0], s[1] * 0.4, s[2], 1, 0.03),
                0xf2f6f8,
              ),
              0.5,
            ).translate(0, s[1] * 0.3, 0),
          ],
          f = [];
        for (const x of [-1, 1])
          f.push(
            tint(new THREE.BoxGeometry(0.1, s[1], s[2]), 0xe0a81c).translate(
              (x * (s[0] - 0.1)) / 2,
              0,
              0,
            ),
            tint(
              new THREE.CapsuleGeometry(0.42, s[2] - 0.8, 6, 14).rotateX(
                Math.PI / 2,
              ),
              0x3a6f9c,
            ).translate((x * (s[0] - 1)) / 2, -s[1] / 2 - 0.35, 0),
          );
        return [
          { mat: "steel", g: flat(g) },
          { mat: "paint", g: flat(f) },
        ];
      }
      case "bucket":
      case "lip":
      case "drum":
      case "geyser":
      case "dock":
      case "jet":
      case "surge":
        return tideMover(p, s, r);
      case "pad":
        return one("pad", [
          planar(
            tint(
              new RoundedBoxGeometry(...s, 3, Math.min(...s) * 0.34),
              p.tint || 0xd8342b,
            ),
            0.8,
          ),
        ]);
      default:
        return one("wood", planks(s[0] - 0.06, s[1], s[2] - 0.03, r));
    }
  }
  prop(q, put, group, cannon, r, course) {
    const [x, y, z] = q.p;
    if (q.model === "flag") {
      put(
        "paint",
        tint(new THREE.CylinderGeometry(0.03, 0.04, 4, 8), 0xe6e8ea).translate(
          x,
          y + 2,
          z,
        ),
      );
      const g = new THREE.PlaneGeometry(1.25, 0.72, 10, 4);
      put(
        "cloth",
        tint(g, r() < 0.5 ? 0xd8472b : 0x1d8c88).translate(
          x + 0.65,
          y + 3.6,
          z,
        ),
      );
    } else if (q.model === "gantry" || q.model === "finish") {
      const w = q.s / 2 + 0.5,
        h = 6.6;
      for (const s of [-1, 1])
        for (const g of truss(
          [x + s * w, y - 1, z],
          [x + s * w, y + h, z],
          0.5,
          0.045,
        ))
          put("paint", tint(g, 0xd5dadd));
      for (const g of truss([x - w, y + h, z], [x + w, y + h, z], 0.5, 0.045))
        put("paint", tint(g, 0xd5dadd));
      const t = sign(
        q.model === "finish" ? "FINISH" : "HEADLONG",
        q.model === "finish" ? "#c8352a" : "#14787a",
      );
      for (const f of [0, Math.PI]) {
        const b = new THREE.Mesh(
          new THREE.PlaneGeometry(q.s, q.s / 8),
          new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }),
        );
        this.owned.push(b.geometry, b.material, t);
        b.position.set(x, y + h - 1.15, z + (f ? -0.05 : 0.05));
        b.rotation.y = f;
        b.castShadow = true;
        group.add(b);
      }
      if (q.model === "finish")
        for (let i = 0; i < 28; i++)
          for (let j = 0; j < 2; j++)
            put(
              "pad",
              tint(
                new THREE.BoxGeometry(0.5, 0.012, 0.5),
                (i + j) % 2 ? 0xf2f2f0 : 0x17191b,
              ).translate(x - 6.75 + i * 0.5, y + 0.006, z + j * 0.5),
            );
    } else if (q.model === "sign") {
      // A painted board across the deck, over the edge it warns about.
      const h = 3.2,
        tall = 1.1;
      for (const s of [-1, 1])
        put(
          "board",
          planar(
            tint(new THREE.BoxGeometry(0.16, h + tall + 0.7, 0.16), 0xe2d2ba),
            0.5,
          ).translate(x + (s * q.s) / 2, y + (h + tall) / 2 - 0.2, z),
        );
      const t = sign(
          q.text,
          "#c8352a",
          "#fff",
          1024,
          Math.round((1024 * tall) / q.s),
        ),
        g = new THREE.PlaneGeometry(q.s, tall),
        m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
      this.owned.push(g, m, t);
      for (const f of [0, Math.PI]) {
        const b = new THREE.Mesh(g, m);
        b.position.set(x, y + h + tall / 2, z + (f ? -0.09 : 0.09));
        b.rotation.y = f;
        group.add(b);
      }
    } else if (q.model === "crane") {
      const h = y + q.s;
      for (const s of [-1, 1]) {
        for (const g of truss([s * 5.6, -3, z], [s * 4.6, h, z], 0.55, 0.05))
          put("paint", tint(g, 0xd79a1b));
      }
      for (const g of truss([-4.9, h + 0.2, z], [4.9, h + 0.2, z], 0.55, 0.05))
        put("paint", tint(g, 0xd79a1b));
      put(
        "iron",
        tint(
          new THREE.CylinderGeometry(0.3, 0.3, 0.7, 18).rotateX(Math.PI / 2),
          0x4a4d50,
        ).translate(0, h - 0.05, z),
      );
    } else if (q.model === "cannon") {
      if (!this.cannonGeo || this.cannonGeo.dead) {
        const [g, m] = normalised(cannon, [1, 1, 1]);
        const b = new THREE.Box3()
            .setFromObject(cannon.scene)
            .getSize(new THREE.Vector3()),
          k = 3.1 / Math.max(b.x, b.z);
        g.scale(b.x * k, b.y * k, b.z * k);
        if (b.x > b.z) g.rotateY(-Math.PI / 2);
        this.cannonGeo = g;
        this.cannonMat = m;
      }
      const o = new THREE.Mesh(this.cannonGeo, this.cannonMat);
      o.position.set(x, y - 0.1, z);
      o.rotation.y = q.ry;
      o.castShadow = true;
      group.add(o);
      for (const g of planks(3.4, 0.4, 3.4, r))
        put("wood", g.translate(x, y - 0.95, z));
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          put(
            "bark",
            planar(
              tint(new THREE.CylinderGeometry(0.15, 0.17, y + 3, 8), 0xd8c6b2),
              0.7,
            ).translate(x + a * 1.45, (y - 1 - 4) / 2, z + b * 1.45),
          );
    }
  }
  update(world, tick, dt) {
    const f = Math.floor(tick),
      k = tick - f;
    for (const b of this.belts || []) b.map.offset.y = -((tick / 60) * b.v) % 1;
    this.tank?.update(tick);
    for (const { list, meshes } of this.movers) {
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p.door) this.doorMatrix(p, i, world, tick);
        else if (p.motion.hold) {
          // Gates and bridges glide, though the physics moves them at once.
          const to = world.poseAt(p, f).y;
          p.shown =
            p.shown === undefined
              ? to
              : p.shown + (to - p.shown) * (1 - Math.exp(-dt * 11));
          M4.makeTranslation(p.p[0], p.shown, p.p[2]);
          for (const o of meshes) o.setMatrixAt(i, M4);
        } else {
          const a = world.poseAt(p, f),
            b = world.poseAt(p, f + 1),
            m = a.m;
          if (!a.on && !(p.motion.k === "tile" && a.y > -6))
            M4.makeScale(0, 0, 0).setPosition(0, -60, 0);
          else {
            const jump = !b.on || Math.abs(b.z - a.z) + Math.abs(b.x - a.x) > 2,
              t = jump ? 0 : k,
              n = b.m;
            const q = (j) => m[j] + (n[j] - m[j]) * t;
            M4.set(
              q(0),
              q(1),
              q(2),
              a.x + (b.x - a.x) * t,
              q(3),
              q(4),
              q(5),
              a.y + (b.y - a.y) * t,
              q(6),
              q(7),
              q(8),
              a.z + (b.z - a.z) * t,
              0,
              0,
              0,
              1,
            );
            const touched =
              p.motion.k === "tile" ? world.touchedAt(p.id, f) : undefined;
            if (
              touched !== undefined ||
              (p.motion.at !== undefined && f / 60 > p.motion.at - 2)
            ) {
              const age =
                f / 60 -
                (touched !== undefined ? touched / 60 : p.motion.at - 2);
              if (age < p.motion.delay + 0.1 || touched === undefined)
                ((M4.elements[12] += Math.sin(f * 1.9) * 0.025),
                  (M4.elements[14] += Math.cos(f * 2.3) * 0.025));
            }
            if (p.mat === "jet") squirt(p, M4);
          }
        }
        for (const o of meshes) o.setMatrixAt(i, M4);
      }
      for (const o of meshes) o.instanceMatrix.needsUpdate = true;
    }
  }
  doorMatrix(p, i, world, tick) {
    const t = world.touched.get(p.id);
    matrixOf(p.p, p.rot, M4);
    if (t === undefined || !p.pass) return;
    // Burst: the panel folds away from the runner and settles flat.
    const a = Math.min(1, (tick - t) / 14),
      k = 1 - (1 - a) ** 3,
      h = p.s[1];
    E.set(-k * 1.53, 0, 0, "YXZ");
    M4.makeRotationFromEuler(E);
    const y = p.p[1] - h + Math.cos(k * 1.53) * h + 0.09 * k,
      z = p.p[2] - Math.sin(k * 1.53) * h - 0.1 * k;
    M4.setPosition(p.p[0], y, z);
  }
  dispose() {
    if (!this.group) return;
    this.scene.remove(this.group);
    for (const g of this.owned) g.dispose();
    this.group.traverse((o) => o.isInstancedMesh && o.dispose());
    this.group = null;
    this.movers = [];
  }
}
function puck(r, h, bevel, seg = 28) {
  const b = Math.min(bevel, h / 2),
    pts = [
      [0, -h / 2],
      [r - b, -h / 2],
    ];
  for (let i = 1; i <= 4; i++)
    pts.push([
      r - b + Math.sin((i / 4) * 1.5708) * b,
      -h / 2 + b - Math.cos((i / 4) * 1.5708) * b,
    ]);
  for (let i = 0; i <= 4; i++)
    pts.push([
      r - b + Math.cos((i / 4) * 1.5708) * b,
      h / 2 - b + Math.sin((i / 4) * 1.5708) * b,
    ]);
  pts.push([0, h / 2]);
  return new THREE.LatheGeometry(
    pts.map((p) => new THREE.Vector2(...p)),
    seg,
  );
}
function discParts(p, disc) {
  if (!disc)
    return [
      { mat: "pad", g: planar(tint(puck(p.r, p.h, 0.15), 0xe0a81c), 0.8) },
      {
        mat: "pad",
        g: tint(
          new THREE.SphereGeometry(p.r * 0.6, 18, 10),
          0xc22f28,
        ).translate(0, p.h / 2, 0),
      },
    ];
  const out = [
    {
      mat: "rubber",
      g: planar(
        tint(
          new THREE.CylinderGeometry(p.r - 0.12, p.r - 0.12, p.h - 0.02, 56),
          0xb9c2c6,
        ),
        0.3,
      ),
    },
    {
      mat: "pad",
      g: planar(
        tint(
          new THREE.TorusGeometry(p.r - 0.12, p.h * 0.5, 14, 64).rotateX(
            Math.PI / 2,
          ),
          0xd9712b,
        ),
        0.8,
      ).scale(1, 0.98, 1),
    },
  ];
  const seg = Math.round(p.r * 4);
  for (let i = 0; i < seg; i++)
    out.push({
      mat: "pad",
      g: tint(
        new THREE.RingGeometry(
          p.r * 0.68,
          p.r * 0.74,
          4,
          1,
          (i / seg) * 6.2832,
          (0.55 / seg) * 6.2832,
        ).rotateX(-Math.PI / 2),
        0xf0ebe0,
      ).translate(0, p.h / 2 + 0.004, 0),
    });
  out.push({
    mat: "pad",
    g: tint(
      new THREE.RingGeometry(p.r * 0.3, p.r * 0.33, 40).rotateX(-Math.PI / 2),
      0xe0a81c,
    ).translate(0, p.h / 2 + 0.004, 0),
  });
  out.push({
    mat: "paint",
    g: tint(
      new THREE.CylinderGeometry(p.r * 0.75, p.r * 0.4, 0.5, 32, 1, true),
      0x59636b,
    ).translate(0, -p.h / 2 - 0.25, 0),
  });
  return out;
}
