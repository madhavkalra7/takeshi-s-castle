import * as THREE from "three";
const soft = (hard) => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d"),
    g = x.createRadialGradient(32, 32, 0, 32, 32, 31);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(hard, "rgba(255,255,255,.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};
const MAX = 640;
// One pooled point cloud covers spray, dust and cannon smoke.
export class Fx {
  constructor(scene) {
    this.p = Array.from({ length: MAX }, () => ({ l: 0 }));
    this.i = 0;
    const g = (this.g = new THREE.BufferGeometry());
    for (const [k, n] of [
      ["position", 3],
      ["aC", 4],
      ["aS", 1],
    ])
      g.setAttribute(
        k,
        new THREE.BufferAttribute(new Float32Array(MAX * n), n).setUsage(
          THREE.DynamicDrawUsage,
        ),
      );
    const m = new THREE.ShaderMaterial({
      uniforms: { t: { value: soft(0.35) }, h: { value: 800 } },
      transparent: true,
      depthWrite: false,
      vertexShader:
        "attribute vec4 aC;attribute float aS;varying vec4 c;uniform float h;void main(){c=aC;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(220.,aS*h/max(.3,-m.z));}",
      fragmentShader:
        "varying vec4 c;uniform sampler2D t;void main(){gl_FragColor=vec4(c.rgb,c.a*texture2D(t,gl_PointCoord).a);if(gl_FragColor.a<.004)discard;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    const rg = new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: 8 }, () => {
      const o = new THREE.Mesh(
        rg,
        new THREE.MeshBasicMaterial({
          color: 0xe8f4f5,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      o.visible = false;
      scene.add(o);
      return o;
    });
    this.ri = 0;
    this.col = new THREE.Color();
    this.seen = new Set();
  }
  reset(course) {
    this.seen = new Set();
    this.shots = course.parts
      .filter((p) => p.motion?.k === "shot")
      .map((p) => ({ p, on: true }));
    this.rollers = course.parts
      .filter((p) => p.motion?.k === "path")
      .map((p) => ({ p, y: 0, on: false }));
    this.rams = course.parts
      .filter((p) => p.motion?.k === "ram")
      .map((p) => ({ p, out: false }));
    for (const q of this.p) q.l = 0;
  }
  emit(x, y, z, vx, vy, vz, size, life, color, grow = 0, grav = 0, a = 0.5) {
    const q = this.p[(this.i = (this.i + 1) % MAX)];
    Object.assign(q, {
      x,
      y,
      z,
      vx,
      vy,
      vz,
      s: size,
      l: life,
      L: life,
      grow,
      grav,
      a,
      c: this.col.set(color).toArray(),
    });
  }
  // y is the water's surface, which High Tide lifts.
  splash(x, z, y = 0) {
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * 6.28,
        r = Math.random(),
        s = 0.6 + r * 2.3;
      this.emit(
        x + Math.cos(a) * 0.3,
        y + 0.1,
        z + Math.sin(a) * 0.3,
        Math.cos(a) * s,
        2.5 + Math.random() * 5.2 * (1.15 - r * 0.6),
        Math.sin(a) * s,
        0.09 + Math.random() * 0.24,
        0.8 + Math.random() * 0.6,
        this.powder ? this.palette[i % this.palette.length] : 0xeaf5f6,
        this.powder ? 0.7 : 0.35,
        this.powder ? 7 : 12,
        this.powder ? 0.8 : 0.62,
      );
    }
    for (let k = 0; k < 2; k++) {
      const o = this.rings[(this.ri = (this.ri + 1) % 8)];
      o.position.set(x, y + 0.05 + k * 0.01, z);
      o.userData.t = -k * 0.22;
      o.visible = true;
    }
  }
  dust(p, n, color = 0xb9a98e) {
    for (let i = 0; i < n; i++)
      this.emit(
        p.x + (Math.random() - 0.5) * 0.4,
        p.y + 0.08,
        p.z + (Math.random() - 0.5) * 0.4,
        (Math.random() - 0.5) * 1.3,
        0.3 + Math.random() * 0.7,
        (Math.random() - 0.5) * 1.3,
        0.16,
        0.5 + Math.random() * 0.4,
        color,
        0.7,
        0,
        n > 3 ? 0.24 : 0.1,
      );
  }
  confetti(x, y, z, n = 90) {
    const C = this.palette || [
      0xe8462f, 0xf2b632, 0x22a39a, 0xf4efe2, 0x3b7bd4,
    ];
    for (let i = 0; i < n; i++)
      this.emit(
        x + (Math.random() - 0.5) * 9,
        y + Math.random() * 1.5,
        z + (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 5,
        2 + Math.random() * 5,
        (Math.random() - 0.5) * 5,
        0.09 + Math.random() * 0.08,
        2.2 + Math.random() * 1.6,
        C[i % 5],
        0,
        3.4,
        1,
      );
  }
  // A rocket that has just gone off.
  firework(x, y, z, size = 1) {
    const C = this.palette || [0xffd257, 0xff6b9d, 0x4bc3ff],
      a = C[Math.floor(Math.random() * C.length)],
      b = C[Math.floor(Math.random() * C.length)];
    for (let i = 0; i < 64; i++) {
      const u = Math.random() * 2 - 1,
        t = Math.random() * 6.283,
        r = Math.sqrt(1 - u * u),
        v = (7 + Math.random() * 1.6) * size;
      this.emit(
        x,
        y,
        z,
        Math.cos(t) * r * v,
        u * v + 1.5,
        Math.sin(t) * r * v,
        (0.3 + Math.random() * 0.25) * size,
        1.3 + Math.random() * 0.9,
        i % 3 ? a : b,
        0,
        3.2,
        1,
      );
    }
  }
  burst(o, n, color, speed = 4) {
    for (let i = 0; i < n; i++)
      this.emit(
        o.x,
        o.y,
        o.z,
        (Math.random() - 0.5) * speed,
        Math.random() * speed * 0.8,
        (Math.random() - 0.5) * speed,
        0.08 + Math.random() * 0.12,
        0.5 + Math.random() * 0.5,
        color,
        0,
        9,
        0.9,
      );
  }
  hazards(world, tick, audio, eye) {
    if (tick === this.lastTick) return;
    this.lastTick = tick;
    this.rolling(world, tick, audio, eye);
    for (const s of this.shots || []) {
      const o = world.poseAt(s.p, tick);
      if (o.on && !s.on) {
        const v = s.p.motion.v,
          l = Math.hypot(v[0], v[2]);
        for (let i = 0; i < 9; i++)
          this.emit(
            o.x,
            o.y,
            o.z,
            (v[0] / l) * Math.random() * 5 + (Math.random() - 0.5),
            0.4 + Math.random(),
            (v[2] / l) * Math.random() * 5 + (Math.random() - 0.5),
            0.5,
            1 + Math.random() * 0.8,
            0xd9d6d0,
            1.6,
            0,
            0.42,
          );
        audio.play("cannon", 2.4, 0.85, { x: o.x, y: o.y, z: o.z });
      }
      if (!o.on && s.on && s.last) {
        if (s.p.motion.stop) {
          this.burst(s.last, 14, 0xb98a55, 6);
          this.dust(s.last, 6);
          audio.play("slam02", 0.9, 1.2, s.last);
        } else if (s.last.y < 2) this.splash(s.last.x, s.last.z);
      }
      s.on = o.on;
      if (o.on) s.last = { x: o.x, y: o.y, z: o.z };
    }
  }
  // Dust under rolling rocks, spray where they drop into the lake, ram thumps.
  rolling(world, tick, audio, eye) {
    for (const s of this.rollers || []) {
      const o = world.poseAt(s.p, tick);
      if (Math.abs(o.z - eye.z) > 45) {
        s.on = o.on;
        s.y = o.y;
        continue;
      }
      if (o.on && s.on && s.y > 0 && o.y <= 0) {
        this.splash(o.x, o.z);
        audio.any(["splash1", "splash2", "splash3"], 1, 0.75, o);
      } else if (
        o.on &&
        o.y > 2 &&
        s.p.mat === "boulder" &&
        (tick + s.p.id * 3) % 7 === 0
      )
        this.dust({ x: o.x, y: o.y - s.p.r, z: o.z }, 2, 0xb59a78);
      s.y = o.y;
      s.on = o.on;
    }
    for (const s of this.rams || []) {
      const m = s.p.motion,
        k = ((((tick / 60 / m.per + m.ph) % 1) + 1) % 1) * m.per,
        out = k > 0.45 && k < 0.95;
      if (out && !s.out && Math.abs(s.p.p[2] - eye.z) < 28) {
        audio.play("thud", 1, 0.8, { x: s.p.p[0], y: s.p.p[1], z: s.p.p[2] });
        this.dust({ x: s.p.p[0], y: s.p.p[1], z: s.p.p[2] }, 5, 0xe8eef0);
      }
      s.out = out;
    }
  }
  update(dt, camera) {
    const P = this.g.attributes.position.array,
      C = this.g.attributes.aC.array,
      S = this.g.attributes.aS.array;
    this.points.material.uniforms.h.value =
      (innerHeight * 0.83 * (window.__hl?.renderer.getPixelRatio() || 1)) /
      Math.tan((camera.fov * Math.PI) / 360) /
      1.2;
    for (let i = 0; i < MAX; i++) {
      const q = this.p[i];
      if (q.l <= 0) {
        S[i] = C[i * 4 + 3] = 0;
        continue;
      }
      q.l -= dt;
      q.vy -= q.grav * dt;
      const d = Math.exp(-dt * (q.grav ? 0.4 : 2));
      q.vx *= d;
      q.vz *= d;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      q.s += q.grow * dt;
      P[i * 3] = q.x;
      P[i * 3 + 1] = q.y;
      P[i * 3 + 2] = q.z;
      C.set(q.c, i * 4);
      C[i * 4 + 3] = q.a * Math.max(0, q.l / q.L);
      S[i] = q.s;
    }
    for (const k of ["position", "aC", "aS"])
      this.g.attributes[k].needsUpdate = true;
    for (const o of this.rings) {
      if (!o.visible) continue;
      const t = (o.userData.t += dt);
      o.scale.setScalar(Math.max(0.01, 0.4 + t * 2.6));
      o.material.opacity = t < 0 ? 0 : Math.max(0, 0.4 - t * 0.28);
      if (t > 1.5) o.visible = false;
    }
  }
}
