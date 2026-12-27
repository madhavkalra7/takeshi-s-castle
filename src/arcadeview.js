// What the games without a finish line look like: the rickshaws and their pots,
// the shooting stall, the tiles with pictures and the floor full of paint.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { bulbs, paint } from "./scenes.js";
import { TICK } from "../shared/sim.js";
import { YARD } from "../shared/drive.js";
import { FAR, FULL, JET } from "../shared/rumble.js";
import { KINDS, WIDE, targetsAt } from "../shared/gallery.js";
import { HALF, N, TILE, cellPos } from "../shared/paint.js";
import { SIGNS, tilePos, turnAt } from "../shared/memory.js";
import { FIELD, STOOL } from "../shared/kursi.js";
import { TEAMS } from "../shared/catalog.js";
export const COLOURS = [
  0xe8432f, 0x1f8fe0, 0xf5b81f, 0x22a861, 0x9a4fd6, 0xf2762b, 0x16b3b0,
  0xe84f9a, 0x86bf2a, 0x3a50c8, 0xb5653a, 0x5c6b78,
];
const css = (hex) => "#" + hex.toString(16).padStart(6, "0"),
  M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  QQ = new THREE.Quaternion(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(1, 1, 1),
  C = new THREE.Color(),
  UP = new THREE.Vector3(0, 1, 0),
  NONE = new THREE.Matrix4().makeScale(0, 0, 0),
  DROPS = 5,
  RIDE = 0.42; // how high the driver stands
const box = (w, h, d, x, y, z, hex, k) =>
    paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, k),
  tube = (r0, r1, h, x, y, z, hex, n = 14) =>
    paint(new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z), hex);
// A clay pot, turned on the wheel.
const potShape = () =>
  new THREE.LatheGeometry(
    [
      [0, 0],
      [0.2, 0.01],
      [0.37, 0.16],
      [0.43, 0.34],
      [0.36, 0.53],
      [0.2, 0.63],
      [0.19, 0.7],
      [0.27, 0.76],
      [0.23, 0.77],
      [0.15, 0.7],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    20,
  );
// The rickshaw looks along +Z.
function shell() {
  return mergeGeometries([
    box(1.35, 0.5, 1.5, 0, 0.55, -0.25, 0xffffff),
    paint(
      new THREE.CylinderGeometry(0.42, 0.66, 0.75, 4, 1)
        .rotateY(Math.PI / 4)
        .scale(1, 1, 0.75)
        .translate(0, 0.72, 0.78),
      0xffffff,
    ),
    // The hood, on four posts.
    paint(
      new THREE.CylinderGeometry(0.82, 0.82, 1.35, 18, 1, false, 0, Math.PI)
        .rotateZ(Math.PI / 2)
        .rotateX(-Math.PI / 2)
        .rotateX(Math.PI / 2)
        .scale(1, 0.36, 0.95)
        .translate(0, 2.62, -0.2),
      0xffffff,
    ),
  ]);
}
function trim() {
  const g = [
    box(1.46, 0.1, 1.62, 0, 0.32, -0.25, 0x2b2f36),
    box(1.44, 0.07, 1.6, 0, 0.82, -0.25, 0xf6e7c0),
    box(1.44, 0.08, 1.7, 0, 2.6, -0.2, 0xf6e7c0),
    // Where the pot stands.
    box(0.95, 0.09, 0.7, 0, 1.0, -1.18, 0x7a4a2a),
    box(0.1, 0.55, 0.1, 0.3, 0.75, -1.1, 0x2b2f36),
    box(0.1, 0.55, 0.1, -0.3, 0.75, -1.1, 0x2b2f36),
    paint(
      new THREE.SphereGeometry(0.13, 12, 8).translate(0, 0.86, 1.14),
      0xfff3bf,
      1.3,
    ),
  ];
  for (const x of [-0.63, 0.63]) {
    g.push(tube(0.035, 0.035, 1.8, x, 1.7, 0.5, 0x2b2f36, 6));
    g.push(tube(0.035, 0.035, 1.8, x, 1.7, -0.92, 0x2b2f36, 6));
  }
  for (const [x, z] of [
    [-0.72, -0.7],
    [0.72, -0.7],
    [0, 0.95],
  ])
    g.push(
      paint(
        new THREE.CylinderGeometry(0.34, 0.34, 0.2, 18)
          .rotateZ(Math.PI / 2)
          .translate(x, 0.34, z),
        0x1d2024,
      ),
      paint(
        new THREE.CylinderGeometry(0.16, 0.16, 0.22, 12)
          .rotateZ(Math.PI / 2)
          .translate(x, 0.34, z),
        0xd8dde2,
      ),
    );
  return mergeGeometries(g);
}
const starShape = () => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2,
      r = i % 2 ? 0.42 : 1;
    s[i ? "lineTo" : "moveTo"](Math.sin(a) * r, Math.cos(a) * r);
  }
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.3,
    bevelSize: 0.08,
    bevelThickness: 0.08,
    bevelSegments: 2,
  }).translate(0, 0, -0.15);
};
// A spinning top, one metre in radius, on its nail. White parts take a colour.
const topShape = () => {
  const lathe = (list, hex, k) =>
    paint(
      new THREE.LatheGeometry(
        list.map(([x, y]) => new THREE.Vector2(x, y)),
        24,
      ),
      hex,
      k,
    );
  const g = [
    lathe(
      [
        [0.07, -1],
        [0.3, -0.72],
        [0.78, -0.2],
        [0.98, 0.18],
      ],
      0xffffff,
    ),
    lathe(
      [
        [0.98, 0.18],
        [1, 0.36],
        [0.9, 0.52],
      ],
      0xfff0c4,
      1.1,
    ),
    lathe(
      [
        [0.9, 0.52],
        [0.5, 0.74],
        [0.16, 0.8],
        [0.14, 1.05],
        [0, 1.08],
      ],
      0xffffff,
      0.9,
    ),
    tube(0.03, 0.05, 0.16, 0, -1.02, 0, 0xc9d2d8, 8),
  ];
  // Marks that show how it turns.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    g.push(
      paint(
        new THREE.SphereGeometry(0.13, 8, 6)
          .scale(1, 1, 0.5)
          .rotateY(a)
          .translate(Math.sin(a) * 0.97, 0.3, Math.cos(a) * 0.97),
        0x1c2430,
      ),
    );
  }
  return mergeGeometries(g);
};
// A stool of cane: two rings, a waist and a woven seat.
function stoolShape() {
  const g = [
    tube(0.46, 0.46, 0.1, 0, STOOL - 0.05, 0, 0xe8432f, 20),
    tube(0.36, 0.36, 0.02, 0, STOOL + 0.01, 0, 0xf6e7c0, 20),
    tube(0.18, 0.18, 0.02, 0, STOOL + 0.022, 0, 0xe8432f, 20),
  ];
  for (const y of [0.05, STOOL - 0.13])
    g.push(
      paint(
        new THREE.TorusGeometry(0.42, 0.04, 6, 24)
          .rotateX(Math.PI / 2)
          .translate(0, y, 0),
        0xd9a24a,
      ),
    );
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    for (const s of [-1, 1])
      g.push(
        paint(
          new THREE.CylinderGeometry(0.022, 0.022, STOOL * 0.95, 5)
            .rotateX(s * 0.55)
            .translate(0, STOOL * 0.44, 0.36)
            .rotateY(a),
          0xe3b565,
        ),
      );
  }
  return mergeGeometries(g);
}
// The six pictures, 256 pixels wide each.
const INK = ["#f59a1b", "#f7d022", "#8fb4ff", "#25b4e8", "#ee3f5c", "#37b34a"];
export function sign(x, k, s) {
  const c = s / 2,
    r = s * 0.32;
  x.fillStyle = INK[k];
  x.strokeStyle = "#1c2430";
  x.lineWidth = s * 0.035;
  x.lineJoin = "round";
  x.beginPath();
  if (SIGNS[k] === "mango") {
    x.moveTo(c - r * 0.2, c - r);
    x.bezierCurveTo(c + r * 1.5, c - r * 1.1, c + r * 1.3, c + r, c, c + r);
    x.bezierCurveTo(
      c - r * 1.4,
      c + r,
      c - r * 1.2,
      c - r * 0.5,
      c - r * 0.2,
      c - r,
    );
  } else if (SIGNS[k] === "star")
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2,
        d = i % 2 ? r * 0.5 : r * 1.15;
      x.lineTo(c + Math.sin(a) * d, c - Math.cos(a) * d);
    }
  else if (SIGNS[k] === "moon") {
    x.arc(c - r * 0.1, c, r * 1.05, 0.7, Math.PI * 2 - 0.7);
    x.quadraticCurveTo(c - r * 0.35, c, c + r * 0.7, c + r * 0.68);
  } else if (SIGNS[k] === "drop") {
    x.moveTo(c, c - r * 1.2);
    x.bezierCurveTo(
      c + r * 0.4,
      c - r * 0.4,
      c + r,
      c,
      c + r * 0.85,
      c + r / 2,
    );
    x.arc(c, c + r * 0.4, r * 0.86, 0.1, Math.PI - 0.1);
    x.bezierCurveTo(c - r, c, c - r * 0.4, c - r * 0.4, c, c - r * 1.2);
  } else if (SIGNS[k] === "heart") {
    x.moveTo(c, c + r);
    x.bezierCurveTo(c - r * 1.9, c - r * 0.3, c - r, c - r * 1.4, c, c - r / 2);
    x.bezierCurveTo(c + r, c - r * 1.4, c + r * 1.9, c - r * 0.3, c, c + r);
  } else {
    x.moveTo(c - r, c + r);
    x.quadraticCurveTo(c - r * 1.1, c - r * 0.9, c + r, c - r);
    x.quadraticCurveTo(c + r * 0.9, c + r * 1.1, c - r, c + r);
    x.moveTo(c - r, c + r);
    x.lineTo(c + r * 0.35, c - r * 0.35);
  }
  x.closePath();
  x.fill();
  x.stroke();
}
const pictures = new Map();
export function picture(k) {
  if (!pictures.has(k)) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    sign(c.getContext("2d"), k, 128);
    pictures.set(k, c.toDataURL());
  }
  return pictures.get(k);
}
function tileTexture(k) {
  const c = document.createElement("canvas"),
    x = c.getContext("2d");
  c.width = c.height = 256;
  x.fillStyle = k < 0 ? "#2e4a62" : "#fbf3dc";
  x.fillRect(0, 0, 256, 256);
  x.strokeStyle = k < 0 ? "#456a88" : "#e2cf9e";
  x.lineWidth = 14;
  x.strokeRect(14, 14, 228, 228);
  if (k >= 0) sign(x, k, 256);
  else {
    x.fillStyle = "#456a88";
    x.beginPath();
    x.arc(128, 128, 20, 0, 7);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export class ArcadeView {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.flat = new THREE.MeshLambertMaterial({ vertexColors: true });
  }
  clear() {
    this.group.traverse((o) => {
      if (o === this.group) return;
      o.geometry?.dispose();
      if (o.isInstancedMesh) o.dispose();
      if (o.material && o.material !== this.flat) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
    this.group.clear();
    this.course = this.cars = this.jets = this.marks = null;
    this.floor = this.tiles = this.shown = null;
    this.lamps = this.tops = this.stools = null;
  }
  many(g, n, mat = this.flat, tint = false) {
    const o = new THREE.InstancedMesh(g, mat, n);
    o.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      o.setMatrixAt(i, NONE);
      if (tint) o.setColorAt(i, C.set(0xffffff));
    }
    this.group.add(o);
    return o;
  }
  // round: what the server said about it; the floor may have paint on it.
  build(course, tier, round) {
    this.clear();
    this.course = course;
    this.lit = !!tier.shadow;
    this.gone = new Set();
    this.turn = -2;
    this.dim = course.night ? 0.45 : 1;
    this.flat.color.setScalar(1);
    if (course.rumble) this.yard(course);
    else if (course.type === "gallery") this.stall(course);
    else if (course.quiz) this.board(course);
    else if (course.tops) this.ring(course);
    else if (course.stools) this.carpet(course);
    else if (course.type === "paint") this.canvas(course, round);
  }
  // Midnight Mela: a lantern for everybody who began the night, in a circle
  // round the place. It goes dark when they are out.
  lanterns(course, n) {
    const y = course.topY,
      R = Math.max(12.5, (course.reach || 9) + 3.2),
      g = [],
      small = [],
      at = (i) => (i / n) * Math.PI * 2 + Math.PI / n;
    this.lampAt = [];
    for (let i = 0; i < n; i++) {
      const a = at(i),
        x = Math.sin(a) * R,
        z = Math.cos(a) * R;
      this.lampAt.push([x, y + 4.2, z]);
      g.push(tube(0.08, 0.12, y + 9.6, x, (y + 5.2) / 2, z, 0x3a2a20, 8));
      g.push(tube(0.02, 0.02, 0.6, x, y + 5, z, 0x3a2a20, 4));
      // Little lights from pole to pole.
      const b = at(i + 1);
      for (let k = 0; k < 9; k++) {
        const t = k / 9,
          sag = Math.sin(t * Math.PI) * 0.7;
        small.push([
          x + (Math.sin(b) * R - x) * t,
          y + 5.35 - sag,
          z + (Math.cos(b) * R - z) * t,
          [0xffb347, 0xff6b4a, 0x5fe0c8][k % 3],
          (i * 9 + k) / 12,
        ]);
      }
    }
    this.group.add(new THREE.Mesh(mergeGeometries(g), this.flat));
    this.group.add(bulbs(small, 0.3));
    this.lamps = this.many(
      new THREE.LatheGeometry(
        [
          [0.2, 0.62],
          [0.44, 0.4],
          [0.52, 0],
          [0.44, -0.4],
          [0.2, -0.62],
        ].map(([a, b]) => new THREE.Vector2(a, b)),
        14,
      ),
      n,
      new THREE.MeshBasicMaterial({
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
      true,
    );
    this.burning = -1;
  }
  glow(left, fx) {
    if (!this.lamps || this.burning === left) return;
    this.lampAt.forEach((p, i) => {
      const on = i < left;
      M.makeTranslation(...p);
      this.lamps.setMatrixAt(i, M);
      this.lamps.setColorAt(i, C.set(on ? 0xffa63d : 0x1d2230));
      if (!on && i < this.burning)
        fx.burst({ x: p[0], y: p[1], z: p[2] }, 14, 0x9aa3b5, 2);
    });
    this.burning = left;
    this.lamps.instanceMatrix.needsUpdate = true;
    this.lamps.instanceColor.needsUpdate = true;
  }
  // Lattu --------------------------------------------------------------------
  ring(course) {
    const y = course.topY,
      g = [];
    [9.2, 7.4, 5.6, 3.8, 2].forEach((r, i) =>
      g.push(
        tube(
          r,
          r,
          0.6 + i * 0.008,
          0,
          y - 0.3 + i * 0.004,
          0,
          [0x8a3f2a, 0xe9c88c, 0x2f8f88, 0xe9c88c, 0xd9512c][i],
          64,
        ),
      ),
    );
    const o = new THREE.Mesh(mergeGeometries(g), this.flat);
    o.receiveShadow = this.lit;
    this.group.add(o);
    this.list = course.parts.filter((p) => p.top);
    this.tops = this.many(topShape(), this.list.length, this.flat, true);
    this.tops.castShadow = this.lit;
  }
  whirl(world, tick) {
    this.list.forEach((p, i) => {
      const a = world.poseAt(p, Math.floor(tick)),
        b = world.poseAt(p, Math.floor(tick) + 1),
        k = tick - Math.floor(tick),
        x = a.x + (b.x - a.x) * k,
        z = a.z + (b.z - a.z) * k,
        lean = 0.13;
      // Tops lean, and the lean goes round.
      Q.setFromAxisAngle(
        P.set(Math.sin(tick * 0.06 + i), 0, Math.cos(tick * 0.06 + i)),
        lean,
      );
      Q.multiply(QQ.setFromAxisAngle(UP, tick * (0.42 - i * 0.02)));
      M.compose(P.set(x, a.y, z), Q, S.setScalar(p.r));
      this.tops.setMatrixAt(i, M);
      this.tops.setColorAt(i, C.set(COLOURS[(i * 5) % 12]));
    });
    this.tops.instanceMatrix.needsUpdate = true;
    this.tops.instanceColor.needsUpdate = true;
  }
  // Kursi --------------------------------------------------------------------
  carpet(course) {
    const y = course.topY,
      L = FIELD * 2,
      g = [box(L + 0.6, 1, L + 0.6, 0, y - 0.5, 0, 0x7a2436)];
    // A rug with borders and a big flower.
    [
      [L - 0.8, 0xe3b04b],
      [L - 1.5, 0x1f6f78],
      [L - 3.2, 0xf3e3bd],
      [L - 3.7, 0x9c2f42],
    ].forEach(([w, hex], i) =>
      g.push(box(w, 0.01, w, 0, y + 0.004 + i * 0.004, 0, hex)),
    );
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.push(
        paint(
          new THREE.CylinderGeometry(1, 1, 0.01, 20)
            .scale(0.55, 1, 1.5)
            .translate(0, 0, 3)
            .rotateY(a)
            .translate(0, y + 0.022, 0),
          i % 2 ? 0xe3b04b : 0x2f8f88,
        ),
      );
    }
    g.push(tube(1.4, 1.4, 0.01, 0, y + 0.026, 0, 0xf3e3bd, 30));
    for (const s of [-1, 1]) {
      g.push(
        box(L + 0.6, 0.45, 0.25, 0, y + 0.22, s * (FIELD + 0.2), 0xe3b04b),
      );
      g.push(
        box(0.25, 0.45, L + 0.6, s * (FIELD + 0.2), y + 0.22, 0, 0xe3b04b),
      );
    }
    const o = new THREE.Mesh(mergeGeometries(g), this.flat);
    o.receiveShadow = this.lit;
    this.group.add(o);
    this.stools = this.many(stoolShape(), 12);
    this.stools.castShadow = this.lit;
    this.halos = this.many(
      new THREE.RingGeometry(0.62, 0.8, 30).rotateX(-Math.PI / 2),
      12,
      new THREE.MeshBasicMaterial({
        color: 0xffd76a,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        toneMapped: false,
      }),
    );
  }
  // list: [x, z, slot or -1], up: seconds since they came.
  seats(list, up) {
    const y = this.course.topY,
      k = Math.min(1, up / 0.22),
      beat = 1 + Math.sin(up * 9) * 0.08;
    let free = 0;
    list.forEach(([x, z, slot], i) => {
      M.makeTranslation(x, y - (1 - k) * STOOL, z);
      this.stools.setMatrixAt(i, M);
      if (slot >= 0) return;
      M.compose(P.set(x, y + 0.04, z), Q.identity(), S.set(beat, 1, beat));
      this.halos.setMatrixAt(free++, M);
    });
    this.stools.count = list.length;
    this.halos.count = free;
    this.stools.instanceMatrix.needsUpdate = true;
    this.halos.instanceMatrix.needsUpdate = true;
    return free;
  }
  // Rickshaw Rumble ----------------------------------------------------------
  yard(course) {
    const y = course.topY,
      g = [
        tube(YARD + 0.5, YARD - 0.4, 1.4, 0, y - 0.71, 0, 0xc98f5a, 64),
        paint(
          new THREE.RingGeometry(YARD * 0.62, YARD * 0.66, 64)
            .rotateX(-Math.PI / 2)
            .translate(0, y + 0.012, 0),
          0xf6e7c0,
        ),
      ];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      g.push(
        paint(
          new THREE.CylinderGeometry(0.42, 0.42, 0.62, 10).translate(
            Math.sin(a) * (YARD + 0.3),
            y + 0.31,
            Math.cos(a) * (YARD + 0.3),
          ),
          i % 2 ? 0xf6efe0 : 0xd9512c,
        ),
      );
    }
    for (const [i, b] of course.blocks.entries()) {
      if (i) {
        // A stack of melons under an awning.
        g.push(tube(b.r, b.r, 0.55, b.x, y + 0.27, b.z, 0x8a5a34, 18));
        for (let k = 0; k < 9; k++) {
          const a = (k / 8) * Math.PI * 2,
            d = k < 8 ? b.r * 0.62 : 0;
          g.push(
            paint(
              new THREE.SphereGeometry(0.36, 12, 8).translate(
                b.x + Math.sin(a) * d,
                y + (k < 8 ? 0.8 : 1.2),
                b.z + Math.cos(a) * d,
              ),
              [0x3f8f3a, 0xe88a26, 0xd9b52c][(k + i) % 3],
            ),
          );
        }
        continue;
      }
      // The well in the middle.
      g.push(tube(b.r, b.r + 0.08, 0.8, 0, y + 0.4, 0, 0xb7a58c, 28));
      g.push(tube(b.r - 0.3, b.r - 0.3, 0.05, 0, y + 0.8, 0, 0x2a86b0, 28));
      for (const s of [-1, 1])
        g.push(tube(0.12, 0.12, 2.6, s * 1.7, y + 1.6, 0, 0x7a4a2a, 8));
      g.push(box(3.9, 0.16, 0.2, 0, y + 2.9, 0, 0x7a4a2a));
      g.push(
        paint(
          potShape()
            .scale(1.1, 1.1, 1.1)
            .translate(0, y + 1.7, 0),
          0xc4673a,
        ),
      );
      g.push(tube(0.02, 0.02, 0.5, 0, y + 2.7, 0, 0xe9dcb8, 5));
    }
    const ground = new THREE.Mesh(mergeGeometries(g), this.flat);
    ground.receiveShadow = this.lit;
    this.group.add(ground);
    this.cars = {
      shell: this.many(shell(), 12, this.flat, true),
      trim: this.many(trim(), 12),
      pot: this.many(paint(potShape(), 0xffffff), 12, this.flat, true),
      gun: this.many(
        mergeGeometries([
          paint(
            new THREE.CylinderGeometry(0.07, 0.1, 0.95, 10)
              .rotateX(Math.PI / 2)
              .translate(0, 0, 0.75),
            0xd9a63a,
          ),
          paint(
            new THREE.SphereGeometry(0.19, 12, 8).translate(0, 0, 0.3),
            0x2a86b0,
          ),
        ]),
        12,
      ),
    };
    this.cars.shell.castShadow = this.lit;
    this.jets = [];
    this.water = this.many(
      new THREE.SphereGeometry(0.27, 10, 8).scale(1, 1, 1.9),
      24 * DROPS,
      new THREE.MeshBasicMaterial({
        color: 0x9fe2ff,
        transparent: true,
        opacity: 0.85,
      }),
    );
  }
  jet(d) {
    this.jets?.push({ ...d, t: 0 });
    if (this.jets?.length > 24) this.jets.shift();
  }
  // Somebody was hit: their jet ends here.
  stop(x, z) {
    if (!this.jets) return;
    this.jets = this.jets.filter((j) => Math.hypot(j.x - x, j.z - z) > 2.2);
  }
  // cars: {slot, x, y, z, yaw, aim, tint, me}, hp by slot.
  ride(dt, cars, hp, fx) {
    const { shell, trim, pot, gun } = this.cars,
      now = performance.now() / 1000;
    cars.forEach((c, i) => {
      const shake = Math.sin(now * 42 + i) * 0.012;
      Q.setFromAxisAngle(UP, c.yaw);
      M.compose(P.set(c.x, c.y + shake, c.z), Q, S.setScalar(1));
      shell.setMatrixAt(i, M);
      shell.setColorAt(i, C.set(c.tint));
      trim.setMatrixAt(i, M);
      const left = hp.get(c.slot) ?? FULL;
      M.compose(
        P.set(
          c.x - Math.sin(c.yaw) * 1.18,
          c.y + 1.04 + shake,
          c.z - Math.cos(c.yaw) * 1.18,
        ),
        Q,
        S.setScalar(1.25),
      );
      pot.setMatrixAt(i, left > 0 ? M : NONE);
      // The more cracks, the darker and wetter.
      pot.setColorAt(i, C.set([0, 0x7b3322, 0xa84f2c, 0xe08148][left] || 0));
      if (left < FULL && Math.random() < dt * (FULL - left) * 9)
        fx.burst(
          {
            x: c.x - Math.sin(c.yaw) * 1.2,
            y: c.y + 1.3,
            z: c.z - Math.cos(c.yaw) * 1.2,
          },
          1,
          0x9fe0ff,
          1.2,
        );
      Q.setFromAxisAngle(UP, c.aim);
      M.compose(P.set(c.x, c.y + 1.62, c.z), Q, S.setScalar(1));
      gun.setMatrixAt(i, M);
    });
    for (const o of [shell, trim, pot, gun]) {
      o.count = cars.length;
      o.instanceMatrix.needsUpdate = true;
      if (o.instanceColor) o.instanceColor.needsUpdate = true;
    }
    this.jets = this.jets.filter((j) => (j.t += dt) < FAR);
    let n = 0;
    for (const j of this.jets) {
      j.x += Math.sin(j.yaw) * JET * dt;
      j.z += Math.cos(j.yaw) * JET * dt;
      Q.setFromAxisAngle(UP, j.yaw);
      // A thick head, and the rest of the water after it.
      for (let i = 0; i < DROPS; i++) {
        const t = j.t - i * 0.032;
        if (t < 0) break;
        const k = t / FAR,
          back = i * 0.032 * JET;
        P.set(
          j.x - Math.sin(j.yaw) * back,
          this.course.topY + 1.62 + k * 0.5 - k * k * 1.3,
          j.z - Math.cos(j.yaw) * back,
        );
        if (!i && Math.random() < 0.8) fx.burst(P, 1, 0xe2f7ff, 2);
        this.water.setMatrixAt(n++, M.compose(P, Q, S.setScalar(1 - i * 0.17)));
      }
    }
    this.water.count = n;
    this.water.instanceMatrix.needsUpdate = true;
  }
  // Balloon Gallery ----------------------------------------------------------
  stall(course) {
    const y = course.topY,
      g = [
        box(25, 0.95, 0.5, 0, y + 0.47, 4.9, 0xd9512c),
        box(25.4, 0.12, 0.8, 0, y + 0.98, 4.9, 0xf6e7c0),
      ];
    for (let i = 0; i < 13; i++)
      g.push(box(0.9, 0.7, 0.04, (i - 6) * 1.95, y + 0.45, 4.63, 0xf2b632));
    // Side curtains, where the targets come from.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 9; i++)
        g.push(
          tube(
            0.62,
            0.66,
            10,
            s * (WIDE - 0.6),
            y + 3.6,
            -15.5 + i * 1.45,
            i % 2 ? 0xb8342c : 0xf6e7c0,
            10,
          ),
        );
      g.push(box(0.5, 0.5, 14, s * (WIDE - 0.6), y + 8.7, -9.7, 0xf2b632));
    }
    this.group.add(new THREE.Mesh(mergeGeometries(g), this.flat));
    const shine = (hex, o) =>
      new THREE.MeshPhongMaterial({ color: hex, shininess: 90, ...o });
    this.marks = [
      this.many(
        mergeGeometries([
          new THREE.SphereGeometry(1, 20, 16).scale(0.92, 1.1, 0.92),
          new THREE.ConeGeometry(0.16, 0.2, 8).translate(0, -1.15, 0),
        ]),
        110,
        shine(0xffffff),
        true,
      ),
      this.many(starShape(), 40, shine(0xffc21f, { emissive: 0xa86a00 })),
      this.many(
        mergeGeometries([
          paint(new THREE.SphereGeometry(1, 18, 14), 0x20242b, 1),
          paint(
            new THREE.TorusGeometry(1, 0.09, 6, 26).rotateX(Math.PI / 2),
            0xff3b1f,
            1.2,
          ),
          paint(
            new THREE.CylinderGeometry(0.06, 0.06, 0.5, 6).translate(0, 1.2, 0),
            0xe9dcb8,
          ),
        ]),
        40,
      ),
    ];
  }
  // tick: the clock of the player's own screen, so that aiming is honest.
  drift(tick) {
    const n = [0, 0, 0],
      t = tick / TICK;
    this.now = targetsAt(this.course, t).filter((q) => !this.gone.has(q.id));
    for (const q of this.now) {
      const o = this.marks[q.kind],
        i = n[q.kind]++;
      if (i >= o.instanceMatrix.count) continue;
      Q.setFromAxisAngle(UP, q.kind === 1 ? t * 2 + q.id : 0);
      // They swell up behind the curtain.
      const edge = Math.min(1, (WIDE - Math.abs(q.x)) / 0.8);
      M.compose(
        P.set(q.x, q.y, q.z),
        Q,
        S.setScalar(Math.max(0.01, KINDS[q.kind].r * edge)),
      );
      o.setMatrixAt(i, M);
      if (!q.kind) o.setColorAt(i, C.set(COLOURS[(q.id >> 3) % 10]));
    }
    this.marks.forEach((o, k) => {
      o.count = Math.min(n[k], o.instanceMatrix.count);
      o.instanceMatrix.needsUpdate = true;
      if (o.instanceColor) o.instanceColor.needsUpdate = true;
    });
  }
  // -> where it was, or null when it has already burst here.
  pop(id, tick) {
    if (this.gone.has(id)) return null;
    this.gone.add(id);
    return targetsAt(this.course, tick / TICK).find((q) => q.id === id);
  }
  // Memory Floor -------------------------------------------------------------
  board(course) {
    const n = course.parts.length;
    this.slabs = this.many(
      paint(new THREE.BoxGeometry(3, 0.4, 3), 0x1f3547, 1),
      n,
    );
    const top = new THREE.PlaneGeometry(2.92, 2.92).rotateX(-Math.PI / 2);
    this.tiles = [-1, ...SIGNS.keys()].map((k) =>
      this.many(
        top.clone(),
        n,
        new THREE.MeshLambertMaterial({ map: tileTexture(k) }),
        true,
      ),
    );
    top.dispose();
  }
  // -> the turn that is on.
  lights(world, tick) {
    const now = turnAt(this.course.quiz, tick / TICK),
      lit = now.part === "show" || now.part === "drop",
      n = new Array(this.tiles.length).fill(0);
    this.course.parts.forEach((part, i) => {
      const o = world.poseAt(part, Math.floor(tick)),
        k = lit ? now.q.signs[i] + 1 : 0,
        near = now.part === "call" && now.q.drop - tick / TICK < 1;
      M.makeTranslation(o.x, o.y, o.z);
      this.slabs.setMatrixAt(i, M);
      M.makeTranslation(o.x, o.y + 0.206, o.z);
      const t = this.tiles[k];
      t.setMatrixAt(n[k], M);
      // The last second before the drop blinks.
      t.setColorAt(
        n[k]++,
        C.set(near && Math.sin(tick * 0.45) > 0 ? 0xffb9a0 : 0xffffff),
      );
    });
    this.slabs.instanceMatrix.needsUpdate = true;
    this.tiles.forEach((o, k) => {
      o.count = n[k];
      o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true;
    });
    return now;
  }
  // Colour Riot --------------------------------------------------------------
  canvas(course, round) {
    const c = document.createElement("canvas"),
      size = (this.size = 512);
    c.width = c.height = size;
    this.ink = c.getContext("2d");
    this.ink.fillStyle = "#f3ead6";
    this.ink.fillRect(0, 0, size, size);
    this.ink.strokeStyle = "rgba(90,70,40,.16)";
    this.ink.lineWidth = 2;
    for (let i = 0; i <= N; i++) {
      const k = (i / N) * size;
      this.ink.strokeRect(-9, -9, k + 9, size + 18);
      this.ink.strokeRect(-9, -9, size + 18, k + 9);
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    this.sheet = map;
    const top = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ map }),
    );
    top.position.y = course.topY + 0.01;
    top.receiveShadow = this.lit;
    const y = course.topY,
      L = HALF * 2 + 0.9,
      g = [box(L, 1.1, L, 0, y - 0.56, 0, 0x8a5a34)];
    for (const s of [-1, 1])
      for (let i = 0; i < 12; i++) {
        const at = ((i + 0.5) / 12 - 0.5) * L,
          hex = COLOURS[i];
        g.push(box(L / 12 - 0.05, 0.5, 0.3, at, y + 0.25, (s * L) / 2, hex));
        g.push(box(0.3, 0.5, L / 12 - 0.05, (s * L) / 2, y + 0.25, at, hex));
      }
    this.group.add(top, new THREE.Mesh(mergeGeometries(g), this.flat));
    this.pails = this.many(
      mergeGeometries([
        tube(0.42, 0.32, 0.6, 0, 0.3, 0, 0xc9d2d8, 18),
        tube(0.38, 0.38, 0.06, 0, 0.6, 0, 0xe84f9a, 18),
        paint(
          new THREE.TorusGeometry(0.4, 0.025, 6, 20, Math.PI).translate(
            0,
            0.6,
            0,
          ),
          0x59636b,
        ),
      ]),
      3,
    );
    this.floor = new Array(N * N).fill(-1);
    (round?.floor || []).forEach((v, i) => v >= 0 && this.daub(i, v));
  }
  // The colours of sides replace those of people.
  hue(c) {
    return this.teams ? (TEAMS[c]?.hex ?? COLOURS[c * 5]) : COLOURS[c];
  }
  daub(cell, c) {
    if (!this.floor) return;
    this.floor[cell] = c;
    const x = this.ink,
      k = this.size / N,
      cx = ((cell % N) + 0.5) * k,
      cy = (Math.floor(cell / N) + 0.5) * k;
    x.fillStyle = css(this.hue(c));
    x.beginPath();
    x.roundRect(cx - k / 2, cy - k / 2, k, k, k * 0.2);
    x.fill();
    // It spatters a little over the edge.
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * 7,
        d = k * (0.5 + Math.random() * 0.16);
      x.beginPath();
      x.arc(
        cx + Math.sin(a) * d,
        cy + Math.cos(a) * d,
        k * (0.04 + Math.random() * 0.07),
        0,
        7,
      );
      x.fill();
    }
    this.sheet.needsUpdate = true;
  }
  tally() {
    const n = new Map();
    for (const v of this.floor || []) if (v >= 0) n.set(v, (n.get(v) || 0) + 1);
    return n;
  }
  buckets(list) {
    const t = performance.now() / 1000;
    list.slice(0, 3).forEach((b, i) => {
      const [x, z] = cellPos(b);
      Q.setFromAxisAngle(UP, t * 1.5 + i);
      M.compose(
        P.set(x, this.course.topY + 0.16 + Math.sin(t * 3 + i) * 0.1, z),
        Q,
        S.setScalar(1.25),
      );
      this.pails.setMatrixAt(i, M);
    });
    this.pails.count = Math.min(3, list.length);
    this.pails.instanceMatrix.needsUpdate = true;
  }
}
export { RIDE, TILE };
