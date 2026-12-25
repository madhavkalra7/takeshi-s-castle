// The Grinder: a boiler with a face. It follows whoever hits it with its eyes,
// shakes at every knock, smokes more and more, and falls apart in the end.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BUTTONS, buttonAt } from "../shared/boss.js";
const paint = (g, hex) => {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute("uv");
  const c = new THREE.Color(hex),
    a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
};
export class BossView {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
  }
  make() {
    const cyl = (r0, r1, h, y, hex, n = 40) =>
        paint(new THREE.CylinderGeometry(r0, r1, h, n).translate(0, y, 0), hex),
      parts = [
        cyl(2.5, 2.75, 0.5, 0.25, 0x2d3438),
        cyl(2.18, 2.3, 3.4, 2.1, 0xb5402a),
        cyl(2.34, 2.34, 0.28, 1.15, 0x3a4348),
        cyl(2.34, 2.34, 0.28, 3.55, 0x3a4348),
        paint(
          new THREE.SphereGeometry(2.2, 40, 16, 0, 7, 0, Math.PI / 2)
            .scale(1, 0.62, 1)
            .translate(0, 3.7, 0),
          0xb5402a,
        ),
        cyl(0.42, 0.5, 1.5, 5.4, 0x3a4348, 20),
        cyl(0.62, 0.62, 0.24, 6.15, 0x2d3438, 20),
      ];
    // Rivets.
    for (const y of [1.15, 3.55])
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        parts.push(
          paint(
            new THREE.SphereGeometry(0.07, 8, 6).translate(
              Math.sin(a) * 2.36,
              y,
              Math.cos(a) * 2.36,
            ),
            0x9aa5a8,
          ),
        );
      }
    this.body = new THREE.Mesh(
      mergeGeometries(parts),
      new THREE.MeshLambertMaterial({ vertexColors: true }),
    );
    this.body.castShadow = true;
    // The face turns on its own.
    this.face = new THREE.Group();
    const white = new THREE.MeshBasicMaterial({ color: 0xfff3c9 }),
      black = new THREE.MeshBasicMaterial({ color: 0x14181a });
    this.eyes = [-1, 1].map((s) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), white),
        dot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), black),
        lid = new THREE.Mesh(
          new THREE.BoxGeometry(1.05, 0.3, 0.3),
          new THREE.MeshLambertMaterial({ color: 0x2d3438 }),
        );
      eye.position.set(s * 0.72, 3, 2.06);
      dot.position.set(0, 0, 0.32);
      lid.position.set(s * 0.74, 3.42, 2.22);
      lid.rotation.z = s * 0.35;
      eye.add(dot);
      this.face.add(eye, lid);
      return { eye, lid, s };
    });
    this.mouth = new THREE.Mesh(
      paint(new THREE.BoxGeometry(1.7, 0.5, 0.3), 0x14181a),
      new THREE.MeshLambertMaterial({ vertexColors: true }),
    );
    this.mouth.position.set(0, 2, 2.14);
    for (let i = 0; i < 5; i++) {
      const tooth = new THREE.Mesh(
        new THREE.ConeGeometry(0.15, 0.36, 4),
        white,
      );
      tooth.position.set(-0.68 + i * 0.34, i % 2 ? -0.1 : 0.1, 0.16);
      tooth.rotation.x = i % 2 ? 0 : Math.PI;
      this.mouth.add(tooth);
    }
    this.face.add(this.mouth);
    this.buttons = Array.from({ length: BUTTONS }, (_, i) => {
      const [x, z] = buttonAt(i),
        g = new THREE.Group(),
        post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.34, 0.4, 0.75, 18).translate(0, 0.37, 0),
          new THREE.MeshLambertMaterial({ color: 0x39464b }),
        ),
        cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.36, 20, 10, 0, 7, 0, Math.PI / 2),
          new THREE.MeshLambertMaterial({
            color: 0x5b2a20,
            emissive: 0x000000,
          }),
        ),
        beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.42, 5, 18, 1, true).translate(
            0,
            2.5,
            0,
          ),
          new THREE.MeshBasicMaterial({
            color: 0x57ffb0,
            transparent: true,
            opacity: 0.3,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        );
      cap.position.y = 0.72;
      beam.position.y = 0.9;
      g.position.set(x * 0.93, 0, z * 0.93);
      g.add(post, cap, beam);
      return { g, cap, beam, k: 0 };
    });
    this.group.add(this.body, this.face, ...this.buttons.map((b) => b.g));
  }
  clear() {
    this.group.visible = false;
    this.shake = this.dead = this.time = 0;
    this.look = 0;
  }
  start(course) {
    if (!this.body) this.make();
    this.clear();
    this.group.visible = true;
    this.group.position.set(0, course.topY, 0);
  }
  // Somebody has hit it: {x, z} is where they stand.
  hit(p) {
    this.shake = 1;
    if (p) this.look = Math.atan2(p.x, p.z);
  }
  // state: [hp, max, mask]
  update(dt, state, { fx, audio }) {
    if (!this.group.visible) return;
    const [hp = 1, max = 1, mask = 0] = state || [],
      left = hp / max;
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 3);
    const mad = 1 - left,
      jolt = this.shake * 0.16 + (this.dead ? 0.1 : 0);
    this.body.position.set(
      (Math.random() - 0.5) * jolt,
      Math.abs(Math.sin(this.time * (5 + mad * 9))) * 0.05 * (0.4 + mad),
      (Math.random() - 0.5) * jolt,
    );
    this.face.position.copy(this.body.position);
    const turn = Math.atan2(
      Math.sin(this.look - this.face.rotation.y),
      Math.cos(this.look - this.face.rotation.y),
    );
    this.face.rotation.y += turn * (1 - Math.exp(-dt * 5));
    // Idle, it looks around.
    if (this.shake <= 0) this.look += dt * 0.35;
    this.mouth.scale.y = 1 + this.shake * 1.3 + Math.sin(this.time * 7) * 0.12;
    for (const e of this.eyes) {
      e.eye.scale.setScalar(1 + this.shake * 0.35);
      e.lid.rotation.z = e.s * (0.2 + mad * 0.4);
    }
    this.buttons.forEach((b, i) => {
      const on = !this.dead && mask & (1 << i) ? 1 : 0;
      b.k += (on - b.k) * (1 - Math.exp(-dt * 14));
      const pulse = 0.75 + Math.sin(this.time * 9) * 0.25;
      b.cap.material.color.setRGB(
        0.36 - b.k * 0.2,
        0.16 + b.k * 0.8,
        0.12 + b.k * 0.5,
      );
      b.cap.material.emissive.setRGB(
        0.1 * b.k,
        0.9 * b.k * pulse,
        0.5 * b.k * pulse,
      );
      b.cap.position.y = 0.6 + b.k * 0.14;
      b.beam.visible = b.k > 0.02;
      b.beam.material.opacity = 0.32 * b.k * pulse;
    });
    const top = { x: 0, y: this.group.position.y + 6.4, z: 0 };
    if (Math.random() < dt * (2 + mad * 16))
      fx.emit(
        top.x,
        top.y,
        top.z,
        (Math.random() - 0.5) * 0.8,
        1.6 + Math.random(),
        (Math.random() - 0.5) * 0.8,
        0.5,
        1.8,
        left < 0.35 ? 0x3a3a3a : 0xb9bcbd,
        1.1,
        -0.3,
        0.35,
      );
    if (hp <= 0 && !this.dead) {
      this.dead = 0.001;
      this.look = 0;
    }
    if (this.dead) {
      this.dead += dt;
      if (this.dead < 2.4 && Math.random() < dt * 9) {
        const a = Math.random() * 7,
          p = {
            x: Math.sin(a) * 2.2,
            y: this.group.position.y + 1 + Math.random() * 4,
            z: Math.cos(a) * 2.2,
          };
        fx.burst(p, 26, Math.random() < 0.5 ? 0xffb347 : 0xff6a2a, 8);
        audio.any(["slam01", "slam02", "cannon"], 0.7, 0.8);
      }
      // It sinks into its own deck.
      this.group.position.y -= dt * 0.5;
      this.group.rotation.z = Math.min(0.22, this.dead * 0.07);
    } else this.group.rotation.z = 0;
  }
}
