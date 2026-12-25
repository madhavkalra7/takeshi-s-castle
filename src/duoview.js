// The pressure plates of Two's Company: they sink and light up while somebody
// stands on them, and a line on the floor leads to what they open.
import * as THREE from "three";
const OFF = new THREE.Color(0xf2b632),
  ON = new THREE.Color(0x3fe0a0);
export class DuoView {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.plates = [];
  }
  clear() {
    for (const o of this.group.children)
      (o.geometry.dispose(), o.material.dispose());
    this.group.clear();
    this.plates = [];
  }
  build(course) {
    this.clear();
    for (const q of course.plates || []) {
      const [x, y, z] = q.p,
        add = (g, m) => {
          const o = new THREE.Mesh(g, m);
          this.group.add(o);
          return o;
        },
        rim = add(
          new THREE.CylinderGeometry(q.r + 0.12, q.r + 0.18, 0.06, 32),
          new THREE.MeshLambertMaterial({ color: 0x2b3a40 }),
        ),
        top = add(
          new THREE.CylinderGeometry(q.r, q.r, 0.1, 32),
          new THREE.MeshLambertMaterial({
            color: OFF,
            emissive: OFF,
            emissiveIntensity: 0.25,
          }),
        ),
        beam = add(
          new THREE.CylinderGeometry(q.r * 0.9, q.r, 2.4, 24, 1, true),
          new THREE.MeshBasicMaterial({
            color: OFF,
            transparent: true,
            opacity: 0.14,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
      rim.position.set(x, y + 0.03, z);
      top.position.set(x, y + 0.08, z);
      top.receiveShadow = true;
      beam.position.set(x, y + 1.2, z);
      this.plates.push({ q, top, beam, k: 0 });
    }
  }
  // bodies: everybody on the course. -> did something open just now?
  update(dt, bodies, world, tick) {
    let news = false;
    for (const e of this.plates) {
      const [x, y, z] = e.q.p,
        down = bodies.some(
          (p) =>
            !(p.down > 0) &&
            Math.hypot(p.x - x, p.z - z) < e.q.r &&
            Math.abs(p.y - y) < 0.8,
        );
      e.k += ((down ? 1 : 0) - e.k) * (1 - Math.exp(-dt * 12));
      e.top.position.y = y + 0.08 - e.k * 0.06;
      e.top.material.color.copy(OFF).lerp(ON, e.k);
      e.top.material.emissive.copy(e.top.material.color);
      e.top.material.emissiveIntensity = 0.25 + e.k * 0.6;
      e.beam.material.color.copy(e.top.material.color);
      e.beam.material.opacity = 0.14 + e.k * 0.2;
      if (down && !e.was) news = true;
      e.was = down;
    }
    return news;
  }
}
