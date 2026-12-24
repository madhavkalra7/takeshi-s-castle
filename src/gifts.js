// Power-ups on the course, and what they look like on whoever carries one.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BOONS } from "../shared/sim.js";
export const BOON = {
  rush: { name: "RUSH", text: "Faster legs", hex: 0xff7a1a, css: "#ff8a3c" },
  spring: {
    name: "SPRINGS",
    text: "Higher jumps",
    hex: 0x18c29c,
    css: "#2fd6b2",
  },
  shield: {
    name: "SHIELD",
    text: "Takes one hit",
    hex: 0x3f8cff,
    css: "#6aa8ff",
  },
};
const flat = (points) => {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.12,
    bevelEnabled: true,
    bevelSize: 0.025,
    bevelThickness: 0.025,
    bevelSegments: 1,
  }).translate(0, 0, -0.06);
};
const ICONS = {
  rush: () =>
    flat([
      [0.08, 0.34],
      [-0.2, -0.05],
      [-0.03, -0.05],
      [-0.1, -0.34],
      [0.2, 0.07],
      [0.02, 0.07],
    ]),
  spring: () => {
    class Coil extends THREE.Curve {
      getPoint(t, out = new THREE.Vector3()) {
        const a = t * Math.PI * 7;
        return out.set(Math.cos(a) * 0.17, (t - 0.5) * 0.5, Math.sin(a) * 0.17);
      }
    }
    return mergeGeometries([
      new THREE.TubeGeometry(new Coil(), 60, 0.035, 6),
      new THREE.CylinderGeometry(0.21, 0.21, 0.05, 16).translate(0, 0.28, 0),
      new THREE.CylinderGeometry(0.21, 0.21, 0.05, 16).translate(0, -0.28, 0),
    ]);
  },
  shield: () =>
    flat([
      [0, 0.34],
      [0.25, 0.23],
      [0.23, -0.06],
      [0.12, -0.24],
      [0, -0.35],
      [-0.12, -0.24],
      [-0.23, -0.06],
      [-0.25, 0.23],
    ]),
};
const m = new THREE.Matrix4(),
  q = new THREE.Quaternion(),
  up = new THREE.Vector3(0, 1, 0),
  at = new THREE.Vector3(),
  size = new THREE.Vector3();
export class GiftView {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    // The bubble round someone with a shield.
    this.bubbles = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.MeshBasicMaterial({
        color: 0x7ab4ff,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
      13,
    );
    this.bubbles.frustumCulled = false;
    this.bubbles.count = 0;
    scene.add(this.bubbles);
    this.sets = [];
  }
  build(course) {
    this.clear();
    const dim = course.night ? 0.75 : 1;
    for (const kind of BOONS) {
      if (!kind) continue;
      const list = course.gifts.filter((g) => BOONS[g.boon] === kind);
      if (!list.length) continue;
      const color = new THREE.Color(BOON[kind].hex).multiplyScalar(dim),
        icon = new THREE.InstancedMesh(
          ICONS[kind](),
          new THREE.MeshLambertMaterial({
            color,
            emissive: color,
            emissiveIntensity: 0.55,
          }),
          list.length,
        ),
        shell = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.56, 20, 14),
          new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: 0.2,
            depthWrite: false,
          }),
          list.length,
        );
      for (const x of [icon, shell]) {
        x.frustumCulled = false;
        this.group.add(x);
      }
      this.sets.push({ list, icon, shell });
    }
  }
  clear() {
    for (const s of this.sets)
      for (const x of [s.icon, s.shell]) {
        x.geometry.dispose();
        x.material.dispose();
        x.dispose();
        this.group.remove(x);
      }
    this.sets = [];
    this.bubbles.count = 0;
  }
  // bodies: [{x, y, z, boon, out}] with the number of what each carries.
  update(time, world, tick, bodies, fx) {
    for (const { list, icon, shell } of this.sets) {
      list.forEach((g, i) => {
        // Gone when taken, and grows back at the end of the wait.
        const t = world.touched.get(g.id),
          since = t === undefined ? 99 : (tick - t) / 60 - g.motion.back,
          k = Math.max(0.001, Math.min(1, since / 0.35 + 1)),
          y = g.p[1] + Math.sin(time * 2.2 + i * 1.7) * 0.09;
        q.setFromAxisAngle(up, time * 1.8 + i);
        at.set(g.p[0], y, g.p[2]);
        icon.setMatrixAt(i, m.compose(at, q, size.setScalar(k * 1.05)));
        shell.setMatrixAt(
          i,
          m.compose(
            at,
            q,
            size.setScalar(k * (1 + Math.sin(time * 3 + i) * 0.04)),
          ),
        );
      });
      icon.instanceMatrix.needsUpdate = shell.instanceMatrix.needsUpdate = true;
    }
    let n = 0;
    for (const b of bodies) {
      const kind = BOONS[b.boon];
      if (kind === "shield" && n < 13)
        this.bubbles.setMatrixAt(
          n++,
          m.compose(
            at.set(b.x, b.y + 0.95, b.z),
            q,
            size.set(0.72, 1.06, 0.72),
          ),
        );
      else if (kind && b.fast && Math.random() < 0.6)
        fx.burst(
          { x: b.x, y: b.y + (kind === "rush" ? 0.7 : 0.15), z: b.z },
          1,
          BOON[kind].hex,
          1.2,
        );
    }
    this.bubbles.count = n;
    this.bubbles.instanceMatrix.needsUpdate = true;
  }
}
