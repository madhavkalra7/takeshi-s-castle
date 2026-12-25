import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { model, json, progress } from "./assets.js";
import { Outfit } from "./outfits.js";
import { file } from "./files.js";

export const AVATARS = [
  "Sports_Male_04",
  "Sports_Female_02",
  "Male_Adult_06",
  "Female_Adult_12",
  "Male_Adult_01",
  "Female_Adult_03",
  "Male_Adult_04",
  "Female_Adult_17",
  "Male_Adult_17",
  "Construction_Female_01",
  "Male_Adult_16",
  "Female_Adult_08",
  "Sports_Male_02",
  "Male_Adult_10",
  "Construction_Male_07",
];
const BONES = [
  "Pelvis",
  "Spine",
  "Spine1",
  "Spine2",
  "Neck",
  "Head",
  ...["L", "R"].flatMap((s) =>
    [
      "Clavicle",
      "UpperArm",
      "Forearm",
      "Hand",
      "Thigh",
      "Calf",
      "Foot",
      "Toe0",
    ].map((b) => `${s}_${b}`),
  ),
].map((b) => "Bip01_" + b);
const N = BONES.length,
  UPPER = BONES.map((b) =>
    /Clavicle|UpperArm|Forearm|Hand/.test(b)
      ? 1
      : /Spine[12]|Neck|Head/.test(b)
        ? 0.4
        : 0,
  );
const sets = {};
// One set for everybody, also when twelve people load at the same time.
const clips = (sex) =>
  (sets[sex] ||= readClips(sex).catch((e) => {
    sets[sex] = null;
    throw e;
  }));
async function readClips(sex) {
  const raw = await json(`anim/${sex}.json`),
    out = {};
  for (const [name, c] of Object.entries(raw.clips)) {
    const q = new Float32Array(c.n * N * 4),
      p = new Float32Array(c.pos);
    BONES.forEach((b, i) => {
      const s = c.q[b];
      for (let f = 0; f < c.n; f++)
        for (let k = 0; k < 4; k++)
          q[(f * N + i) * 4 + k] = s ? s[f * 4 + k] / 32767 : k === 3 ? 1 : 0;
    });
    out[name] = { d: c.d, n: c.n, q, p, speed: c.speed };
  }
  return out;
}
// The dances come later, when nothing else is waiting for the network, or at once when
// somebody wants to dance.
const DANCES = ["groove", "cool", "silly", "fierce"],
  coming = {};
const quiet = async () => {
  do await new Promise((ok) => setTimeout(ok, 700));
  while (progress.done < progress.total);
};
async function dances(sex, now) {
  if (!now) await quiet();
  return (coming[sex] ||= (async () => {
    const out = await clips(sex);
    try {
      const raw = await (await fetch(file(`anim/${sex}_dance.json`))).json();
      for (const [name, c] of Object.entries(raw.clips))
        out[name] = {
          d: c.d,
          n: c.n,
          p: unpack(c.p, 1e4),
          q: unpack(c.q, 32767),
        };
    } catch {
      // Better a cheer than nothing; the next dance tries again.
      for (const name of DANCES) out[name] ??= out.cheer;
      coming[sex] = null;
    }
  })());
}
const unpack = (text, k) =>
  Float32Array.from(
    new Int16Array(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer),
    (v) => v / k,
  );
const flat = new Map();
function matted(m) {
  if (!flat.has(m))
    flat.set(
      m,
      new THREE.MeshLambertMaterial({
        name: m.name,
        map: m.map,
        color: m.color,
        side: m.side,
        alphaTest: m.alphaTest,
      }),
    );
  return flat.get(m);
}
const buf = new Float32Array(N * 4),
  pos = new Float32Array(3);
let total = 0;
function begin() {
  total = 0;
}
// Accumulate a clip at normalised phase u with weight w (optionally masked).
function add(clip, u, w, mask) {
  if (w < 0.004) return;
  total += w;
  const k = total <= w + 1e-6 ? 1 : w / total;
  const f = (((u % 1) + 1) % 1) * (clip.n - 1),
    a = Math.floor(f),
    t = f - a,
    b = Math.min(clip.n - 1, a + 1),
    q = clip.q;
  for (let i = 0; i < N; i++) {
    const kk = mask ? mask[i] * w : k;
    if (kk <= 0) continue;
    const A = (a * N + i) * 4,
      B = (b * N + i) * 4,
      o = i * 4;
    const s1 =
      q[A] * q[B] +
        q[A + 1] * q[B + 1] +
        q[A + 2] * q[B + 2] +
        q[A + 3] * q[B + 3] <
      0
        ? -1
        : 1;
    const x = q[A] + (q[B] * s1 - q[A]) * t,
      y = q[A + 1] + (q[B + 1] * s1 - q[A + 1]) * t,
      z = q[A + 2] + (q[B + 2] * s1 - q[A + 2]) * t,
      v = q[A + 3] + (q[B + 3] * s1 - q[A + 3]) * t;
    if (kk === 1) {
      buf[o] = x;
      buf[o + 1] = y;
      buf[o + 2] = z;
      buf[o + 3] = v;
    } else {
      const s =
        buf[o] * x + buf[o + 1] * y + buf[o + 2] * z + buf[o + 3] * v < 0
          ? -1
          : 1;
      buf[o] += (x * s - buf[o]) * kk;
      buf[o + 1] += (y * s - buf[o + 1]) * kk;
      buf[o + 2] += (z * s - buf[o + 2]) * kk;
      buf[o + 3] += (v * s - buf[o + 3]) * kk;
    }
  }
  if (!mask)
    for (let i = 0; i < 3; i++) {
      const v = clip.p[a * 3 + i] + (clip.p[b * 3 + i] - clip.p[a * 3 + i]) * t;
      pos[i] = k === 1 ? v : pos[i] + (v - pos[i]) * k;
    }
  if (mask) total -= w;
}
const shadowTex = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d"),
    g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, "rgba(0,0,0,.62)");
  g.addColorStop(0.5, "rgba(0,0,0,.3)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};
let blobMat, blobGeo;
const THIGH = BONES.indexOf("Bip01_R_Thigh"),
  AXIS = new THREE.Vector3(0, 0, 1),
  TURN = new THREE.Quaternion();
const ease = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));

export class Person {
  constructor(scene, avatar) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.phase = Math.random();
    this.time = Math.random() * 9;
    this.w = { move: 0, run: 0, air: 0, dive: 0, stun: 0, act: 0 };
    this.spin = 0;
    this.hurt = this.lean = 0;
    this.act = this.last = null;
    blobMat ||= new THREE.MeshBasicMaterial({
      map: shadowTex(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    blobGeo ||= new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2);
    this.blob = new THREE.Mesh(blobGeo, blobMat);
    scene.add(this.root, this.blob);
    this.avatar = avatar;
    this.outfit = new Outfit(avatar, AVATARS[avatar], this.tilt);
    this.head = this.outfit.crown;
  }
  // look: { colour, hat } from the catalog; a team (0 or 1) replaces the colour.
  dress(look, team = null) {
    this.outfit.dress(look, team);
  }
  // Something that stands on the head instead of the hat, or null.
  topper(object) {
    this.outfit.topper(object);
  }
  async load(level, shadows, matte) {
    const name = AVATARS[this.avatar],
      sex = /Female/.test(name) ? "f" : "m";
    this.outfit.plan(level, matte, shadows);
    const [g, c] = await Promise.all([
      model(`chars/${name}.${level}.glb`),
      clips(sex),
      this.outfit.ready(),
    ]);
    // They may have been told what to wear in the meantime.
    await this.outfit.ready();
    if (this.dead) return this;
    this.clips = c;
    this.lit = shadows;
    if (this.body) this.tilt.remove(this.body);
    this.body = clone(g.scene);
    this.body.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = shadows;
        o.receiveShadow = shadows;
        o.frustumCulled = false;
        if (matte) o.material = matted(o.material);
        else if (/opacity/.test(o.material.name)) {
          // Hair cards: fuller tufts, and no shine like plastic.
          o.material.alphaTest = 0.2;
          o.material.roughness = 1;
        }
        o.material.defines = { ...o.material.defines, RIM: "" };
      }
    });
    this.tilt.add(this.body);
    this.outfit.wear(this.body, g.scene);
    this.sex = sex;
    dances(sex, this.act && !c[this.act.name]);
    this.bones = BONES.map((b) => this.body.getObjectByName(b));
    this.armsUp = armsFrame(c.cheer, this.bones, this.body);
    return this;
  }
  play(name, loop = false) {
    if (this.act?.name === name) {
      if (loop) this.act.loop = true;
      return;
    }
    // What they were doing fades out under what comes next.
    if (this.act && this.w.act > 0.01)
      this.last = { ...this.act, w: this.w.act };
    this.w.act = 0;
    this.act = name ? { name, t: 0, loop } : null;
    if (name && this.clips && (!this.clips[name] || !coming[this.sex]))
      if (DANCES.includes(name)) dances(this.sex, true);
  }
  // s: {speed, air, vy, dive, stun, back}
  update(dt, s) {
    if (!this.bones) return;
    const C = this.clips,
      w = this.w;
    this.time += dt;
    const moving = !s.air && s.speed > 0.4;
    w.move = ease(w.move, moving ? 1 : 0, 12, dt);
    w.run = ease(
      w.run,
      Math.max(0, Math.min(1, (s.speed - 1.6) / 2.6)),
      10,
      dt,
    );
    w.air = ease(w.air, s.air && !s.dive && !s.stun ? 1 : 0, 11, dt);
    w.dive = ease(w.dive, s.dive ? 1 : 0, 14, dt);
    w.stun = ease(w.stun, s.stun ? 1 : 0, 13, dt);
    const loco = w.run > 0.5 ? C.run : C.walk;
    const v =
      w.run > 0.5
        ? Math.max(3, s.speed) / C.run.speed
        : Math.max(0.6, s.speed) / C.walk.speed;
    this.phase =
      (this.phase + (s.air ? dt * 0.35 : (dt / loco.d) * Math.min(1.5, v))) % 1;
    begin();
    add(C.idle, this.time / C.idle.d, Math.max(0.001, 1 - w.move));
    add(C.walk, this.phase, w.move * (1 - w.run));
    add(C.run, this.phase, w.move * w.run);
    if (this.last) {
      const l = this.last,
        c = C[l.name];
      l.t += dt;
      l.w = ease(l.w, 0, this.act ? 5 : 8, dt);
      if (c && l.w > 0.01) blend(c, l.t / c.d, l.w);
      else this.last = null;
    }
    // A dance that is still on its way starts when it arrives.
    if (this.act && C[this.act.name]) {
      const c = C[this.act.name];
      this.act.t += dt;
      const end = !this.act.loop && this.act.t > c.d;
      w.act = ease(w.act, end || moving || s.air ? 0 : 1, 8, dt);
      // A looping cheer waits for the finisher to stop running.
      if (w.act > 0.01) blend(c, this.act.t / c.d, w.act);
      if ((end || (moving && !this.act.loop)) && w.act < 0.02) this.act = null;
    }
    if (w.air > 0.01) {
      // Leap: a stretched mid-stride with the arms out for balance.
      blend(C.run, 0.12 + this.phase * 0.12, w.air * 0.92);
      add(C.cheer, this.armsUp, w.air * (s.vy < -2 ? 0.75 : 0.35), UPPER);
    }
    if (w.dive > 0.01) {
      blend(C.idle, 0, w.dive);
      add(C.cheer, this.armsUp, w.dive, UPPER);
    }
    if (w.stun > 0.01) {
      blend(C.crouch, 0.2, w.stun * 0.55);
      add(
        C.cheer,
        this.armsUp + Math.sin(this.time * 9) * 0.03,
        w.stun * 0.7,
        UPPER,
      );
    }
    for (let i = 0; i < N; i++)
      this.bones[i]?.quaternion
        .set(buf[i * 4], buf[i * 4 + 1], buf[i * 4 + 2], buf[i * 4 + 3])
        .normalize();
    this.bones[0].position.set(pos[0], pos[1], pos[2]);
    if (this.kickT > 0) this.swing(dt);
    // Only a real blow sends people head over heels. After a door, a shove or a
    // tackle they stagger, away from what hit them.
    if (s.stun && !this.hurt) this.hurt = s.speed > 7.5 ? 2 : 1;
    else if (!s.stun) this.hurt = 0;
    if (this.hurt) {
      this.lean = this.hurt === 2 ? 0 : s.back ? -1 : 1;
      this.heavy = this.hurt === 2;
    }
    if (this.hurt === 2) this.spin += dt * 9.5;
    else
      this.spin = ease(
        this.spin > Math.PI ? this.spin - Math.PI * 2 : this.spin,
        0,
        12,
        dt,
      );
    const pitch =
      w.dive * 1.35 +
      (this.hurt === 2
        ? -this.spin
        : this.spin * -1 * Math.min(1, w.stun + 0.4)) +
      this.lean * w.stun * 0.3 +
      w.move * w.run * 0.05;
    this.tilt.rotation.x = pitch;
    // Rotate around the hips rather than the feet.
    const h =
      0.9 *
      Math.max(
        w.dive * 0.75,
        // Whoever staggers keeps their feet on the floor.
        this.heavy ? w.stun : 0,
      );
    this.tilt.position.set(
      0,
      h * (1 - Math.cos(pitch)) - w.dive * 0.45,
      -h * Math.sin(pitch),
    );
  }
  // A kick with the right leg, on top of whatever the body is doing.
  swing(dt) {
    const k = 1 - this.kickT / 0.34,
      thigh = this.bones[THIGH],
      calf = this.bones[THIGH + 1];
    this.kickT -= dt;
    if (!thigh || !calf) return;
    // Back a little, through the ball, and down again.
    const a =
        k < 0.25
          ? -0.5 * Math.sin((k / 0.25) * Math.PI * 0.5)
          : -0.5 +
            1.75 * Math.sin(Math.min(1, (k - 0.25) / 0.35) * Math.PI * 0.5),
      w = Math.min(1, k * 6, (1 - k) * 4);
    thigh.quaternion.multiply(TURN.setFromAxisAngle(AXIS, -a * w));
    calf.quaternion.multiply(
      TURN.setFromAxisAngle(AXIS, Math.max(0, 0.9 - k * 2.4) * w),
    );
  }
  place(x, y, z, yaw, groundY) {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
    const d = y - groundY;
    this.blob.visible = this.root.visible && groundY > -50 && d < 5;
    if (this.blob.visible) {
      this.blob.position.set(x, groundY + 0.025, z);
      this.blob.scale.setScalar((this.lit && !this.dim ? 0.62 : 1) + d * 0.15);
    }
  }
  // Far away the round blob stands in for a real shadow.
  shade(on) {
    if (!this.lit || !this.body || this.dim === !on) return;
    this.dim = !on;
    if (on) for (const o of this.casters || []) o.castShadow = true;
    else {
      this.casters = [];
      this.tilt.traverse(
        (o) => o.castShadow && (this.casters.push(o), (o.castShadow = false)),
      );
    }
  }
  set visible(v) {
    this.root.visible = v;
    if (!v) this.blob.visible = false;
  }
  dispose() {
    this.dead = true;
    this.scene.remove(this.root, this.blob);
    this.outfit.topper(null);
    this.outfit.strip();
    this.body?.traverse((o) => o.skeleton?.dispose());
  }
}
function blend(clip, u, w) {
  const t = total;
  total = 1 - w || 1e-6;
  if (w >= 0.999) total = 0;
  add(clip, u, w);
  total = t;
}
// Normalised time in the cheer clip where both hands are highest.
function armsFrame(clip, bones, body) {
  if (clip.up !== undefined) return clip.up;
  let best = -1,
    v = new THREE.Vector3(),
    u = new THREE.Vector3();
  const L = bones[BONES.indexOf("Bip01_L_Hand")],
    R = bones[BONES.indexOf("Bip01_R_Hand")];
  for (let f = 0; f < clip.n; f++) {
    for (let i = 0; i < N; i++)
      bones[i]?.quaternion.fromArray(clip.q, (f * N + i) * 4).normalize();
    body.updateMatrixWorld(true);
    L.getWorldPosition(v);
    R.getWorldPosition(u);
    const h = Math.min(v.y, u.y);
    if (best < 0 || h > best) ((best = h), (clip.up = f / (clip.n - 1)));
  }
  return clip.up;
}
