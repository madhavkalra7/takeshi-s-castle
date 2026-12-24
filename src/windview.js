// The fans of Big Blow and the wind they make: blades that spin up before a
// gust, and streaks of air that show where it blows and how hard.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { gust } from "../shared/sim.js";
const STREAKS = 220;
const m = new THREE.Matrix4(),
  q = new THREE.Quaternion(),
  at = new THREE.Vector3(),
  size = new THREE.Vector3(),
  dir = new THREE.Vector3(),
  ahead = new THREE.Vector3(0, 0, 1);
function paint(g, hex) {
  g = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex),
    a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  return g.setAttribute("color", new THREE.BufferAttribute(a, 3));
}
// A fan of radius 1 that blows towards +z.
function housing(foot) {
  const parts = [
    paint(new THREE.TorusGeometry(1.06, 0.09, 10, 40), 0xe8622a),
    paint(
      new THREE.CylinderGeometry(1.08, 1.08, 0.42, 36, 1, true).rotateX(
        Math.PI / 2,
      ),
      0x2b3a42,
    ),
  ];
  for (let i = 0; i < 4; i++)
    parts.push(
      paint(
        new THREE.BoxGeometry(2.1, 0.035, 0.035)
          .rotateZ((i / 4) * Math.PI)
          .translate(0, 0, 0.2),
        0xcfd6d8,
      ),
    );
  if (foot)
    for (const s of [-1, 1])
      parts.push(
        paint(
          new THREE.BoxGeometry(0.16, 5, 0.16).translate(s * 0.75, -3.2, -0.1),
          0x2b3a42,
        ),
      );
  return mergeGeometries(parts);
}
function blades() {
  const parts = [
    paint(new THREE.SphereGeometry(0.17, 16, 12).scale(1, 1, 0.7), 0xe8622a),
  ];
  for (let i = 0; i < 5; i++)
    parts.push(
      paint(
        new THREE.BoxGeometry(0.34, 0.86, 0.035)
          .rotateY(0.5)
          .translate(0, 0.5, 0)
          .rotateZ((i / 5) * Math.PI * 2),
        0xf1efe6,
      ),
    );
  return mergeGeometries(parts);
}
export class WindView {
  constructor(scene) {
    this.scene = scene;
    this.fans = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.metal = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    this.air = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.045, 0.045, 1),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
      STREAKS,
    );
    this.air.frustumCulled = false;
    this.air.count = 0;
    scene.add(this.air);
    this.bits = [];
  }
  build(course) {
    this.clear();
    if (!course.winds.length) return;
    this.metal.color.setScalar(course.night ? 0.4 : 1);
    for (const prop of course.props) {
      if (prop.model !== "fan" && prop.model !== "lift") continue;
      const up = prop.model === "lift",
        f = new THREE.Group(),
        wheel = new THREE.Mesh(blades(), this.metal);
      f.add(new THREE.Mesh(housing(!up), this.metal), wheel);
      f.position.set(...prop.p);
      f.scale.setScalar(prop.s);
      // Upwards, or where the prop looks.
      if (up) f.rotation.x = -Math.PI / 2;
      else f.rotation.y = prop.ry;
      // The nearest wind is its own.
      const wind = course.winds.reduce((a, b) =>
        Math.abs(a.p[2] - prop.p[2]) - a.s[2] <
        Math.abs(b.p[2] - prop.p[2]) - b.s[2]
          ? a
          : b,
      );
      this.group.add(f);
      this.fans.push({ wheel, wind, speed: 0 });
    }
    // Shares of the streaks by the size of each wind.
    this.bits = Array.from({ length: STREAKS }, (_, i) => ({
      wind: course.winds[i % course.winds.length],
      u: Math.random(),
      a: Math.random() - 0.5,
      b: Math.random() - 0.5,
      fast: 0.8 + Math.random() * 0.6,
    }));
  }
  clear() {
    for (const f of this.group.children)
      for (const x of f.children) x.geometry.dispose();
    this.group.clear();
    this.fans = [];
    this.bits = [];
    this.air.count = 0;
  }
  update(dt, tick, course, fx, eye) {
    if (!this.fans.length) return;
    const t = tick / 60;
    for (const f of this.fans) {
      // They spin up a moment before the gust: that is the warning.
      const want = 3 + 24 * Math.max(gust(f.wind, t), gust(f.wind, t + 0.6));
      f.speed += (want - f.speed) * (1 - Math.exp(-dt * 5));
      f.wheel.rotation.z += f.speed * dt;
    }
    let n = 0;
    for (const s of this.bits) {
      const w = s.wind,
        k = gust(w, t);
      if (k < 0.05 || Math.abs(w.p[2] - eye.z) > 45) continue;
      const v = Math.hypot(...w.v),
        lift = w.v[1] > 0,
        axis = lift ? 1 : w.v[0] ? 0 : 2,
        rate = lift ? 7 : v * 1.8;
      s.u = (s.u + (dt * rate * s.fast) / (2 * w.s[axis])) % 1;
      const along = (s.u - 0.5) * 2 * w.s[axis] * Math.sign(w.v[axis]),
        [i, j] = [0, 1, 2].filter((x) => x !== axis),
        p = [0, 0, 0];
      p[axis] = w.p[axis] + along;
      p[i] = w.p[i] + s.a * 1.9 * w.s[i];
      p[j] = w.p[j] + s.b * 1.7 * w.s[j];
      q.setFromUnitVectors(ahead, dir.set(...w.v).normalize());
      const fade = Math.sin(s.u * Math.PI) * k;
      m.compose(at.set(...p), q, size.set(fade, fade, 0.5 + 0.9 * fade));
      this.air.setMatrixAt(n++, m);
    }
    this.air.count = n;
    this.air.instanceMatrix.needsUpdate = true;
  }
}
