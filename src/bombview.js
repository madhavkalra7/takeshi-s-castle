// The bombs of Bomb Tag: a round black one over the head of whoever has it, a
// fuse that burns down, and the bang.
import * as THREE from "three";
import { TICK } from "../shared/sim.js";
const m = new THREE.Matrix4(),
  q = new THREE.Quaternion(),
  at = new THREE.Vector3(),
  size = new THREE.Vector3(),
  col = new THREE.Color();
export class BombView {
  constructor(scene) {
    const many = (geo, mat, n) => {
      const x = new THREE.InstancedMesh(geo, mat, n);
      x.frustumCulled = false;
      x.count = 0;
      scene.add(x);
      return x;
    };
    this.balls = many(
      new THREE.SphereGeometry(0.3, 24, 18),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.32,
        metalness: 0.35,
      }),
      4,
    );
    this.caps = many(
      new THREE.CylinderGeometry(0.09, 0.11, 0.12, 14).translate(0, 0.32, 0),
      new THREE.MeshStandardMaterial({ color: 0xb9a27a, roughness: 0.6 }),
      4,
    );
    // A ring on the floor, so that it is clear from afar who to run from.
    this.rings = many(
      new THREE.RingGeometry(0.62, 0.78, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xff3b1f,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      }),
      4,
    );
    this.flashes = many(
      new THREE.SphereGeometry(1, 20, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffc56b,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
      4,
    );
    this.bangs = [];
    this.beep = 0;
  }
  clear() {
    for (const x of [this.balls, this.caps, this.rings, this.flashes])
      x.count = 0;
    this.bangs = [];
  }
  bang(p, fx, audio, own) {
    this.bangs.push({ x: p.x, y: p.y + 1.2, z: p.z, t: 0 });
    const o = { x: p.x, y: p.y + 1.1, z: p.z };
    fx.burst(o, 60, 0xffa03a, 13);
    fx.burst(o, 40, 0xffe08a, 9);
    fx.burst(o, 30, 0x3a3532, 8);
    fx.dust(p, 24, 0x6d6a66);
    audio.play("cannon", own ? 2 : 3, 0.7, own ? null : o);
    audio.play("slam01", 1, 0.6, own ? null : o);
  }
  // holders: [{x, y, z, me}]; state: [lit, off] in ticks.
  update(dt, tick, state, holders, fx, audio) {
    const [lit, off] = state || [0, 0],
      left = off ? Math.max(0, (off - tick) / TICK) : 0,
      hot = off ? 1 - left / Math.max(1, (off - lit) / TICK) : 0,
      // It throbs, and faster towards the end.
      rate = 1.2 + hot * hot * 7;
    this.phase = ((this.phase || 0) + dt * rate) % 1;
    const throb = Math.pow(1 - this.phase, 3),
      n = Math.min(4, holders.length);
    for (let i = 0; i < n; i++) {
      const h = holders[i],
        y = h.y + 2.35 + Math.sin(tick * 0.09 + i) * 0.04;
      q.setFromAxisAngle(
        at.set(0.3, 0.2, 1).normalize(),
        Math.sin(tick * 0.07) * 0.2,
      );
      at.set(h.x, y, h.z);
      size.setScalar(1 + throb * (0.08 + hot * 0.2));
      m.compose(at, q, size);
      this.balls.setMatrixAt(i, m);
      this.caps.setMatrixAt(i, m);
      this.balls.setColorAt(
        i,
        col.setRGB(
          0.03 + throb * (0.2 + hot * 0.9),
          0.03 + throb * 0.05,
          0.035,
        ),
      );
      this.rings.setMatrixAt(
        i,
        m
          .makeScale(1 + throb * 0.25, 1, 1 + throb * 0.25)
          .setPosition(h.x, h.y + 0.04, h.z),
      );
      if (Math.random() < 0.5)
        fx.burst({ x: h.x, y: y + 0.42, z: h.z }, 1, 0xffd76a, 1.6);
    }
    for (const x of [this.balls, this.caps, this.rings]) {
      x.count = n;
      x.instanceMatrix.needsUpdate = true;
    }
    if (this.balls.instanceColor) this.balls.instanceColor.needsUpdate = true;
    // One tick of the clock for each throb; loud only for whoever holds it.
    if (n && left > 0 && this.phase < this.was)
      audio.play(
        "click",
        holders.some((h) => h.me) ? 0.55 : 0.16,
        0.8 + hot * 0.9,
      );
    this.was = this.phase;
    this.bangs = this.bangs.filter((b) => (b.t += dt) < 0.4);
    this.bangs
      .slice(0, 4)
      .forEach((b, i) =>
        this.flashes.setMatrixAt(
          i,
          m
            .makeScale(...[0, 0, 0].map(() => 0.5 + b.t * 8))
            .setPosition(b.x, b.y, b.z),
        ),
      );
    this.flashes.count = Math.min(4, this.bangs.length);
    this.flashes.material.opacity = 0.6 * (1 - (this.bangs[0]?.t || 0) / 0.4);
    this.flashes.instanceMatrix.needsUpdate = true;
    return left;
  }
}
