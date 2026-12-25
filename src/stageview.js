// What only the stages of Last Light are made of: lily pads, hedges and mowers,
// books, rope planks, the water slide with its tubs, and the lighthouse.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { rng } from "../shared/courses.js";
import { uTime } from "./world.js";
export const STAGE_MATS = new Set(
  "lily lawn hedge mower book plank slide slidewall buoy".split(" "),
);
const m = new THREE.Matrix4(),
  q = new THREE.Quaternion(),
  at = new THREE.Vector3(),
  size = new THREE.Vector3(1, 1, 1),
  up = new THREE.Vector3(0, 1, 0);
function paint(g, hex, vary) {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes))
    if (k !== "position" && k !== "normal") g.deleteAttribute(k);
  const c = new THREE.Color(hex),
    n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = vary ? vary(i, g.attributes.position) : 1;
    a[i * 3] = c.r * k;
    a[i * 3 + 1] = c.g * k;
    a[i * 3 + 2] = c.b * k;
  }
  return g.setAttribute("color", new THREE.BufferAttribute(a, 3));
}
const box = (w, h, d, x, y, z, hex) =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
const tube = (r0, r1, h, x, y, z, hex, n = 14) =>
  paint(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z), hex);
function lily(r, flower) {
  // A round leaf with a notch and a rim that turns up.
  const leaf = new THREE.CylinderGeometry(
      r,
      r * 0.93,
      0.13,
      30,
      1,
      false,
      0.22,
      5.85,
    ),
    parts = [
      paint(leaf.translate(0, 0.05, 0), flower ? 0x4f9a45 : 0x5d7d3a, (i, p) =>
        Math.hypot(p.getX(i), p.getZ(i)) > r * 0.8 ? 0.8 : 1.12,
      ),
    ];
  for (let i = 0; i < 9; i++) {
    const a = 0.5 + (i / 9) * 5.6;
    parts.push(
      paint(
        new THREE.BoxGeometry(0.025, 0.02, r * 0.85)
          .translate(0, 0.12, r * 0.46)
          .rotateY(a),
        0x9cc86f,
      ),
    );
  }
  if (flower)
    for (let ring = 0; ring < 2; ring++)
      for (let i = 0; i < 8; i++)
        parts.push(
          paint(
            new THREE.SphereGeometry(0.13, 8, 6)
              .scale(0.55, 0.35, 1.4)
              .rotateX(-0.5 - ring * 0.5)
              .translate(0, 0.2 + ring * 0.07, 0.17 - ring * 0.06)
              .rotateY((i / 8) * Math.PI * 2 + ring * 0.4)
              .translate(r * 0.52, 0, -r * 0.35),
            ring ? 0xffd9e8 : 0xf27ba5,
          ),
        );
  return mergeGeometries(parts);
}
function mower() {
  const parts = [
    box(1.05, 0.34, 1.1, 0, -0.05, 0, 0xd8432b),
    box(0.62, 0.3, 0.6, 0, 0.25, -0.1, 0x2b3035),
    box(1.2, 0.1, 1.28, 0, -0.26, 0, 0xf2b632),
    tube(0.05, 0.05, 0.36, 0.2, 0.52, 0.1, 0x9aa3a8),
  ];
  for (const x of [-0.5, 0.5])
    for (const z of [-0.42, 0.42])
      parts.push(
        paint(
          new THREE.CylinderGeometry(0.2, 0.2, 0.14, 16)
            .rotateZ(Math.PI / 2)
            .translate(x, -0.22, z),
          0x1b1e20,
        ),
      );
  // Eyes: two round lamps on each side it drives to.
  for (const s of [-1, 1])
    for (const z of [-0.26, 0.26])
      parts.push(
        paint(
          new THREE.SphereGeometry(0.11, 12, 10).translate(s * 0.53, 0.06, z),
          0xfff3c4,
          () => 1.6,
        ),
      );
  return mergeGeometries(parts);
}
function book([w, h, d], hex) {
  const parts = [
    box(w - 0.12, h, d - 0.2, 0, 0, 0, 0xf0e6cd),
    box(w, h + 0.04, 0.1, 0, 0, d / 2 - 0.05, hex),
    box(w, h + 0.04, 0.1, 0, 0, -d / 2 + 0.05, hex),
    box(0.1, h + 0.04, d, -w / 2 + 0.05, 0, 0, hex),
  ];
  for (const y of [h / 2 - 0.35, h / 2 - 0.5, -0.2])
    parts.push(box(w * 0.86, 0.06, 0.02, 0, y, d / 2 + 0.005, 0xe9c66a));
  // Leaves, seen from above.
  for (let i = -3; i <= 3; i++)
    parts.push(
      box(w - 0.2, 0.012, 0.02, 0.03, h / 2 + 0.003, i * (d / 9), 0xcdbf9d),
    );
  return mergeGeometries(parts);
}
function plank([w, , d]) {
  const parts = [];
  for (let i = 0; i < 5; i++)
    parts.push(
      box(
        w,
        0.15,
        d / 5 - 0.05,
        0,
        0.06,
        (i - 2) * (d / 5),
        i % 2 ? 0xb98a55 : 0xa97a48,
      ),
    );
  for (const s of [-1, 1]) {
    parts.push(
      tube(0.045, 0.045, 1.05, s * (w / 2 - 0.05), 0.55, 0, 0x6b4a2e, 8),
    );
    for (const y of [0.55, 1.05])
      parts.push(
        paint(
          new THREE.CylinderGeometry(0.03, 0.03, d + 0.12, 7)
            .rotateX(Math.PI / 2)
            .translate(s * (w / 2 - 0.05), y, 0),
          0xe6d3a8,
        ),
      );
  }
  return mergeGeometries(parts);
}
function tub() {
  const profile = [
      [0.02, 0.02],
      [0.5, 0.02],
      [0.66, 0.2],
      [0.74, 0.62],
      [0.82, 0.66],
      [0.8, 0.72],
      [0.68, 0.68],
      [0.6, 0.24],
      [0.45, 0.1],
      [0.02, 0.1],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    parts = [
      paint(
        new THREE.LatheGeometry(profile, 28).scale(0.86, 1, 1.25),
        0xf4f1ea,
      ),
      paint(
        new THREE.TorusGeometry(0.1, 0.03, 8, 14, Math.PI).translate(
          0,
          0.78,
          0.86,
        ),
        0xd9a441,
      ),
      tube(0.04, 0.05, 0.2, 0, 0.74, 0.92, 0xd9a441, 8),
    ];
  for (const [x, z] of [
    [-0.4, -0.5],
    [0.4, -0.5],
    [-0.4, 0.5],
    [0.4, 0.5],
  ])
    parts.push(
      paint(
        new THREE.SphereGeometry(0.1, 8, 6).translate(x, 0.03, z),
        0xd9a441,
      ),
    );
  return mergeGeometries(parts);
}
function hedges(list, r) {
  const parts = [];
  for (const p of list) {
    const [w, h, d] = p.s.map((v) => v * 2),
      g = new THREE.BoxGeometry(
        w,
        h,
        d,
        Math.max(1, Math.round(w / 0.4)),
        6,
        Math.max(1, Math.round(d / 0.4)),
      ).toNonIndexed(),
      P = g.attributes.position;
    // Leaves: the same spot moves the same way in every triangle that has it.
    for (let i = 0; i < P.count; i++) {
      const [x, y, z] = [P.getX(i), P.getY(i), P.getZ(i)],
        n = (k) => {
          const v =
            Math.sin(x * 12.9 * k + y * 78.2 + z * 37.7 * k + p.id) * 43758.5;
          return v - Math.floor(v) - 0.5;
        };
      P.setXYZ(i, x + n(1) * 0.13, y + n(1.3) * 0.13, z + n(1.7) * 0.13);
    }
    g.computeVertexNormals();
    parts.push(
      paint(
        g.translate(...p.p),
        0x3f7a35,
        (i, q) =>
          0.62 +
          ((q.getY(i) - p.p[1]) / h + 0.5) * 0.5 +
          ((Math.floor(i / 3) * 7919) % 13) * 0.025,
      ),
    );
    if (r() < 0.3)
      for (let k = 0; k < 4; k++)
        parts.push(
          paint(
            new THREE.SphereGeometry(0.1, 7, 5).translate(
              p.p[0] + (r() - 0.5) * w,
              p.p[1] + (r() - 0.2) * h * 0.6,
              p.p[2] + (r() < 0.5 ? -1 : 1) * (d / 2 + 0.03),
            ),
            r() < 0.5 ? 0xffd6e4 : 0xffffff,
          ),
        );
  }
  return mergeGeometries(parts);
}
function lighthouse() {
  const parts = [
    tube(7, 8.5, 5, 0, -2.4, 0, 0x6f6a62, 11),
    box(1.6, 2.6, 0.3, 0, 1.4, 3.35, 0x2f4f58),
    tube(2.9, 2.9, 0.4, 0, 21, 0, 0x2b3a42, 28),
    tube(0.2, 2.2, 1.7, 0, 24.9, 0, 0xc4392c, 24),
    paint(
      new THREE.SphereGeometry(0.3, 12, 10).translate(0, 25.9, 0),
      0xe9c66a,
    ),
  ];
  for (let i = 0; i < 7; i++) {
    const a = 3.5 - i * 0.2;
    parts.push(
      tube(
        a - 0.2,
        a,
        3.02,
        0,
        1.4 + i * 3,
        0,
        i % 2 ? 0xf3ede0 : 0x1f8580,
        32,
      ),
    );
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    parts.push(
      tube(
        0.05,
        0.05,
        2.9,
        Math.sin(a) * 1.9,
        22.6,
        Math.cos(a) * 1.9,
        0x2b3a42,
        6,
      ),
    );
    parts.push(
      tube(
        0.04,
        0.04,
        1,
        Math.sin(a) * 2.75,
        21.7,
        Math.cos(a) * 2.75,
        0xe6e8ea,
        6,
      ),
    );
  }
  return mergeGeometries(parts);
}
export class StageView {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.solid = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.wet = new THREE.MeshStandardMaterial({
      color: 0x4bb4c9,
      roughness: 0.16,
      metalness: 0.05,
    });
    // Streams that run down the slide.
    this.wet.onBeforeCompile = (s) => {
      s.uniforms.uTime = uTime;
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vAt;")
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvAt=(modelMatrix*vec4(position,1.)).xyz;",
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vAt;uniform float uTime;",
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          float lane=vAt.x*2.3+sin(vAt.z*.5)*.4;
          float run=sin(vAt.z*1.6+uTime*9.+sin(lane*3.1)*4.)*.5+.5;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.97,1.),smoothstep(.72,1.,run)*(.35+.3*sin(lane*5.)));`,
        );
    };
    this.tubs = new THREE.InstancedMesh(tub(), this.solid, 13);
    this.tubs.count = 0;
    this.tubs.castShadow = true;
    this.tubs.frustumCulled = false;
    scene.add(this.tubs);
    this.movers = [];
  }
  clear() {
    this.group.traverse((o) => o.geometry?.dispose());
    this.group.traverse((o) => o.isInstancedMesh && o.dispose());
    this.group.clear();
    this.movers = [];
    this.tubs.count = 0;
    this.lamp = null;
  }
  build(course) {
    this.clear();
    const parts = course.parts.filter((p) => STAGE_MATS.has(p.mat)),
      house = course.props.find((p) => p.model === "lighthouse");
    if (!parts.length && !house) return;
    this.solid.color.setScalar(course.night ? 0.3 : 1);
    this.wet.color.set(0x4bb4c9).multiplyScalar(course.night ? 0.3 : 1);
    const r = rng(course.seed),
      still = [],
      sets = new Map(),
      mesh = (g, mat = this.solid) => {
        const x = new THREE.Mesh(g, mat);
        x.castShadow = x.receiveShadow = true;
        this.group.add(x);
        return x;
      },
      move = (key, p, make) => {
        if (!sets.has(key)) sets.set(key, { list: [], make });
        sets.get(key).list.push(p);
      };
    for (const p of parts) {
      const s = p.s?.map((v) => v * 2),
        place = m
          .makeRotationFromEuler(new THREE.Euler(...p.rot, "YXZ"))
          .setPosition(...p.p)
          .clone();
      if (p.mat === "lily")
        move("lily" + p.flower, p, () => lily(p.r, p.flower));
      if (p.mat === "mower") move("mower", p, mower);
      if (p.mat === "plank") move("plank", p, () => plank(s));
      if (p.mat === "book") {
        // One size for all; the difference is under water.
        move("book" + p.tint, p, () => book([s[0], 3.2, s[2]], p.tint));
      }
      if (p.mat === "lawn") {
        for (let i = 0; i < Math.ceil(s[2] / 1.1); i++) {
          const d = s[2] / Math.ceil(s[2] / 1.1);
          still.push(
            box(
              s[0],
              s[1],
              d,
              p.p[0],
              p.p[1],
              p.p[2] - s[2] / 2 + (i + 0.5) * d,
              i % 2 ? 0x74a84e : 0x669a45,
            ),
          );
        }
        for (const x of [-1, 1])
          for (let z = -s[2] / 2 + 1; z < s[2] / 2; z += 5)
            still.push(
              tube(
                0.2,
                0.24,
                p.p[1] + 4,
                p.p[0] + x * (s[0] / 2 - 0.6),
                (p.p[1] - 4) / 2,
                p.p[2] + z,
                0x7a5a3c,
                9,
              ),
            );
      }
      if (p.mat === "slide") {
        mesh(new THREE.BoxGeometry(...s), this.wet).applyMatrix4(place);
        for (let k = -0.45; k <= 0.46; k += 0.15)
          for (const x of [-1, 1]) {
            const z = p.p[2] + k * s[2] * Math.cos(p.rot[0]),
              y = p.p[1] - k * s[2] * Math.sin(p.rot[0]) - 0.2;
            still.push(
              tube(
                0.15,
                0.2,
                y + 3,
                x * (s[0] / 2 - 0.5),
                (y - 3) / 2,
                z,
                0xd8dee0,
                9,
              ),
            );
          }
      }
      if (p.mat === "slidewall")
        still.push(
          paint(new THREE.BoxGeometry(...s).applyMatrix4(place), 0xf2b632),
        );
      if (p.mat === "buoy") {
        const [x, y, z] = p.p;
        still.push(
          tube(p.r * 0.72, p.r, p.h, x, y, z, p.tint, 20),
          tube(p.r * 0.83, p.r * 0.93, p.h * 0.24, x, y, z, 0xf7f3e8, 20),
          paint(
            new THREE.SphereGeometry(p.r * 0.72, 18, 10).translate(
              x,
              y + p.h / 2,
              z,
            ),
            p.tint,
          ),
        );
      }
    }
    const green = parts.filter((p) => p.mat === "hedge");
    if (green.length) mesh(hedges(green, r));
    if (still.length) mesh(mergeGeometries(still));
    for (const { list, make } of sets.values()) {
      const x = new THREE.InstancedMesh(make(), this.solid, list.length);
      x.castShadow = x.receiveShadow = true;
      x.frustumCulled = false;
      this.group.add(x);
      // Leaves lie every way round.
      this.movers.push({ x, list, turn: list.map(() => r() * 6.28) });
    }
    if (house) {
      const [x, y, z] = house.p;
      mesh(lighthouse()).position.set(x, y, z);
      // The light goes round, two beams.
      this.lamp = new THREE.Group();
      this.lamp.position.set(x, y + 22.6, z);
      const glow = new THREE.MeshBasicMaterial({
        color: 0xffe9b0,
        transparent: true,
        opacity: course.night ? 0.2 : 0.07,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      for (const s of [-1, 1])
        this.lamp.add(
          new THREE.Mesh(
            new THREE.CylinderGeometry(0.7, 11, 160, 24, 1, true)
              .translate(0, -80, 0)
              .rotateX((s * Math.PI) / 2 + 0.12),
            glow,
          ),
        );
      this.lamp.add(
        new THREE.Mesh(
          new THREE.SphereGeometry(1.1, 20, 14),
          new THREE.MeshBasicMaterial({ color: 0xfff2cc }),
        ),
      );
      this.group.add(this.lamp);
    }
  }
  update(dt, world, tick, bodies, fx) {
    if (this.lamp) this.lamp.rotation.y += dt * 0.7;
    const f = Math.floor(tick),
      k = tick - f;
    for (const { x, list, turn } of this.movers) {
      list.forEach((p, i) => {
        const a = world.poseAt(p, f),
          b = world.poseAt(p, f + 1),
          y = a.y + (b.y - a.y) * k,
          leaf = p.mat === "lily",
          went = p.motion.k === "tile" ? world.touchedAt(p.id, f) : undefined,
          since = went === undefined ? 0 : (tick - went) / 60;
        at.set(a.x + (b.x - a.x) * k, y, a.z + (b.z - a.z) * k);
        if (p.mat === "book") at.y += p.s[1] - 1.6;
        // A warning shiver before it goes.
        if (since > 0 && since < p.motion.delay)
          at.x += Math.sin(tick * 1.7) * 0.03;
        q.setFromAxisAngle(up, leaf ? turn[i] : 0);
        x.setMatrixAt(i, m.compose(at, q, size));
        if (p.mat === "mower" && Math.random() < dt * 9)
          fx.burst({ x: at.x, y: at.y - 0.1, z: at.z }, 1, 0x86c35a, 2.6);
      });
      x.instanceMatrix.needsUpdate = true;
    }
    let n = 0;
    for (const b of bodies.slice(0, 13)) {
      q.setFromAxisAngle(up, b.yaw || 0);
      this.tubs.setMatrixAt(
        n++,
        m.compose(at.set(b.x, b.y + 0.02, b.z), q, size),
      );
      if (b.fast && Math.random() < 0.4)
        fx.burst({ x: b.x, y: b.y + 0.2, z: b.z }, 1, 0xdff6ff, 2.4);
    }
    this.tubs.count = n;
    this.tubs.instanceMatrix.needsUpdate = true;
  }
}
