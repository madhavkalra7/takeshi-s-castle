// The crown of Crown Chase: over the king's head, or turning above the stage in
// the middle, in a beam of light that can be seen from everywhere.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
function shape() {
  const parts = [
    new THREE.CylinderGeometry(0.27, 0.25, 0.13, 30, 1, true),
    new THREE.TorusGeometry(0.255, 0.03, 8, 30)
      .rotateX(Math.PI / 2)
      .translate(0, -0.065, 0),
  ];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2,
      at = [Math.sin(a) * 0.275, 0.14, Math.cos(a) * 0.275];
    parts.push(
      new THREE.ConeGeometry(0.095, 0.2, 4).rotateY(a).translate(...at),
      new THREE.SphereGeometry(0.038, 10, 8).translate(at[0], 0.265, at[2]),
    );
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}
export class CrownView {
  constructor(scene) {
    this.root = new THREE.Group();
    this.gold = new THREE.Mesh(
      shape(),
      new THREE.MeshStandardMaterial({
        color: 0xffc62e,
        metalness: 0.75,
        roughness: 0.28,
        emissive: 0xb87400,
        emissiveIntensity: 0.55,
        side: THREE.DoubleSide,
      }),
    );
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.5, 9, 24, 1, true).translate(
        0,
        4.5,
        0,
      ),
      new THREE.MeshBasicMaterial({
        color: 0xffd76a,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.root.add(this.gold, this.beam);
    this.root.visible = false;
    this.at = new THREE.Vector3();
    scene.add(this.root);
  }
  clear() {
    this.root.visible = false;
  }
  // king: {x, y, z} or null
  update(dt, course, king, fx) {
    this.time = (this.time || 0) + dt;
    const y = king ? king.y + 2.3 : course.topY + course.stage + 1.25,
      x = king?.x ?? 0,
      z = king?.z ?? 0,
      far = !this.root.visible || Math.hypot(this.at.x - x, this.at.z - z) > 9;
    this.root.visible = true;
    // It flies from one head to the next.
    const k = far ? 1 : 1 - Math.exp(-dt * 16);
    this.at.x += (x - this.at.x) * k;
    this.at.y += (y - this.at.y) * k;
    this.at.z += (z - this.at.z) * k;
    this.root.position.copy(this.at);
    this.gold.rotation.y = this.time * 1.7;
    this.gold.position.y = Math.sin(this.time * 2.6) * 0.06;
    this.gold.scale.setScalar(king ? 1.25 : 1.9);
    this.beam.position.y = king ? 0.2 : -1.2;
    if (Math.random() < 0.25)
      fx.burst({ x: this.at.x, y: this.at.y, z: this.at.z }, 1, 0xffe08a, 1.4);
  }
}
