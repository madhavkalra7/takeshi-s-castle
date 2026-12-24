// The egg everybody carries in Egg Run, in a straw nest on the head. Twelve
// people wear one: all of them are drawn together as GPU instances, which take
// their places from the empty objects that sit on the heads.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { texture } from "./assets.js";

const TALL = 0.245, // metres
  SEAT = 0.022, // how far the egg's foot is above the head
  PIECES = 12, // shell bits per broken egg
  SLOTS = 16; // eggs at a time
const col = new THREE.Color(),
  YOLK = new THREE.Color(0xe98d08),
  M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  S = new THREE.Vector3();

// Half width of an egg at t = 0 (foot) to 1 (tip), for a height of 1.
const girth = (t) =>
  0.365 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) * (1.09 - 0.24 * t);
// Stands on its blunt end at the origin.
export function eggShape(
  tall = TALL,
  around = 18,
  rings = 12,
  from = 0,
  to = 1,
) {
  const pts = [];
  for (let i = 0; i <= rings; i++) {
    // Rings crowd towards the ends, where the curve is tightest.
    const t = (1 - Math.cos((from + ((to - from) * i) / rings) * Math.PI)) / 2;
    pts.push(new THREE.Vector2(girth(t) * tall, t * tall));
  }
  return new THREE.LatheGeometry(pts, around);
}
function paint(g, color, shade = null) {
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  col.set(color);
  for (let i = 0; i < n; i++) {
    const k = shade ? shade(i) : 1;
    a.set([col.r * k, col.g * k, col.b * k], i * 3);
  }
  return g.setAttribute("color", new THREE.BufferAttribute(a, 3));
}
// Rolls the same dice on every visit, so all eggs look alike everywhere.
function dice(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function shellMap() {
  const c = document.createElement("canvas"),
    r = dice(77);
  c.width = 512;
  c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = "#fff";
  x.fillRect(0, 0, 512, 256);
  // v is not height: rings crowd at the ends, and so must the marks.
  const mark = (size, colour) => {
    const v = 0.06 + r() * 0.88,
      u = r() * 512,
      wide = 1 / Math.max(0.3, Math.sin(v * Math.PI));
    x.fillStyle = colour;
    for (const o of [-512, 0, 512]) {
      x.beginPath();
      x.ellipse(u + o, v * 256, size * wide, size * (0.7 + r() * 0.5), 0, 0, 7);
      x.fill();
    }
  };
  for (let i = 0; i < 60; i++)
    mark(10 + r() * 26, `rgba(196,150,98,${0.03 + r() * 0.06})`);
  for (let i = 0; i < 900; i++)
    mark(0.5 + r() * 0.7, `rgba(150,112,74,${0.1 + r() * 0.2})`);
  for (let i = 0; i < 210; i++)
    mark(
      0.7 + r() ** 3 * 3.4,
      `rgba(${104 + r() * 40},${66 + r() * 24},${36 + r() * 16},${0.35 + r() * 0.45})`,
    );
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// The nest is a ring that hangs down on the outside, over the hair: a is the
// angle round its section, r its thickness.
function straw(a, r, out) {
  const l = 0.105 + r * Math.cos(a);
  return out.set(
    l,
    0.034 + r * 1.05 * Math.sin(a) - Math.max(0, l - 0.1) * 0.35,
    0,
  );
}
const lumps = (a) => 1 + 0.05 * Math.sin(a * 5 + 1) + 0.035 * Math.sin(a * 9);
function nestShape() {
  const r = dice(5),
    ring = new THREE.TorusGeometry(0.105, 0.047, 7, 17),
    p = ring.attributes.position,
    uv = ring.attributes.uv,
    parts = [];
  ring.rotateX(-Math.PI / 2);
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)),
      k = lumps(a);
    straw(
      Math.atan2(p.getY(i), Math.hypot(p.getX(i), p.getZ(i)) - 0.105),
      0.047,
      S,
    );
    p.setXYZ(
      i,
      Math.cos(a) * S.x * k,
      S.y + 0.006 * Math.sin(a * 7),
      Math.sin(a) * S.x * k,
    );
    uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 0.62);
  }
  ring.computeVertexNormals();
  parts.push(
    paint(ring, 0xece2cc, (i) => 0.62 + 6 * Math.max(0, p.getY(i) + 0.01)),
  );
  // A bed of straw for the egg to sit on.
  const bed = new THREE.CircleGeometry(0.1, 9)
    .rotateX(-Math.PI / 2)
    .translate(0, 0.028, 0);
  parts.push(paint(bed, 0xb8965c));
  // Loose stalks poke out of the weave.
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283,
      long = 0.07 + r() * 0.08,
      g = new THREE.PlaneGeometry(long, 0.0052 + r() * 0.002),
      out = 0.102 + r() * 0.05,
      y = 0.004 + r() * 0.076;
    g.rotateX(r() * 3)
      .rotateZ((r() - 0.35) * 0.8)
      .rotateY((r() < 0.5 ? 1 : -1) * (0.75 + r() * 0.7))
      .translate(out, y, 0)
      .rotateY(a);
    parts.push(paint(g, [0xeadfb8, 0xd6c08a, 0xe6d8ae, 0xc0a56a][i % 4]));
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}
// What is left after a knock: a jagged half shell, yolk in it and down the side.
function brokenShape() {
  const cup = eggShape(TALL, 18, 7, 0, 0.5),
    p = cup.attributes.position,
    r = dice(11),
    row = 8,
    // Broken as shell breaks: long slants, a few sharp corners, one deep bite.
    peaks = [
      8, 14, 3, -9, -22, -38, -52, -44, -20, -26, -4, 6, 19, 24, 9, -12, -5, 1,
    ];
  for (let i = 0; i < p.count; i++)
    if (i % row === row - 1)
      p.setY(i, p.getY(i) + peaks[Math.floor(i / row) % 18] / 1000);
  cup.computeVertexNormals();
  const inside = cup.clone(),
    q = inside.index.array;
  for (let i = 0; i < q.length; i += 3) [q[i], q[i + 1]] = [q[i + 1], q[i]];
  inside.computeVertexNormals();
  inside.scale(0.975, 1, 0.975);
  const parts = [paint(cup, 0xead9bb), paint(inside, 0xfffaf0)];
  const plain = (g) => {
    // White of the picture: the marks belong to the shell only.
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, 0.998);
    return g;
  };
  parts.push(
    plain(
      paint(
        new THREE.SphereGeometry(0.052, 12, 6, 0, 6.2832, 0, 1.6)
          .scale(1, 0.62, 1)
          .translate(0.012, 0.072, 0.008),
        0xf09a10,
      ),
    ),
    plain(
      paint(
        new THREE.CircleGeometry(0.08, 14)
          .rotateX(-Math.PI / 2)
          .translate(0, 0.077, 0),
        0xeadca8,
      ),
    ),
  );
  // Yolk and white run out through the bite and, less, over the far side: a
  // skin that follows the straw and ends in tongues of uneven length.
  const bed = new THREE.CatmullRomCurve3(
    [2.2, 1.75, 1.3, 0.8, 0.2, -0.4, -1].map((a) =>
      straw(a, 0.049, new THREE.Vector3()),
    ),
  );
  for (const [a, half, deep, nx, seed] of [
    [0.52, 0.95, 1, 26, 0],
    [3.5, 0.42, 0.6, 12, 1],
  ]) {
    const g = new THREE.PlaneGeometry(1, 1, nx, 7),
      q = g.attributes.position,
      shade = new Float32Array(q.count * 3),
      at = new THREE.Vector3(),
      to = new THREE.Vector3();
    for (let i = 0; i < q.count; i++) {
      const u = q.getX(i) * 2,
        t = 0.5 - q.getY(i),
        fade = Math.sqrt(Math.max(0, 1 - u * u)),
        tongue = 0.68 + 0.25 * Math.cos(u * 6.4 + seed),
        reach = Math.min(1, deep * fade * tongue * 1.12);
      bed.getPoint(t * reach, at);
      bed.getTangent(t * reach, to);
      // Round shouldered: edges sink into the straw, ends hang as drops.
      const edge = Math.min(1, fade * 2) * (t > 0.99 ? -0.4 : 1),
        up =
          edge * (0.004 + 0.007 * t ** 3) - (1 - Math.min(1, fade * 2)) * 0.008,
        l = at.x - to.y * up,
        w = a + u * half * (1 - 0.12 * t);
      const k = t * reach > 0.12 ? lumps(-w) : 1;
      q.setXYZ(
        i,
        Math.cos(w) * l * k,
        at.y - SEAT + to.x * up + 0.006 * Math.sin(-w * 7),
        -Math.sin(w) * l * k,
      );
      const yolk = THREE.MathUtils.smoothstep(
        0.62 - Math.abs(u + 0.12) + (seed ? -0.5 : 0),
        0,
        0.22,
      );
      col.set(0xdccb90).lerp(YOLK, yolk);
      shade.set([col.r, col.g, col.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(shade, 3));
    g.computeVertexNormals();
    parts.push(plain(g));
  }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}
// A curved flake with five uneven corners.
function flakeShape() {
  const g = new THREE.CircleGeometry(0.036, 5),
    p = g.attributes.position;
  for (let i = 1; i < p.count; i++) {
    const k = [1.1, 0.72, 1, 0.8, 1.2, 1.1][i - 1];
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, -0.011 * k);
  }
  g.computeVertexNormals();
  return paint(g, 0xead9bb);
}

let kit = null; // shared by every egg, freed with the last one
function open(tier) {
  if (kit) {
    kit.users++;
    return kit;
  }
  const map = shellMap(),
    skin = (p) =>
      tier.pbr
        ? new THREE.MeshPhysicalMaterial({
            map,
            vertexColors: true,
            roughness: 0.42,
            clearcoat: 0.25,
            clearcoatRoughness: 0.35,
            ...p,
          })
        : new THREE.MeshPhongMaterial({
            map,
            vertexColors: true,
            specular: 0x4a463e,
            shininess: 34,
            ...p,
          }),
    straw = tier.pbr
      ? new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.9,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshLambertMaterial({
          vertexColors: true,
          side: THREE.DoubleSide,
        }),
    whole = eggShape(),
    y = whole.attributes.position;
  // Darker where it sinks into the straw.
  paint(
    whole,
    0xead9bb,
    (i) => 0.62 + 0.38 * THREE.MathUtils.smoothstep(y.getY(i), 0.03, 0.1),
  );
  const group = new THREE.Group(),
    pool = (g, m, n, shadow) => {
      const o = new THREE.InstancedMesh(g, m, n);
      o.frustumCulled = false;
      o.castShadow = shadow;
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(o);
      return o;
    },
    shell = skin(),
    lit = tier.shadow > 0,
    k = (kit = {
      users: 1,
      group,
      map,
      nest: pool(nestShape(), straw, SLOTS, lit),
      whole: pool(whole, shell, SLOTS, lit),
      broken: pool(brokenShape(), shell, SLOTS, lit),
      flakes: pool(
        flakeShape(),
        skin({ side: THREE.DoubleSide }),
        SLOTS * PIECES,
        false,
      ),
      eggs: Array(SLOTS).fill(null),
    });
  // The renderer asks for this once a frame, after everybody has moved.
  group.updateMatrixWorld = () => gather(k);
  texture("tex/straw_diff.webp", { max: Math.min(512, tier.tex) }).then(
    (t) => {
      straw.map = t;
      straw.needsUpdate = true;
    },
    () => {},
  );
  return k;
}
function close(k) {
  if (--k.users) return;
  k.group.removeFromParent();
  for (const o of k.group.children) {
    o.geometry.dispose();
    o.material.dispose();
    o.dispose();
  }
  k.map.dispose();
  kit = null;
}
function gather(k) {
  const n = { nest: 0, whole: 0, broken: 0, flakes: 0 },
    add = (what, m) => k[what].setMatrixAt(n[what]++, m);
  for (const e of k.eggs) {
    if (!e) continue;
    let o = e.egg,
      seen = true;
    for (; o.parent; o = o.parent) seen &&= o.visible;
    if (seen && o === k.group.parent) {
      e.egg.updateWorldMatrix(true, false);
      e.nest.updateWorldMatrix(false, false);
      add("nest", e.nest.matrixWorld);
      add(e.broken ? "broken" : "whole", e.egg.matrixWorld);
    }
    for (const b of e.bits)
      if (b.life > 0)
        add(
          "flakes",
          M.compose(
            b.p,
            Q.setFromAxisAngle(b.axis, b.turn),
            S.setScalar(b.size * Math.min(1, b.life * 3)),
          ),
        );
  }
  for (const what in n) {
    k[what].count = n[what];
    k[what].visible = n[what] > 0;
    k[what].instanceMatrix.needsUpdate = true;
  }
}

// One egg in its nest. `object` rests on the head: origin at the contact
// point, +Y up, metres.
export function makeEgg(tier) {
  const k = open(tier),
    object = new THREE.Group(),
    nest = new THREE.Object3D(),
    egg = new THREE.Object3D(),
    phase = Math.random() * 6.28,
    bits = [],
    away = new THREE.Vector3();
  // What the shared pools need to know about this one.
  const me = { nest, egg, bits, broken: false },
    slot = k.eggs.indexOf(null);
  if (slot >= 0) k.eggs[slot] = me;
  let time = 0,
    pace = 0,
    since = 9, // seconds since the last crack or new egg
    drips = 0,
    spray = null,
    gone = false;
  nest.rotation.y = egg.rotation.y = phase;
  egg.position.y = SEAT;
  object.add(nest, egg);
  return {
    object,
    // at: world position of the crown.
    crack(fx, audio, at) {
      me.broken = true;
      since = 0;
      drips = 7;
      spray = fx;
      away.copy(at);
      const { x, y, z } = at,
        any = (n) => (Math.random() - 0.5) * n;
      for (let i = 0; i < PIECES; i++) {
        const a = (i / PIECES) * 6.283 + any(0.5),
          out = 1 + Math.random() * 1.7;
        bits[i] = {
          p: new THREE.Vector3(
            x + Math.cos(a) * 0.08,
            y + 0.1 + Math.random() * 0.12,
            z + Math.sin(a) * 0.08,
          ),
          v: new THREE.Vector3(
            Math.cos(a) * out,
            1.8 + Math.random() * 2.4,
            Math.sin(a) * out,
          ),
          axis: new THREE.Vector3(any(1), any(1), any(1)).normalize(),
          turn: Math.random() * 6,
          spin: 6 + Math.random() * 12,
          size: 0.7 + Math.random() * 0.9,
          life: 1 + Math.random() * 0.35,
        };
      }
      // Yolk, white and a puff of the finest shell.
      const drop = (n, color, size, speed, alpha) => {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * 6.283,
            s = speed * (0.25 + Math.random());
          fx.emit(
            x + any(0.1),
            y + 0.12 + any(0.06),
            z + any(0.1),
            Math.cos(a) * s,
            1 + Math.random() * 2.6,
            Math.sin(a) * s,
            size * (0.6 + Math.random() * 0.8),
            0.7 + Math.random() * 0.5,
            color,
            0,
            11,
            alpha,
          );
        }
      };
      drop(26, 0xe8900f, 0.05, 1.4, 1);
      drop(14, 0xf0e6c4, 0.055, 1.6, 0.6);
      drop(12, 0xe9dcc0, 0.022, 2.4, 1);
      audio?.play("crack", 1, 0.93 + Math.random() * 0.16, at);
    },
    mend() {
      me.broken = false;
      since = 0;
      drips = 0;
    },
    update(dt, speed = 0) {
      let root = object;
      while (root.parent) root = root.parent;
      if (root.isScene && k.group.parent !== root) root.add(k.group);
      time += dt;
      since += dt;
      pace += (Math.min(1, speed / 6) - pace) * Math.min(1, dt * 6);
      // It rocks in step with the runner, never quite still.
      const beat = time * (3 + pace * 7.5) + phase,
        rock = 0.012 + pace * 0.055;
      nest.rotation.z = Math.sin(beat * 0.5) * rock * 0.4;
      egg.rotation.x = Math.sin(beat) * rock;
      egg.rotation.z = Math.cos(beat * 0.5) * rock * 1.2;
      egg.position.y = SEAT + Math.abs(Math.sin(beat)) * pace * 0.006;
      // A new egg pops up out of the straw; a broken one jumps and slumps.
      const t = Math.min(1, since / 0.42),
        pop = me.broken
          ? 1 + 0.16 * Math.sin(t * Math.PI) * (1 - t)
          : 1 - (1 - t) ** 3 * Math.cos(t * 7);
      egg.scale.setScalar(Math.max(0.01, pop));
      if (drips > 0 && since > (8 - drips) * 0.17) {
        drips--;
        object.getWorldPosition(away);
        const a = drips * 1.257 * 2 + phase;
        spray.emit(
          away.x + Math.cos(a) * 0.15,
          away.y - 0.03,
          away.z + Math.sin(a) * 0.15,
          0,
          -0.2,
          0,
          0.042,
          0.75,
          drips % 2 ? 0xf4a01a : 0xf5e3ae,
          0,
          9,
          1,
        );
      }
      if (bits.length) {
        let alive = false;
        for (const b of bits) {
          b.life -= dt;
          b.v.y -= 10 * dt;
          b.p.addScaledVector(b.v, dt);
          b.turn += b.spin * dt;
          alive ||= b.life > 0;
        }
        if (!alive) bits.length = 0;
      }
    },
    dispose() {
      if (gone) return;
      gone = true;
      if (slot >= 0) k.eggs[slot] = null;
      object.removeFromParent();
      close(k);
    },
  };
}
