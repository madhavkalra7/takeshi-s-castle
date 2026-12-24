// Tug of War on screen: the rope and everyone pulling on it, the drummer, the
// printed and padded parts of the arena, the camera, the sound and the beat ring.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { uTime, uHype } from "./world.js";
import { Person } from "./people.js";
import { TEAMS } from "../shared/catalog.js";
import { rng } from "../shared/courses.js";
import { TICK } from "../shared/sim.js";
import {
  SIDE,
  EDGE,
  teamOf,
  reachOf,
  beat,
  hands,
  tap,
  place,
  RopeMotion,
} from "../shared/tug.js";
import "./ui/tug.css";

const V3 = THREE.Vector3,
  { abs, sign, sin, cos, tan, min, max, sqrt, exp, PI, round, floor } = Math,
  clamp = (v, a = 0, b = 1) => max(a, min(b, v)),
  lerp = THREE.MathUtils.lerp,
  smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  },
  ease = (v, to, rate, dt) => v + (to - v) * (1 - exp(-rate * dt)),
  calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Everything printed ---------------------------------------------------------
// One sheet holds every mat and banner, so the whole dressing is one draw call.
const W = 2048,
  H = 1024,
  AREA = {
    lane: [
      [0, 0, 2048, 256],
      [0, 260, 2048, 256],
    ],
    kerb: [
      [0, 520, 2048, 48],
      [0, 572, 2048, 48],
    ],
    team: [
      [0, 624, 960, 128],
      [964, 624, 960, 128],
    ],
    stage: [0, 756, 1160, 128],
    portal: [0, 888, 1160, 132],
    flag: [1480, 756, 280, 264],
    skin: [1776, 756, 268, 268],
    plain: [1300, 860, 40, 40],
  },
  CREAM = "#f4efe4";
function sheet(k) {
  const c = document.createElement("canvas"),
    x = c.getContext("2d"),
    r = rng(11);
  c.width = W * k;
  c.height = H * k;
  x.scale(k, k);
  const area = ([l, t, w, h], draw) => {
      x.save();
      x.beginPath();
      x.rect(l, t, w, h);
      x.clip();
      x.translate(l, t);
      draw(w, h);
      x.restore();
    },
    fill = (c, ...at) => ((x.fillStyle = c), x.fillRect(...at)),
    text = (s, cx, cy, size, wide = 1, c = "#fff") => {
      x.save();
      x.translate(cx, cy);
      x.scale(wide, 1);
      x.font = `italic 900 ${size}px "Barlow Condensed", Impact, sans-serif`;
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillStyle = c;
      x.fillText(s, 0, size * 0.05);
      x.restore();
    },
    // Black and yellow: the last metre before the water.
    hazard = (a, b, h) => {
      const l = min(a, b),
        w = abs(b - a);
      fill("#1f2326", l, 0, w, h);
      x.save();
      x.beginPath();
      x.rect(l, 0, w, h);
      x.clip();
      x.fillStyle = "#e2a91f";
      for (let i = -h; i < w + h; i += h * 0.42) {
        x.beginPath();
        x.moveTo(l + i, h);
        x.lineTo(l + i + h * 0.21, h);
        x.lineTo(l + i + h * 0.71, 0);
        x.lineTo(l + i + h * 0.5, 0);
        x.fill();
      }
      x.restore();
    },
    // Rain, dust and years of use: faint, never a shape you could name.
    wear = (w, h, n, a) => {
      for (let i = 0; i < n; i++) {
        const X = r() * w,
          Y = r() * h,
          l = 3 + r() * r() * 34;
        x.fillStyle = `rgba(${r() < 0.6 ? "0,0,0" : "255,250,235"},${a * r()})`;
        x.beginPath();
        x.moveTo(X, Y);
        for (let k = 1; k < 7; k++)
          x.lineTo(
            X + cos(k) * l * (0.5 + r()),
            Y + sin(k) * l * (0.25 + r() * 0.4),
          );
        x.fill();
      }
    },
    // Rubber soles leave their marks where people brace.
    scuffs = (w, h, n) => {
      x.lineCap = "round";
      for (let i = 0; i < n; i++) {
        const X = r() * w,
          Y = h * (0.5 + (r() < 0.5 ? -1 : 1) * (0.1 + r() * 0.2)),
          l = (5 + r() * r() * 44) * (r() < 0.5 ? -1 : 1);
        x.strokeStyle =
          r() < 0.7
            ? `rgba(18,14,10,${0.05 + r() * 0.13})`
            : `rgba(250,240,220,${0.04 + r() * 0.1})`;
        x.lineWidth = 0.8 + r() * r() * 6;
        x.beginPath();
        x.moveTo(X, Y);
        x.quadraticCurveTo(X + l / 2, Y + r() * 8 - 4, X + l, Y + r() * 16 - 8);
        x.stroke();
      }
    },
    // Vinyl hung from a rail never hangs quite flat.
    folds = (w, h) => {
      for (let i = 0; i < w / 70; i++) {
        const X = r() * w,
          b = 14 + r() * 40,
          g = x.createLinearGradient(X - b, 0, X + b, 0),
          a = 0.05 + r() * 0.1;
        g.addColorStop(0, "rgba(0,0,0,0)");
        g.addColorStop(0.45, `rgba(0,0,0,${a})`);
        g.addColorStop(0.6, `rgba(255,255,255,${a * 0.9})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        fill(g, X - b, 0, b * 2, h);
      }
      for (let X = 14; X < w; X += (w - 28) / 8) {
        x.fillStyle = "rgba(0,0,0,.6)";
        x.beginPath();
        x.arc(X, 9, 4.5, 0, 7);
        x.fill();
      }
    },
    slant = (w, h) => {
      x.fillStyle = "rgba(0,0,0,.13)";
      for (let i = -2; i < w / 60 + 2; i++) {
        x.beginPath();
        x.moveTo(i * 60, 0);
        x.lineTo(i * 60 + 26, 0);
        x.lineTo(i * 60 - 40, h);
        x.lineTo(i * 60 - 66, h);
        x.fill();
      }
    };
  TEAMS.forEach((team, t) => {
    const name = team.name.toUpperCase();
    // Both print with the water at their own end: metres from it to pixels.
    area(AREA.lane[t], (w, h) => {
      const at = (m) => (t ? m - 0.3 : 14.5 - m) * 144.2;
      fill(team.css, 0, 0, w, h);
      fill("rgba(12,16,20,.26)", 0, 0, w, h);
      hazard(at(0.3), at(1), h);
      wear(w, h, 900, 0.05);
      fill(CREAM, 0, 9, w, 9);
      fill(CREAM, 0, h - 18, w, 9);
      for (const m of [1, 2, 3]) {
        fill(CREAM, at(m) - 5, 9, 10, h - 18);
        text(m, at(m + 0.42), h / 2, 190, 0.85, CREAM);
      }
      text(name, at(8.4), h / 2, 210, 1.15, "rgba(244,239,228,.85)");
      for (let m = 2.3; m < 14.5; m += 2) {
        fill("rgba(0,0,0,.5)", at(m) - 1.5, 0, 3, h);
        fill("rgba(255,255,255,.16)", at(m) + 1.5, 0, 2, h);
      }
      scuffs(w, h, 620);
    });
    area(AREA.kerb[t], (w, h) => {
      const at = (m) => (t ? m : 16 - m) * 128;
      fill(team.css, 0, 0, w, h);
      hazard(at(0), at(1), h);
      for (let m = 1; m <= 4; m += 0.25)
        fill(CREAM, at(m) - 2, 0, 4, m % 1 ? h * 0.3 : h);
      for (const m of [1, 2, 3]) text(m, at(m + 0.24), h / 2, 46, 1.25, CREAM);
      for (const m of [5.6, 15]) text("TUG OF WAR", at(m), h / 2, 36, 1.1);
      fill("rgba(0,0,0,.22)", 0, h - 9, w, 9);
      wear(w, h, 500, 0.08);
    });
    area(AREA.team[t], (w, h) => {
      fill(team.css, 0, 0, w, h);
      slant(w, h);
      text(name, w / 2, h / 2 + 2, 112, 1.25);
      fill("rgba(255,255,255,.85)", 0, h - 8, w, 4);
      folds(w, h);
    });
  });
  for (const [k, s, c] of [
    ["stage", "TUG OF WAR", "#10272b"],
    ["portal", "HEADLONG", "#14787a"],
  ])
    area(AREA[k], (w, h) => {
      fill(c, 0, 0, w, h);
      slant(w, h);
      text(s, w / 2, h / 2 + 2, 104, 1.3);
      folds(w, h);
    });
  area(AREA.flag, (w, h) => {
    fill("#d3151d", 0, 0, w, h);
    wear(w, h, 300, 0.07);
    fill("rgba(60,0,0,.35)", 0, 0, w, 12);
    x.strokeStyle = CREAM;
    x.lineWidth = 34;
    x.beginPath();
    x.moveTo(-6, 0);
    x.lineTo(w / 2, h);
    x.lineTo(w + 6, 0);
    x.stroke();
  });
  // Cowhide: darker where the sticks land, two arcs in the team colours.
  area(AREA.skin, (w) => {
    const q = w / 2,
      ring = (a, b, c) => {
        const g = x.createRadialGradient(q, q, a, q, q, b);
        c.forEach(([p, k]) => g.addColorStop(p, k));
        fill(g, 0, 0, w, w);
      };
    fill("#e4d3ae", 0, 0, w, w);
    wear(w, w, 500, 0.05);
    TEAMS.forEach((team, t) => {
      x.strokeStyle = team.css;
      x.lineWidth = q * 0.13;
      x.beginPath();
      x.arc(q, q, q * 0.7, t * PI - 1.35 + PI, t * PI + 1.35 + PI);
      x.stroke();
    });
    ring(0, q * 0.6, [
      [0, "rgba(88,62,34,.42)"],
      [0.5, "rgba(110,80,44,.2)"],
      [1, "rgba(120,90,50,0)"],
    ]);
    ring(q * 0.72, q, [
      [0, "rgba(90,62,30,0)"],
      [0.75, "rgba(90,62,30,.22)"],
      [1, "rgba(30,18,8,.7)"],
    ]);
    x.fillStyle = "#2a2724";
    for (let i = 0; i < 44; i++) {
      x.beginPath();
      x.arc(
        q + cos((i / 44) * 2 * PI) * q * 0.93,
        q + sin((i / 44) * 2 * PI) * q * 0.93,
        q * 0.026,
        0,
        7,
      );
      x.fill();
    }
  });
  area(AREA.plain, (w, h) => fill("#fff", 0, 0, w, h));
  return c;
}
const col = new THREE.Color();
// Vertex colour, and how much the wind moves it; -1 is the drum skin, -2 floats.
function dye(g, color = 0xffffff, sway = null) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count,
    c = new Float32Array(n * 3),
    s = new Float32Array(n);
  col.set(color);
  for (let i = 0; i < n; i++) {
    col.toArray(c, i * 3);
    if (sway) s[i] = sway(g.attributes.position, i);
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.setAttribute("sway", new THREE.BufferAttribute(s, 1));
  return g;
}
const onSheet = (g, [l, t, w, h]) => {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (l + uv.getX(i) * w) / W, 1 - (t + (1 - uv.getY(i)) * h) / H);
    return g;
  },
  print = (area, w, h) =>
    dye(onSheet(new THREE.PlaneGeometry(w, h), AREA[area] || area)),
  solid = (g, color, sway) => {
    const [l, t, w, h] = AREA.plain,
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, (l + w / 2) / W, 1 - (t + h / 2) / H);
    return dye(g, color, sway);
  };
// Mats, banners, pads, flags and life rings. `y` is the top of the decks.
function dressing(course) {
  const y = course.topY,
    out = [],
    add = (g, x, y, z) => out.push(g.translate(x, y, z));
  for (const s of [-1, 1]) {
    const t = s < 0 ? 0 : 1,
      team = TEAMS[t].hex;
    add(
      print(AREA.lane[t], 14.2, 2.1).rotateX(-PI / 2),
      s * (EDGE + 7.4),
      y + 0.012,
      0,
    );
    add(print(AREA.kerb[t], 16, 0.37), s * (EDGE + 8), y - 0.195, 3.052);
    add(print(AREA.team[t], 6.4, 0.85), s * (EDGE + 6), y - 0.82, 3.045);
    // A soft edge: people go over it on their bellies.
    for (let i = 0; i < 6; i++) {
      const z = i - 2.5;
      add(
        solid(
          new THREE.CylinderGeometry(0.15, 0.15, 0.975, 12).rotateX(PI / 2),
          i % 2 ? 0xf0ebe0 : team,
        ),
        s * (EDGE + 0.08),
        y - 0.146,
        z,
      );
      add(
        solid(
          new RoundedBoxGeometry(0.13, 0.62, 0.975, 1, 0.05),
          i % 2 ? team : 0xf0ebe0,
        ),
        s * (EDGE - 0.02),
        y - 0.6,
        z,
      );
    }
    for (const x of [1.3, 7.6, 13.9]) {
      const pole = new THREE.CylinderGeometry(0.02, 0.03, 4.3, 7);
      add(solid(pole, 0xdfe3e5), s * (EDGE + x), y + 2.15, -2.84);
      // A feather flag: the free edge curves in to meet the bent pole tip.
      const g = new THREE.PlaneGeometry(1, 2.9, 7, 8),
        P = g.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const v = P.getY(i) / 2.9 + 0.5,
          u = P.getX(i) + 0.5;
        P.setX(i, u * 0.82 * sqrt(1 - max(0, v - 0.45) ** 2 / 0.31));
      }
      g.computeVertexNormals();
      const f = solid(g, team, (P, i) => P.getX(i) * 1.1),
        C = f.attributes.color,
        F = f.attributes.position;
      for (let i = 0; i < F.count; i += 3)
        if (F.getY(i) + F.getY(i + 1) + F.getY(i + 2) < -3.3)
          for (let k = i; k < i + 3; k++) C.setXYZ(k, 0.86, 0.82, 0.74);
      add(f, s * (EDGE + x) + 0.03, y + 2.82, -2.84);
    }
    const ring = solid(new THREE.TorusGeometry(0.29, 0.075, 7, 20), 0xf2efe6),
      C = ring.attributes.color,
      P = ring.attributes.position;
    col.set(0xd8431f);
    for (let i = 0; i < C.count; i += 3) {
      const x = P.getX(i) + P.getX(i + 1) + P.getX(i + 2),
        z = P.getY(i) + P.getY(i + 1) + P.getY(i + 2);
      if (abs(sin(Math.atan2(z, x) * 2)) < 0.72)
        for (let k = i; k < i + 3; k++) C.setXYZ(k, col.r, col.g, col.b);
    }
    add(ring, s * (EDGE + 2.6), y + 0.74, -2.82);
  }
  // Floats on a line keep the splash pool clear, as in any swimming race.
  for (let i = -12; i <= 12; i++) {
    const a = (i / 12) * 0.689;
    add(
      solid(
        new THREE.CylinderGeometry(0.1, 0.1, 0.24, 8)
          .rotateZ(PI / 2)
          .rotateY(a),
        i % 2 ? 0xf0ebe0 : 0xd8431f,
        () => -2,
      ),
      sin(a) * 6.13,
      0.03,
      cos(a) * 6.13 - 1.63,
    );
  }
  const p = course.parts.find((p) => p.drum),
    top = p.p[1] + p.s[1],
    { R, y: up, z } = p.drum;
  add(print("stage", 5.4, 0.6), 0, top - 0.32, p.p[2] + p.s[2] + 0.052);
  add(print("portal", 7.2, 0.82), 0, top + 8.62, p.p[2] - p.s[2] - 0.1);
  const skin = onSheet(
      new THREE.CircleGeometry(R, 36),
      AREA.skin,
    ).toNonIndexed(),
    hit = (P, i) => (P.getX(i) || P.getY(i) ? 0 : -1);
  add(dye(skin, 0xffffff, hit), 0, top + up, p.p[2] + z + R * 0.69);
  return mergeGeometries(
    out.map((g) => {
      for (const k of Object.keys(g.attributes))
        if (!["position", "normal", "uv", "color", "sway"].includes(k))
          g.deleteAttribute(k);
      return g;
    }),
  );
}

// The rope -------------------------------------------------------------------
// A chain of points moved here and bent into a tube by the graphics chip.
const GAP = 0.25,
  MID = 57,
  N = 2 * MID + 1,
  THICK = 0.036,
  LAY = 0.36,
  GRIP = 0.93,
  FLAG = 0.9;
function hemp() {
  const w = 64,
    h = 256,
    c = document.createElement("canvas"),
    r = rng(3),
    yarn = Array.from({ length: 30 }, () => {
      const m = 18 + floor(r() * 80);
      return [-round(m * (0.01 + r() * 0.07)), m, r() * 7, 0.4 + r() * 0.6];
    });
  c.width = w;
  c.height = h;
  const x = c.getContext("2d"),
    img = x.createImageData(w, h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / h,
        // Across one of the three strands, which wind round the rope.
        q = (3 * v + u) % 1;
      let f = 0;
      for (const [n, m, p, a] of yarn)
        f += a * sin(2 * PI * (n * u + m * v) + p);
      const s = 0.2 + 0.72 * sin(PI * q) ** 0.6 + f * 0.032,
        k = (j * w + i) * 4;
      img.data[k] = 232 * s;
      img.data[k + 1] = 201 * s ** 1.06;
      img.data[k + 2] = 146 * s ** 1.16;
      img.data[k + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
// x is the place along the chain, y and z the way out from its middle. With
// `lobes` the three strands are modelled, otherwise the texture draws them.
function tube(step, sides, lobes) {
  const rings = round((N - 3) / step),
    n = (rings + 1) * (sides + 1),
    P = new Float32Array(n * 3),
    Q = new Float32Array(n * 3),
    uv = new Float32Array(n * 2),
    ix = [],
    d = 0.56,
    out = (q) => {
      if (!lobes) return 1;
      const a = ((((q % 1) + 1) % 1) - 0.5) * ((2 * PI) / 3);
      return max(
        0.72,
        d * cos(a) + sqrt(max(0, (1.03 - d) ** 2 - (d * sin(a)) ** 2)),
      );
    };
  for (let i = 0, k = 0; i <= rings; i++) {
    const t = 1 + (i / rings) * (N - 3),
      u = (t * GAP) / (LAY / 3),
      cap = i === 0 || i === rings ? 0.05 : 1;
    for (let j = 0; j <= sides; j++, k++) {
      const v = j / sides,
        a = v * 2 * PI,
        r = out(3 * v + u),
        dr = (out(3 * v + u + 0.03) - out(3 * v + u - 0.03)) / (0.04 * PI),
        ny = r * cos(a) + dr * sin(a),
        nz = r * sin(a) - dr * cos(a),
        l = sqrt(ny * ny + nz * nz);
      P.set([t, cos(a) * r * THICK * cap, sin(a) * r * THICK * cap], k * 3);
      Q.set([0, ny / l, nz / l], k * 3);
      uv.set([u, v], k * 2);
      if (i < rings && j < sides) {
        const b = k + sides + 1;
        ix.push(k, k + 1, b, b, k + 1, b + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(Q, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(ix);
  return g;
}
const BEND = `uniform sampler2D uRope;
  vec3 knot(float i){return texelFetch(uRope,ivec2(int(i),0),0).xyz;}
  void bend(float t,out vec3 c,out vec3 u,out vec3 v){
    float i=floor(t),f=t-i;
    vec3 a=knot(i-1.),b=knot(i),d=knot(i+1.),e=knot(i+2.),
      k1=d-a,k2=2.*a-5.*b+4.*d-e,k3=3.*b-a-3.*d+e;
    c=b+.5*f*(k1+f*(k2+f*k3));
    vec3 w=normalize(k1+2.*f*k2+3.*f*f*k3);
    u=normalize(cross(vec3(0.,0.,1.),w));v=cross(w,u);
  }`;
class Rope {
  constructor(course, tier) {
    this.deck = course.topY;
    this.y = new Float32Array(N).fill(this.deck + 0.3);
    this.z = new Float32Array(N);
    this.vy = new Float32Array(N);
    this.vz = new Float32Array(N);
    // Per point: how tight, how heavy, and the height a hand holds it at.
    this.tight = new Float32Array(N).fill(100);
    this.heavy = new Float32Array(N).fill(4);
    this.held = new Float32Array(N);
    // Where it comes to lie once nobody pulls on it any more.
    this.curl = Float32Array.from(
      { length: N },
      (_, i) => 0.16 * sin(i * 0.43) + 0.1 * sin(i * 0.97 + 1),
    );
    this.pull = this.slack = 0;
    this.data = new Float32Array(N * 4);
    this.map = new THREE.DataTexture(
      this.data,
      N,
      1,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    const u = { uRope: { value: this.map } },
      hook = (m, normals) => {
        m.onBeforeCompile = (s) => {
          Object.assign(s.uniforms, u);
          s.vertexShader = s.vertexShader.replace(
            "#include <common>",
            `#include <common>\nvarying float vQ;${BEND}`,
          );
          const at =
            "vec3 rc,ru,rv;bend(position.x,rc,ru,rv);vQ=(position.x-" +
            `${MID}.)*${GAP};`;
          s.vertexShader = s.vertexShader.replace(
            "#include <begin_vertex>",
            `${normals ? "" : at}vec3 transformed=rc+ru*position.y+rv*position.z;`,
          );
          if (!normals) return;
          s.vertexShader = s.vertexShader.replace(
            "#include <beginnormal_vertex>",
            `${at}vec3 objectNormal=ru*normal.y+rv*normal.z;`,
          );
          // Tape: red in the middle, team colours where the decks end.
          s.fragmentShader = s.fragmentShader
            .replace(
              "#include <common>",
              "#include <common>\nvarying float vQ;",
            )
            .replace(
              "#include <map_fragment>",
              `#include <map_fragment>
              float m=abs(vQ),lum=diffuseColor.g;
              vec3 tape=m<.1?vec3(.62,.02,.02):vQ<0.?vec3(${rgb(0)}):vec3(${rgb(1)});
              if(m<.1||abs(m-3.)<.09)diffuseColor.rgb=tape*(.45+lum*1.1);
              diffuseColor.rgb*=.93+.09*sin(vQ*3.1)+.05*sin(vQ*7.7+1.);`,
            );
        };
        return m;
      },
      rgb = (t) =>
        new THREE.Color(TEAMS[t].hex)
          .toArray()
          .map((v) => v.toFixed(3))
          .join();
    const g = tier.pbr ? tube(0.13, 12, true) : tube(0.5, tier.shadow ? 8 : 6),
      p = { map: hemp() },
      m = hook(
        tier.pbr
          ? new THREE.MeshStandardMaterial({ ...p, roughness: 0.95 })
          : new THREE.MeshLambertMaterial(p),
        true,
      );
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = tier.shadow > 0;
    this.mesh.customDepthMaterial = hook(
      new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }),
    );
    this.owned = [g, m, p.map, this.map, this.mesh.customDepthMaterial];
  }
  // A place on the rope, `q` metres from its middle.
  at(q, out) {
    const f = clamp(q / GAP + MID, 0, N - 1.001),
      i = floor(f),
      k = f - i;
    return out.set(
      this.pull + q,
      this.y[i] + (this.y[i + 1] - this.y[i]) * k,
      this.z[i] + (this.z[i + 1] - this.z[i]) * k,
    );
  }
  kick(q, vy, vz) {
    const i = clamp(round(q / GAP) + MID, 1, N - 2);
    this.vy[i] += vy;
    this.vz[i] += vz;
  }
  update(dt, pull) {
    const { y, z, vy, vz, tight, heavy, held, data, deck, curl, slack } = this,
      steps = clamp(Math.ceil(dt * 120), 1, 8),
      h = dt / steps;
    this.pull = pull;
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < N; i++) {
        const a = max(0, i - 1),
          b = min(N - 1, i + 1),
          k = tight[i] / (GAP * GAP);
        let ay = k * (y[a] - 2 * y[i] + y[b]) - heavy[i] - 2.6 * vy[i];
        if (held[i]) ay += 900 * (held[i] - y[i]) - 46 * vy[i];
        vy[i] += ay * h;
        const rest = tight[i] < 20 ? slack * curl[i] : 0;
        vz[i] +=
          (k * (z[a] - 2 * z[i] + z[b]) - 30 * (z[i] - rest) - 4 * vz[i]) * h;
      }
      for (let i = 0; i < N; i++) {
        y[i] += vy[i] * h;
        z[i] += vz[i] * h;
        const x = abs(pull + (i - MID) * GAP),
          low = x > EDGE - 0.1 ? deck + THICK + 0.012 : 0;
        if (y[i] < low) ((y[i] = low), (vy[i] = 0), (vz[i] *= 0.9));
      }
    }
    for (let i = 0; i < N; i++) {
      data[i * 4] = pull + (i - MID) * GAP;
      data[i * 4 + 1] = y[i];
      data[i * 4 + 2] = z[i];
    }
    this.map.needsUpdate = true;
  }
}

// Bodies ---------------------------------------------------------------------
// These skeletons have no finger bones, so a hand that holds something gets its
// own copy of the mesh with the fingers wrapped round a bar as thick as the rope.
// The bar crosses the palm at an angle, from the forefinger to the heel.
const KNUCKLE = 0.074,
  CURL = 0.047,
  BAR = { x: 0.08, y: 0.06, turn: 0.4 },
  fists = new WeakMap();
function fist(mesh) {
  const src = mesh.geometry,
    done = fists.get(src);
  if (done !== undefined) return done;
  const g = new THREE.BufferGeometry(),
    { position, normal, skinIndex, skinWeight } = src.attributes,
    P = new Float32Array(position.count * 3),
    Q = new Float32Array(position.count * 3),
    bones = mesh.skeleton.bones,
    into = [],
    p = new V3(),
    n = new V3();
  for (const [s, name] of [
    [-1, "Bip01_L_Hand"],
    [1, "Bip01_R_Hand"],
  ]) {
    const i = bones.findIndex((b) => b.name === name);
    if (i < 0) continue;
    const m = mesh.skeleton.boneInverses[i].clone().multiply(mesh.bindMatrix);
    into.push([i, s, m, m.clone().invert()]);
  }
  const ct = cos(BAR.turn),
    st = sin(BAR.turn);
  let any = false;
  for (let k = 0; k < position.count; k++) {
    p.fromBufferAttribute(position, k);
    n.fromBufferAttribute(normal, k);
    for (const [i, s, m, back] of into) {
      let w = 0;
      for (let c = 0; c < 4; c++)
        if (skinIndex.getComponent(k, c) === i)
          w += skinWeight.getComponent(k, c);
      if (w < 0.6) continue;
      any = true;
      p.applyMatrix4(m);
      n.transformDirection(m);
      // u runs along the bar, v across it toward the fingertips.
      const u = p.x * st + p.z * s * ct,
        v = p.x * ct - p.z * s * st,
        a = clamp((v - KNUCKLE) / CURL, 0, 2.7);
      if (a > 0) {
        const r = max(THICK + 0.002, CURL - (p.y - (BAR.y - CURL))),
          v2 = KNUCKLE + r * sin(a),
          nv = n.x * ct - n.z * s * st,
          nu = n.x * st + n.z * s * ct,
          nv2 = nv * cos(a) - n.y * sin(a);
        p.set(u * st + v2 * ct, BAR.y - r * cos(a), (u * ct - v2 * st) * s);
        n.set(
          nu * st + nv2 * ct,
          nv * sin(a) + n.y * cos(a),
          (nu * ct - nv2 * st) * s,
        );
      }
      p.applyMatrix4(back);
      n.transformDirection(back);
    }
    p.toArray(P, k * 3);
    n.toArray(Q, k * 3);
  }
  // Heads and hair have no hands in them.
  if (!any) {
    fists.set(src, null);
    return null;
  }
  Object.assign(g.attributes, src.attributes, {
    position: new THREE.BufferAttribute(P, 3),
    normal: new THREE.BufferAttribute(Q, 3),
  });
  g.index = src.index;
  g.groups = src.groups;
  // Everything but the two new arrays belongs to the original.
  g.free = () => {
    fists.delete(src);
    g.attributes = {
      position: g.attributes.position,
      normal: g.attributes.normal,
    };
    g.index = null;
    g.dispose();
  };
  fists.set(src, g);
  return g;
}

const M = new THREE.Matrix4(),
  T = new THREE.Quaternion(),
  X = new V3(),
  Y = new V3(),
  Z = new V3(),
  D = new V3(),
  F = new V3(),
  G = new V3(),
  K = new V3(),
  UP = new V3(0, 1, 0);
// Poses a contestant bone by bone. Everything is given in world directions and
// measured from the person's own spot on the floor. A trunk bone points up with
// its second axis forward; a limb bone points at the next joint.
class Rig {
  constructor(person) {
    this.person = person;
    this.body = person.body;
    this.turn = new THREE.Quaternion();
    this.j = {};
    for (const n of [
      "Pelvis",
      "Spine",
      "Spine1",
      "Spine2",
      "Neck",
      "Head",
      ...["L_", "R_"].flatMap((s) =>
        [
          "Clavicle",
          "UpperArm",
          "Forearm",
          "Hand",
          "Thigh",
          "Calf",
          "Foot",
          "Toe0",
        ].map((b) => s + b),
      ),
    ]) {
      const bone = person.body.getObjectByName("Bip01_" + n);
      this.j[n] = {
        bone,
        q: new THREE.Quaternion(),
        was: new THREE.Quaternion(),
        at: new V3(),
        len: bone.position.length(),
      };
    }
    this.hip = new V3();
    const j = this.j;
    this.arm = j.L_Forearm.len + j.L_Hand.len;
    // How tall this body is next to the one the poses were drawn for.
    this.size = (j.L_Calf.len + j.L_Foot.len) / 0.796;
    this.meshes = [];
    person.body.traverse((o) => {
      const g = o.isSkinnedMesh && fist(o);
      if (!g) return;
      this.meshes.push([o, o.geometry]);
      o.geometry = g;
    });
  }
  release() {
    for (const [o, g] of this.meshes) o.geometry = g;
  }
  // Call after person.place(): undoes the tilt that running adds.
  begin() {
    this.person.tilt.rotation.x = 0;
    this.person.tilt.position.set(0, 0, 0);
    this.turn.copy(this.person.root.quaternion);
  }
  // Remembers this pose; fade() goes back to it by `w` after the next one.
  keep() {
    for (const n in this.j) this.j[n].was.copy(this.j[n].bone.quaternion);
    this.hip.copy(this.j.Pelvis.bone.position);
  }
  fade(w) {
    for (const n in this.j) this.j[n].bone.quaternion.slerp(this.j[n].was, w);
    this.j.Pelvis.bone.position.lerp(this.hip, w);
  }
  basis(n, parent, x, y, z) {
    this.j[n].q.setFromRotationMatrix(M.makeBasis(x, y, z));
    this.write(n, parent);
  }
  // Every change to a bone also works out its angles, so touch it only once.
  write(n, parent) {
    const { q, bone } = this.j[n];
    T.copy(parent ? this.j[parent].q : this.turn).invert();
    bone.quaternion.copy(T.multiply(q));
  }
  joint(n, parent) {
    const j = this.j[n],
      k = this.j[parent];
    return j.at.copy(j.bone.position).applyQuaternion(k.q).add(k.at);
  }
  hips(at, up, front) {
    const { bone, at: p } = this.j.Pelvis;
    p.copy(at);
    bone.position.copy(at).applyQuaternion(T.copy(this.turn).invert());
    this.link("Pelvis", null, up, front);
  }
  link(n, parent, up, front) {
    if (parent) this.joint(n, parent);
    X.copy(up).normalize();
    Y.copy(front).addScaledVector(X, -front.dot(X)).normalize();
    this.basis(n, parent, X, Y, Z.crossVectors(X, Y));
  }
  // Move the whole trunk without turning it.
  shift(v) {
    const { bone, at } = this.j.Pelvis;
    at.add(v);
    bone.position.copy(at).applyQuaternion(T.copy(this.turn).invert());
    for (const n of [
      "Spine",
      "Spine1",
      "Spine2",
      "Neck",
      "Head",
      "L_Clavicle",
      "R_Clavicle",
    ])
      this.j[n].at.add(v);
  }
  // Collar bones: out to the side, `reach` forward and `rise` up.
  shoulder(S, reach, rise = -0.1) {
    const { q } = this.j.Spine2,
      s = S === "L_" ? 1 : -1;
    this.joint(S + "Clavicle", "Neck");
    F.set(0, 1, 0).applyQuaternion(q);
    X.set(rise, reach, s).applyQuaternion(q).normalize();
    Y.copy(F).negate().addScaledVector(X, F.dot(X)).normalize();
    this.basis(S + "Clavicle", "Neck", X, Y, Z.crossVectors(X, Y));
    this.joint(S + "UpperArm", S + "Clavicle");
  }
  // Two bones and a hinge that bends toward `pole`.
  limb(a, b, c, parent, to, pole) {
    const p = this.joint(a, parent),
      l1 = this.j[b].len,
      l2 = this.j[c].len,
      d = clamp(
        D.subVectors(to, p).length(),
        abs(l1 - l2) + 0.03,
        (l1 + l2) * 0.998,
      );
    D.normalize();
    F.copy(pole).addScaledVector(D, -pole.dot(D)).normalize();
    Z.crossVectors(D, F);
    const k = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    X.copy(D)
      .multiplyScalar(k)
      .addScaledVector(F, sqrt(1 - k * k));
    this.basis(a, parent, X, Y.crossVectors(Z, X), Z);
    const elbow = this.j[b].at.copy(p).addScaledVector(X, l1);
    X.copy(p).addScaledVector(D, d).sub(elbow).divideScalar(l2);
    this.basis(b, a, X, Y.crossVectors(Z, X), Z);
    this.j[c].at.copy(elbow).addScaledVector(X, l2);
  }
  // Closes a hand round a bar through `grip`; `along` leaves on the thumb side
  // and `palm` is the side the palm is on. Returns how far out of reach it was.
  wrist(S, grip, along, palm, out) {
    const s = S === "L_" ? -1 : 1,
      shoulder = this.j[S + "UpperArm"].at;
    // Roll and cock the hand so that the wrist stays as straight as it can.
    D.subVectors(grip, shoulder).normalize();
    out.y.copy(palm).addScaledVector(D, -0.75 * D.dot(palm));
    out.y.addScaledVector(along, -out.y.dot(along)).normalize();
    F.crossVectors(out.y, along).multiplyScalar(s);
    const a = Math.atan2(D.dot(along), D.dot(F)),
      k = BAR.turn + clamp((a - BAR.turn) * 0.6, -0.3, 0.3);
    out.x.copy(F).multiplyScalar(cos(k)).addScaledVector(along, sin(k));
    out.z.crossVectors(out.x, out.y);
    out.at
      .copy(grip)
      .addScaledVector(out.x, -BAR.x)
      .addScaledVector(out.y, -BAR.y);
    return D.subVectors(out.at, shoulder).length() - this.arm * 0.99;
  }
  grasp(S, w, pole) {
    this.limb(
      S + "UpperArm",
      S + "Forearm",
      S + "Hand",
      S + "Clavicle",
      w.at,
      pole,
    );
    // Half of the wrist's twist happens in the forearm.
    const q = this.j[S + "Forearm"].q;
    X.set(1, 0, 0).applyQuaternion(q);
    Y.set(0, S === "L_" ? 1 : -1, 0).applyQuaternion(q);
    const a = Math.atan2(F.crossVectors(Y, w.z).dot(X), Y.dot(w.z));
    q.multiply(T.setFromAxisAngle(F.set(1, 0, 0), clamp(a * 0.55, -1.3, 1.3)));
    this.write(S + "Forearm", S + "UpperArm");
    this.basis(S + "Hand", S + "Forearm", w.x, w.y, w.z);
  }
  // A foot whose ankle stands over `sole` when flat; `heel` rolls it onto the toes.
  foot(S, sole, toe, heel, pole) {
    const c = cos(heel),
      s = sin(heel);
    G.copy(sole)
      .addScaledVector(toe, 0.136 - 0.136 * c + 0.102 * s)
      .addScaledVector(UP, 0.102 * c + 0.136 * s);
    this.limb(S + "Thigh", S + "Calf", S + "Foot", "Spine", G, pole);
    X.copy(UP).multiplyScalar(-c).addScaledVector(toe, -s);
    Y.copy(toe).multiplyScalar(c).addScaledVector(UP, -s);
    this.basis(S + "Foot", S + "Calf", X, Y, Z.crossVectors(X, Y));
    this.basis(S + "Toe0", S + "Foot", toe, UP, Z.crossVectors(toe, UP));
  }
}
const grip = () => ({ at: new V3(), x: new V3(), y: new V3(), z: new V3() });

// Scratch for the poses.
const A = new V3(),
  B = new V3(),
  up = new V3(),
  front = new V3(),
  at = new V3(),
  pole = new V3(),
  along = new V3(),
  palm = new V3(),
  toe = new V3(),
  g1 = grip(),
  g2 = grip();
// Someone on the rope. A runs along it toward the other team, B across to it.
class Puller {
  constructor(person, slot, spots) {
    this.person = person;
    this.slot = slot;
    this.rig = new Rig(person);
    [this.x, , this.z] = spots[slot];
    this.to = teamOf(slot) ? -1 : 1;
    this.side = sign(this.z);
    // The hand and foot nearer the water.
    this.lead = this.to * this.side > 0 ? "R_" : "L_";
    this.rear = this.lead === "R_" ? "L_" : "R_";
    this.odd = ((slot * 0.618) % 1) - 0.5;
    this.form = 0.6;
    this.slip = this.strain = this.gone = this.glad = this.effort = 0;
    this.owed = 0;
    this.turn = slot % 2 > 0;
    this.from = -1e9;
    this.feet = [0, 1].map(() => ({ x: null, a: 0, t: 1, up: 0 }));
    // Where the two hands are along the rope.
    this.holds = [
      this.x - this.to * (0.07 + this.odd * 0.04),
      this.x - this.to * (0.37 + this.odd * 0.05),
    ];
  }
  // `v`: {tick, pull, speed, go, won, lost, since, fx, deck, rope}
  update(dt, v) {
    const { rig, to, side } = this,
      root = this.person.root.position,
      { tick } = v,
      b = beat(tick - this.odd * 3);
    // The body follows the drum; the player's own follows the button.
    const own = this.me && v.go > 0.5,
      start = own ? this.from : b.n < 0 ? -1e9 : b.at - 1.5,
      gap = (b.next - b.at) / TICK,
      s = (tick - start) / TICK;
    let e = smooth(0, 0.13, s) * (1 - smooth(0.3, max(0.44, gap * 0.8), s));
    // A breath in just before the beat.
    const ready = v.go * smooth(0.2, 0.02, (b.next - tick) / TICK);
    e *= v.go * (1 - v.won) * (0.3 + 0.7 * this.form);
    this.effort = e;
    const own1 = -to * v.speed,
      lose = v.go * (1 - v.won) * clamp(-own1 * 0.9 - 0.05, 0, 1);
    this.strain = ease(this.strain, max(lose, v.danger[to > 0 ? 0 : 1]), 5, dt);
    this.slip = ease(this.slip, 0, 6, dt);
    this.gone = ease(this.gone, v.lost ? 1 : 0, 9, dt);
    this.glad = ease(
      this.glad,
      v.won && v.since > 1.1 + this.odd * 0.5 ? 1 : 0,
      5,
      dt,
    );
    const { slip, strain, gone, glad } = this;
    rig.begin();
    if (glad > 0.98) return this.cheer(v);
    const g = ease(0, 1, 1, v.go * 3),
      k = rig.size,
      hold = g * (1 - glad),
      shake =
        (0.004 * e + 0.007 * strain * g) * sin(tick * 0.83 + this.slot * 2.1),
      stagger = v.won * (1 - glad) * smooth(4.5, 0.6, v.since);
    A.set(to, 0, 0);
    B.set(0, 0, -side);
    const lean = (angle, across = 0) =>
        up
          .set(0, 1, 0)
          .addScaledVector(A, -tan(angle))
          .addScaledVector(B, across)
          .normalize(),
      face = (phi) =>
        front.copy(A).multiplyScalar(cos(phi)).addScaledVector(B, sin(phi)),
      // From leaning back on the rope to being dragged along by it.
      way = (a, b) => lerp(a, b, gone);
    const low = way(
        lerp(0.05, 0.32, hold) +
          0.16 * e +
          0.08 * strain * g -
          0.06 * ready -
          0.2 * slip,
        -0.35,
      ),
      high = way(
        lerp(0.02, 0.5, hold) +
          0.21 * e +
          0.1 * strain * g -
          0.12 * ready -
          0.32 * slip,
        -0.62,
      ),
      sink = (0.03 * hold + 0.07 * e + 0.05 * strain * g + 0.05 * stagger) * k;
    at.set(0, 0, 0)
      .addScaledVector(
        A,
        way(lerp(-0.03, -0.24, hold) - 0.12 * e + 0.08 * slip, 0.12),
      )
      .addScaledVector(B, lerp(0.02, 0.08, hold))
      .addScaledVector(
        UP,
        0.878 * k - 0.05 * hold - sink - 0.05 * gone + shake,
      );
    const turned = lerp(0.55, 0.92, hold);
    rig.hips(at, lean(low, 0.02), face(turned));
    rig.link(
      "Spine",
      "Pelvis",
      lean(lerp(low, high, 0.35), 0.04),
      face(turned - 0.04),
    );
    rig.link(
      "Spine1",
      "Spine",
      lean(lerp(low, high, 0.7), 0.06),
      face(turned - 0.1),
    );
    rig.link(
      "Spine2",
      "Spine1",
      lean(high, 0.07),
      face(turned - 0.16 + shake * 3),
    );
    rig.link(
      "Neck",
      "Spine2",
      lean(high * 0.6 - 0.24, 0.04),
      face(turned * 0.5),
    );
    rig.link(
      "Head",
      "Neck",
      lean(high * 0.2 - 0.1 + 0.16 * e - 0.08 * ready, -0.05 * strain),
      face(0.12 + 0.1 * this.odd),
    );
    // Hands first: if a shoulder is too far off, the whole trunk comes along.
    const { lead, rear } = this;
    rig.shoulder(lead, 0.45);
    rig.shoulder(rear, 0.15);
    for (const [w, S, d] of [
      [g1, lead, this.reach(v.rope, 0, lead, g1, B, 1)],
      [g2, rear, this.reach(v.rope, 1, rear, g2, B, -1)],
    ])
      if (d > 0) {
        D.subVectors(w.at, rig.j[S + "UpperArm"].at)
          .normalize()
          .multiplyScalar(d);
        rig.shift(D);
        rig.joint(lead + "UpperArm", lead + "Clavicle");
        rig.joint(rear + "UpperArm", rear + "Clavicle");
      }
    pole
      .copy(UP)
      .multiplyScalar(-0.8)
      .addScaledVector(B, -0.5)
      .addScaledVector(A, -0.15);
    rig.grasp(lead, g1, pole);
    pole
      .copy(A)
      .multiplyScalar(-0.4)
      .addScaledVector(UP, -0.9)
      .addScaledVector(B, 0.1);
    rig.grasp(rear, g2, pole);
    // Feet stay where they were put until the body has moved on.
    this.feet.forEach((f, i) => {
      const other = this.feet[1 - i],
        home = root.x + to * (i ? -0.22 - 0.3 * gone : 0.24),
        back = (home - (f.x ??= home)) * -to;
      if (f.t < 1) {
        f.t = min(1, f.t + dt / (abs(v.speed) > 1 ? 0.13 : 0.2));
        f.x = lerp(
          f.a,
          home - to * clamp(abs(v.speed) * 0.09, 0, 0.12) * sign(own1),
          smooth(0, 1, f.t),
        );
        f.up = sin(PI * f.t) * 0.075;
      } else if (back > 0.11 + 0.05 * i && other.t >= 1)
        ((f.t = 0), (f.a = f.x));
      else if (back < -0.08) {
        // Dragged: the soles skid over the mat.
        const x = home + to * -0.08;
        if (
          v.fx &&
          abs(v.speed) > 0.9 &&
          (f.dust = (f.dust || 0) + dt) > 0.12
        ) {
          f.dust = 0;
          v.fx.dust({ x, y: v.deck, z: root.z }, 1);
        }
        f.x = x;
      }
      if (abs(f.x - home) > 0.5) f.x = home;
      const S = i ? rear : lead,
        turn = i ? 1.25 : 0.62;
      at.set(f.x - root.x, f.up, side * (i ? -0.05 : 0.03));
      toe.copy(A).multiplyScalar(cos(turn)).addScaledVector(B, sin(turn));
      pole
        .copy(toe)
        .multiplyScalar(0.8)
        .addScaledVector(UP, 0.35)
        .addScaledVector(A, 0.25);
      rig.foot(
        S,
        at,
        toe,
        f.up * 5 + (i ? 0.12 * hold + 0.25 * gone : 0),
        pole,
      );
    });
    if (glad > 0.02) {
      rig.keep();
      this.cheer(v);
      rig.fade(1 - smooth(0, 1, glad));
    }
  }
  // Won: hopping on the spot with a fist or two in the air, toward the camera.
  cheer({ since }) {
    const { rig, to, odd } = this,
      k = rig.size,
      t = (since * (1.8 + odd * 0.4) + 5 + odd) % 1,
      dip = t < 0.45 ? sin((t / 0.45) * PI) : 0,
      hop = t < 0.45 ? 0 : sin(((t - 0.45) / 0.55) * PI),
      air = hop * (0.16 + 0.12 * odd),
      way = this.slot % 3,
      lean = (a) => up.copy(UP).addScaledVector(A, a).normalize();
    A.set(to * (0.55 + odd * 0.8), 0, 1).normalize();
    B.crossVectors(A, UP);
    at.set(0, (0.885 - 0.1 * dip) * k + air, 0);
    rig.hips(at, lean(0.02 + 0.14 * dip), A);
    rig.link("Spine", "Pelvis", lean(0.12 * dip), A);
    rig.link("Spine1", "Spine", lean(-0.04 + 0.12 * dip), A);
    rig.link("Spine2", "Spine1", lean(-0.1 + 0.14 * dip), A);
    rig.link("Neck", "Spine2", lean(0.04), A);
    rig.link("Head", "Neck", lean(-0.08 * hop), A);
    for (const [S, s, w] of [
      ["L_", -1, g1],
      ["R_", 1, g2],
    ]) {
      // Both arms up, one up and one tucked in, or both wide.
      const bent = way === 1 && s === to;
      rig.shoulder(S, 0.05, bent ? -0.1 : 0.4);
      K.copy(B).multiplyScalar(s * [0.36, 0.27, 0.56][way]);
      if (bent) K.addScaledVector(A, 0.28).y = (1.14 + 0.1 * hop) * k + air;
      else
        K.addScaledVector(A, 0.1).y =
          (way === 2 ? 1.92 : 2.06) * k - 0.2 * dip + air;
      if (bent) along.copy(UP).addScaledVector(A, -0.3).normalize();
      else along.copy(B).multiplyScalar(-s);
      if (bent) palm.copy(B).multiplyScalar(-s);
      else palm.copy(A);
      const far = rig.wrist(S, K, along, palm, w);
      if (far > 0)
        w.at.addScaledVector(
          D.subVectors(w.at, rig.j[S + "UpperArm"].at).normalize(),
          -far,
        );
      pole
        .copy(B)
        .multiplyScalar(s)
        .addScaledVector(UP, bent ? -1 : -0.3)
        .addScaledVector(A, bent ? -0.4 : 0.25);
      rig.grasp(S, w, pole);
      toe
        .copy(A)
        .addScaledVector(B, s * 0.35)
        .normalize();
      at.copy(B).multiplyScalar(s * 0.13).y = air;
      rig.foot(S, at, toe, 0.75 * hop, pole.copy(toe).addScaledVector(UP, 0.3));
    }
  }
  // Where a hand has to be; `s` says which side of the rope its palm comes from.
  reach(rope, i, S, w, B, s) {
    const q = this.holds[i],
      root = this.person.root.position;
    rope.at(q - 0.06, along);
    rope.at(q + 0.06, K);
    along.subVectors(K, along).multiplyScalar(this.to).normalize();
    rope.at(q, K).sub(root);
    palm.copy(B).multiplyScalar(s).addScaledVector(UP, 0.15);
    return this.rig.wrist(S, K, along, palm, w);
  }
}

// The drummer stands with their back to us, so both arms show the beat coming.
// Once somebody has won they play a roll: seconds, and strokes in each.
const ROLL = 1.7,
  STROKES = 11;
class Drummer {
  constructor(scene, course, tier, avatar) {
    const p = course.parts.find((p) => p.drum);
    this.floor = p.p[1] + p.s[1];
    this.face = p.p[2] + p.drum.z + p.drum.R * 0.69;
    this.high = p.drum.y;
    this.person = new Person(scene, avatar);
    this.person.visible = false;
    this.wood = new THREE.MeshLambertMaterial({ color: 0xd9b98a });
    this.shape = new THREE.CylinderGeometry(0.018, 0.021, 0.5, 7).translate(
      0,
      0.15,
      0,
    );
    this.holds = [grip(), grip()];
    this.person.load(tier.chars, tier.shadow > 0, !tier.pbr).then(() => {
      if (this.dead) return;
      this.person.visible = this.on = true;
    });
  }
  arm() {
    this.rig = new Rig(this.person);
    // Sticks lie along the bar the fists were closed on.
    this.sticks = ["L_", "R_"].map((S) => {
      const o = new THREE.Mesh(this.shape, this.wood),
        s = S === "L_" ? -1 : 1;
      o.position.set(BAR.x, BAR.y, 0);
      o.quaternion.setFromUnitVectors(
        UP,
        F.set(sin(BAR.turn), 0, s * cos(BAR.turn)),
      );
      o.castShadow = this.person.lit;
      this.rig.j[S + "Hand"].bone.add(o);
      return o;
    });
  }
  // `over`: seconds since somebody won, or -1.
  update(dt, tick, over) {
    if (!this.on) return;
    if (!this.rig) this.arm();
    const { person, rig } = this;
    person.update(dt, { speed: 0, air: false, vy: 0 });
    person.place(0, this.floor, this.face + 0.8, PI, this.floor);
    const b = beat(tick),
      since = (tick - b.at) / TICK,
      left = (b.next - tick) / TICK,
      last = over - ROLL,
      // Arms at rest until the count-in and after the last blow.
      busy = over < 0 ? smooth(4, 44, tick) : smooth(0.9, 0.3, last),
      // Per hand: 1 with the stick on the skin, 0 raised.
      hit = [0, 1].map((i) =>
        over < 0
          ? max(
              b.n < 0 ? 0 : 1 - smooth(0, 0.3, since),
              clamp(1 - left / 0.13) ** 2,
            )
          : last > -0.12
            ? last < 0
              ? clamp(1 + last / 0.12)
              : 1 - smooth(0, 0.35, last)
            : 0.72 + 0.28 * sin(PI * STROKES * over + i * PI),
      ),
      down = (hit[0] + hit[1]) / 2,
      lift = busy * (1 - down),
      k = rig.size;
    rig.begin();
    A.set(0, 0, -1);
    const lean = (a) =>
      up
        .set(0, 1, 0)
        .addScaledVector(A, a * busy)
        .normalize();
    at.set(0, (0.87 - busy * (0.04 + 0.08 * down)) * k, 0.06 * lift);
    rig.hips(at, lean(0.06 + 0.14 * down), A);
    rig.link("Spine", "Pelvis", lean(0.16 * down), A);
    rig.link("Spine1", "Spine", lean(-0.08 + 0.24 * down), A);
    rig.link("Spine2", "Spine1", lean(-0.16 + 0.36 * down), A);
    rig.link("Neck", "Spine2", lean(0.1 + 0.2 * down), A);
    rig.link("Head", "Neck", lean(0.12 + 0.1 * down), A);
    ["L_", "R_"].forEach((S, i) => {
      // Facing away from us, their left is our left.
      const s = i ? 1 : -1,
        w = this.holds[i],
        d = hit[i];
      rig.shoulder(S, busy * (0.35 * d - 0.1));
      K.set(
        s * lerp(0.36, 0.2, d),
        lerp(1.98, 1.34, d) * k,
        lerp(0.06, -0.42, d),
      );
      along.set(
        -s * lerp(0.28, 0.1, d),
        lerp(0.72, 0.38, d),
        lerp(0.7, -0.92, d),
      );
      if (busy < 1) {
        K.lerp(F.set(s * 0.27, 0.92 * k, -0.2), 1 - busy);
        along.lerp(F.set(-s * 0.25, -0.35, -0.9), 1 - busy);
      }
      along.normalize();
      palm.set(-s, 0.1, 0);
      const far = rig.wrist(S, K, along, palm, w);
      if (far > 0)
        w.at.addScaledVector(
          D.subVectors(w.at, rig.j[S + "UpperArm"].at).normalize(),
          -far,
        );
      rig.grasp(S, w, pole.set(s * 0.9, -0.5 + 0.35 * lift, 0.2));
    });
    for (const [S, s] of [
      ["L_", -1],
      ["R_", 1],
    ]) {
      toe.set(s * 0.45, 0, -1).normalize();
      at.set(s * 0.27, 0, s * 0.12);
      rig.foot(S, at, toe, 0, pole.copy(toe).addScaledVector(UP, 0.3));
    }
  }
  dispose() {
    this.dead = true;
    const fists = this.rig?.meshes.map(([o]) => o.geometry);
    this.rig?.release();
    fists?.forEach((g) => g.free?.());
    this.sticks?.forEach((o) => o.removeFromParent());
    this.shape.dispose();
    this.wood.dispose();
    this.person.dispose();
  }
}

// Where the camera stands in a wide window, a normal one, a square and a tall
// one: how far round toward the player's own end (radians), how far away and how
// high above what it looks at, that point (metres toward the own end, above the
// deck, across) and the lens. Tall screens look down the rope from behind.
const SHOTS = [
    {
      is: 2.16,
      turn: 0.44,
      dist: 11.2,
      high: 1.6,
      x: 2.8,
      y: 0.6,
      z: 0,
      fov: 40,
    },
    {
      is: 1.6,
      turn: 0.52,
      dist: 12.6,
      high: 1.9,
      x: 3.2,
      y: 0.65,
      z: -0.2,
      fov: 43,
    },
    {
      is: 1,
      turn: 0.86,
      dist: 13.4,
      high: 2.6,
      x: 3,
      y: 0.5,
      z: -0.5,
      fov: 50,
    },
    {
      is: 0.48,
      turn: 1.34,
      dist: 14.6,
      high: 3.2,
      x: 3.1,
      y: 0.05,
      z: -0.9,
      fov: 53,
    },
  ],
  framed = (aspect) => {
    const i = SHOTS.findIndex(
        (s, i) => i && (aspect >= s.is || i === SHOTS.length - 1),
      ),
      a = SHOTS[i - 1],
      b = SHOTS[i],
      k = clamp((a.is - aspect) / (a.is - b.is));
    return Object.fromEntries(
      Object.keys(a).map((n) => [n, lerp(a[n], b[n], k)]),
    );
  };

export class TugView {
  constructor(scene) {
    this.scene = scene;
    this.group = null;
    this.focus = new V3();
  }
  build(course, tier) {
    this.dispose();
    this.course = course;
    this.deck = course.topY;
    this.still = calm();
    this.group = new THREE.Group();
    this.rope = new Rope(course, tier);
    this.motion = new RopeMotion(reachOf(course));
    this.crew = new Map();
    this.owned = [...this.rope.owned];
    this.hit = { value: 0 };
    const canvas = sheet(tier.tex > 512 ? 1 : 0.5),
      map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = tier.shadow ? 8 : 4;
    // The first round of a visit can get here before the lettering has loaded.
    if (!document.fonts.check('900 20px "Barlow Condensed"'))
      document.fonts.load('italic 900 20px "Barlow Condensed"').then(
        () => {
          if (map !== this.map) return;
          map.image = sheet(tier.tex > 512 ? 1 : 0.5);
          map.needsUpdate = true;
        },
        () => {},
      );
    this.map = map;
    const p = { map, vertexColors: true, side: THREE.DoubleSide },
      print = tier.pbr
        ? new THREE.MeshStandardMaterial({ ...p, roughness: 0.9 })
        : new THREE.MeshLambertMaterial(p);
    print.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime, uHit: this.hit });
      s.vertexShader = s.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute float sway;uniform float uTime,uHit;",
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float wind=max(sway,0.),wet=step(sway,-1.5);
          transformed.z+=sin(uTime*4.4+wind*6.+position.x*2.+position.y)*wind*.15;
          transformed.x-=wind*wind*(.05+.04*sin(uTime*1.7+position.x));
          transformed.z+=(1.-wet)*min(sway,0.)*uHit;
          transformed.y+=wet*(sin(uTime*1.7+position.x*1.3)*.035+sin(uTime*2.6-position.x*2.1)*.02);`,
        );
    };
    const mesh = new THREE.Mesh(dressing(course), print);
    // The flag over the middle hangs from the rope and points at the water.
    const cloth = new THREE.PlaneGeometry(1, 1, 10, 9),
      C = cloth.attributes.position,
      red = p2(tier, { map, side: THREE.DoubleSide });
    for (let i = 0; i < C.count; i++) {
      const k = 0.5 - C.getY(i),
        u = C.getX(i) * (1 - 0.97 * k);
      cloth.attributes.uv.setXY(i, 0.5 + u, 1 - k);
      C.setXYZ(
        i,
        u * 0.78,
        -FLAG * k,
        sin(u * 8 + k * 4) * 0.055 * (0.2 + k) * (1 - 0.6 * k),
      );
    }
    onSheet(cloth, AREA.flag).computeVertexNormals();
    this.swing = { value: new V3() };
    red.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTime, uSwing: this.swing });
      s.vertexShader = s.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform float uTime;uniform vec3 uSwing;",
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float k=-position.y/${FLAG};
          transformed.x+=uSwing.x*k*k+sin(uTime*3.+k*3.)*k*.02;
          transformed.z+=uSwing.y*k+sin(uTime*5.-k*4.+position.x*6.)*k*.07;
          transformed.y+=(uSwing.x*uSwing.x)*k*.3;
          // On the deck it lies in a heap.
          float low=max(0.,uSwing.z-transformed.y);
          transformed+=low*vec3(position.x<0.?-.3:.3,1.,.7+sin(position.x*30.)*.2);`,
        );
    };
    this.flag = new THREE.Mesh(cloth, red);
    this.tilt = { x: 0, v: 0, was: 0 };
    for (const o of [mesh, this.flag])
      o.castShadow = o.receiveShadow = tier.shadow > 0;
    this.group.add(mesh, this.rope.mesh, this.flag);
    this.scene.add(this.group);
    this.owned.push(map, mesh.geometry, print, cloth, red);
    this.tier = tier;
    this.drummer = null;
    this.fists = [];
    this.own = hands();
    this.sides = Array(2 * SIDE).fill(false);
    this.me = null;
    this.drummed = -2;
    this.rolled = false;
    this.heard = -1;
    this.punch = this.zoom = 0;
    this.cam = null;
    this.calmed = -1;
  }
  // The local player pressed Jump.
  press(tick) {
    const b = beat(tick),
      n = b.next - tick < tick - b.at ? b.n + 1 : b.n,
      again = n >= 0 && this.own.n >= n,
      q = tap(this.own, tick),
      me = this.me && this.crew.get(this.me);
    if (me) {
      me.from = tick;
      me.form = [0.15, 0.6, 1][q];
      if (!q) me.slip = 0.7;
    }
    this.ring?.press(tick, q, again);
    return q;
  }
  hud(root) {
    this.ring?.dispose();
    this.ring = new Ring(root);
  }
  // How tight each stretch of the rope is, and who holds it where.
  spans(taut = 0, won = null) {
    const { tight, heavy, held } = this.rope,
      on = [...this.crew.values()].filter((p) => p.glad < 0.3),
      end = [0, 0];
    for (const p of on) {
      const t = p.to > 0 ? 0 : 1;
      end[t] = max(end[t], abs(p.holds[1]));
    }
    held.fill(0);
    for (const p of on) {
      const a = min(...p.holds) - 0.13,
        b = max(...p.holds) + 0.13,
        h = this.deck + (p.high ?? GRIP);
      for (let i = Math.ceil(a / GAP + MID); i <= floor(b / GAP + MID); i++)
        held[i] = h;
    }
    const front = min(...on.map((p) => abs(p.holds[0])), 99);
    for (let i = 0; i < N; i++) {
      const q = (i - MID) * GAP,
        mine = end[q < 0 ? 0 : 1],
        other = end[q < 0 ? 1 : 0],
        // Held from both ends, or hanging from one.
        between = mine && other && abs(q) <= mine,
        loose = !between && !(mine && abs(q) <= mine && abs(q) >= front);
      tight[i] = between
        ? abs(q) < front
          ? 230 + 190 * taut
          : 70
        : loose
          ? won === null
            ? 7
            : 16
          : 70;
      heavy[i] = between && abs(q) < front ? 4 : 9.8;
    }
  }
  // crew: [{slot, person, me}] for everyone still on the rope.
  update(dt, { tick, state, crew = [], audio, fx }) {
    if (!this.group) return;
    dt = min(dt, 0.1);
    const { rope, motion, course, tier } = this,
      won = state?.winner ?? null,
      since = won === null ? 0 : (tick - state.wonAt) / TICK,
      reach = motion.reach;
    motion.update(dt, tick, state);
    const { pull, speed } = motion,
      b = beat(tick),
      fresh = state && state.n !== this.heard;
    this.now = { tick, pull, speed, won, since };
    const seen = new Set();
    this.me = null;
    for (const { slot, person, me } of crew) {
      if (!person?.bones) continue;
      let p = this.crew.get(person);
      if (p && (p.slot !== slot || p.rig.body !== person.body)) {
        p.rig.release();
        p = null;
      }
      if (!p) {
        p = new Puller(person, slot, course.checkpoints[0].spots);
        for (const [o] of p.rig.meshes) this.fists.push(o.geometry);
        this.crew.set(person, p);
      }
      seen.add(person);
      if (!this.sides[slot]) {
        this.sides[slot] = true;
        if (this.ring) this.ring.beaten = null;
      }
      p.me = me;
      if (me) this.me = person;
      if (fresh && state.n >= 0 && !me) {
        p.want = [0.1, 0.6, 1][state.last[slot]];
        if (!state.last[slot]) p.slip = max(p.slip, 0.55);
      }
      if (me && b.n > this.own.n && tick - b.at > 14)
        p.form = ease(p.form, 0.1, 8, dt);
      else if (!me) p.form = ease(p.form, p.want ?? 0.6, 10, dt);
    }
    for (const [person, p] of this.crew)
      if (!seen.has(person)) {
        p.rig.release();
        this.crew.delete(person);
      }
    if (fresh) this.heave(state, tick, audio);
    const go = clamp((tick + 40) / 50),
      v = {
        tick,
        pull,
        speed,
        go,
        since,
        fx: this.still ? null : fx,
        deck: this.deck,
        rope,
        danger: [0, 1].map((t) =>
          won === null ? smooth(0.45, 1, (t ? -pull : pull) / reach) : 0,
        ),
      };
    // Rope first, then the hands that go with it.
    let taut = 0;
    for (const p of this.crew.values()) {
      taut = max(taut, p.effort);
      p.high = GRIP + 0.012 * p.odd - 0.035 * p.effort;
    }
    this.spans(taut, won);
    rope.slack = won === null ? 0 : smooth(0.2, 2, since);
    // Hands that were not there a moment ago: let it hang before it is seen.
    if (this.calmed < 0 || (this.calmed === 0 && this.crew.size))
      for (let i = 0; i < 160; i++) {
        rope.update(1 / 60, pull);
        for (let k = 0; k < N; k++) rope.vy[k] *= 0.94;
      }
    this.calmed = this.crew.size;
    rope.update(dt, pull);
    const mine = this.me && teamOf(this.crew.get(this.me).slot);
    for (const [person, p] of this.crew) {
      const t = teamOf(p.slot),
        s = place(course, p.slot, pull, F);
      person.place(s.x, s.y, s.z, s.yaw, s.y);
      // The far side is posed on every other frame, on weak machines both are.
      p.owed += dt;
      p.turn = !p.turn;
      if (p.turn && dt < 0.025 && !p.me && (t !== mine || !tier.shadow))
        continue;
      v.won = won === t ? 1 : 0;
      v.lost = won !== null && won !== t;
      person.update(p.owed, { speed: 0, air: false, vy: 0 });
      p.update(p.owed, v);
      p.owed = 0;
    }
    this.pennant(dt, speed);
    this.drum(dt, tick, crew, won === null ? -1 : since);
    const s = (tick - b.at) / TICK;
    this.hit.value =
      b.n < 0 || won !== null ? 0 : 0.045 * exp(-s * 9) * cos(s * 70);
    if (audio) this.sound(tick, won, audio);
    this.ring?.update({
      tick,
      state,
      pull,
      reach,
      won,
      slot: this.crew.get(this.me)?.slot,
      sides: this.sides,
    });
    this.hype(dt, pull, reach, won);
  }
  // Someone from the rigging crew keeps the beat: a body nobody is playing with.
  drum(dt, tick, crew, over) {
    if (!this.drummer && (crew.length || tick > 0)) {
      const used = new Set(crew.map((c) => c.person?.avatar));
      this.drummer = new Drummer(
        this.scene,
        this.course,
        this.tier,
        [13, 9, 14].find((a) => !used.has(a)) ?? 13,
      );
    }
    this.drummer?.update(dt, tick, over);
  }
  // A beat has been counted: the rope shudders, and a big one stirs the crowd.
  heave(state, tick, audio) {
    const first = this.heard < 0;
    this.heard = state.n;
    if (state.n < 0 || first || state.winner !== null) return;
    const big = clamp(abs(state.push) / 2.4),
      jolt = (0.25 + 0.9 * big) * (this.still ? 0.3 : 1);
    for (const p of this.crew.values())
      this.rope.kick(
        p.holds[0] + p.to * 0.4,
        -jolt * (0.5 + p.odd),
        jolt * p.odd * 2,
      );
    if (big > 0.45) this.punch = max(this.punch, big);
    if (!audio) return;
    // The crowd gets louder as one side runs out of deck.
    audio.crowd?.(
      0.7 + 0.5 * smooth(0.3, 0.95, abs(state.pull) / this.motion.reach),
    );
    if (big > 0.72 && tick > (this.oohed || 0)) {
      this.oohed = tick + 3 * TICK;
      audio.play("crowd_ooh", 0.22 + 0.25 * big, 1);
    }
  }
  hype(dt, pull, reach, won) {
    const near = won === null ? smooth(0.35, 0.95, abs(pull) / reach) : 1;
    uHype.value = max(uHype.value, 0.45 + 0.75 * near + 0.5 * this.punch);
  }
  // Every beat is booked a moment ahead, so it is heard when the ring closes.
  sound(tick, won, audio) {
    const ahead = 0.24 * TICK,
      b = beat(tick + ahead);
    const lag = audio.ctx?.outputLatency || audio.ctx?.baseLatency || 0,
      wait = (at) => max(0, at / TICK - lag),
      drum = (gain, at, rate = 1) =>
        audio.play("drum", gain, rate, null, wait(at));
    if (won !== null) {
      if (this.rolled) return;
      audio.crowd?.(1.2);
      // The match is over: a roll while they fall, and one last blow.
      this.rolled = true;
      const from = this.now.since * TICK;
      for (let i = 2; i < ROLL * STROKES; i++) {
        const at = (i / STROKES) * TICK - from;
        if (at > 0) drum(0.12 + (0.4 * i) / (ROLL * STROKES), at, 1.15);
      }
      return drum(1, ROLL * TICK - from, 0.94);
    }
    if (b.at < tick - 2 || b.n <= this.drummed) return;
    this.drummed = b.n;
    if (tick + ahead <= 30) return;
    drum(b.n < 0 ? 0.3 : 0.85, b.at - tick);
    if (b.n < 0) return;
    // The sides shout in turn, right on the stroke, for as long as they keep time.
    const t = b.n % 2,
      side = [...this.crew.values()].filter((p) => teamOf(p.slot) === t),
      q = side.reduce((a, p) => a + p.form, 0) / (side.length || 1),
      { x, y, z } = audio.listener || F;
    if (q > 0.4)
      audio.play(
        "heave",
        0.15 + 0.45 * q,
        t ? 1.05 : 0.93,
        { x: x + (t ? 1.6 : -1.6), y, z },
        wait(b.at - tick + 1),
      );
  }
  pennant(dt, speed) {
    const { tilt, rope, flag } = this,
      push = clamp((speed - tilt.was) / max(dt, 0.004), -14, 14);
    tilt.was = speed;
    // A pendulum hung from something that keeps being jerked about.
    tilt.v += (-60 * tilt.x - 4.5 * tilt.v - push * 1.1) * dt;
    tilt.x = clamp(tilt.x + tilt.v * dt, -0.5, 0.5);
    rope.at(-0.35, F);
    rope.at(0.35, K);
    flag.rotation.z = Math.atan2(K.y - F.y, 0.7);
    const { x, y } = rope.at(0, flag.position);
    this.swing.value.set(
      tilt.x,
      0.05,
      (abs(x) > EDGE ? this.deck : 0) + 0.02 - y,
    );
  }
  // Stands to the side and a little above, nearer the player's own end.
  camera(camera, dt, { mySide = null, aspect = camera.aspect } = {}) {
    if (!this.group) return;
    const { tick = 0, pull = 0, won = null, since = 0 } = this.now || {},
      // Someone who only watches stands in the middle, or on a tall screen, where
      // the middle is all they would see, behind the left side.
      own = mySide === 1 ? 1 : mySide === 0 || aspect < 1 ? -1 : 0,
      s = framed(aspect),
      reach = this.motion.reach,
      edge = smooth(0.5, 1, abs(pull) / reach),
      losers = won === null ? sign(pull) * -1 : won ? -1 : 1;
    this.lens ??= camera.fov;
    this.punch = ease(this.punch, 0, 3.2, dt);
    let x = own * s.x + pull * 0.5,
      dist = s.dist * (1 - 0.1 * edge) * (own || won !== null ? 1 : 1.4),
      turn = s.turn * own,
      high = s.high,
      y = s.y;
    if (won !== null) {
      // First the splash, then the faces of those who are still dry.
      const look = smooth(1.9, 2.9, since),
        dry = [...this.crew.values()].filter((p) => teamOf(p.slot) === won),
        mid = dry.reduce((a, p) => a + p.person.root.position.x, 0);
      x = lerp(losers * 1.6, mid / dry.length || -losers * 9, look);
      dist *= lerp(0.8, 0.45 + 0.05 * dry.length, look);
      if (!this.still) turn = lerp(turn, losers * min(1.1, s.turn + 0.1), look);
      high *= lerp(1, 0.7, look);
      y = lerp(-0.2, 1, look);
    }
    // Before the start it sinks in from further out.
    const in_ = smooth(-330, -30, tick);
    dist *= lerp(1.5, 1, in_);
    high *= lerp(1.9, 1, in_);
    const c = (this.cam ||= { x, y, dist, turn, high }),
      r = won === null ? 2.6 : 2.2;
    for (const [k, to] of [
      ["x", x],
      ["y", y],
      ["dist", dist],
      ["turn", turn],
      ["high", high],
    ])
      c[k] = ease(c[k], to, r, dt);
    const d = c.dist * (1 - (this.still ? 0 : 0.055) * this.punch);
    this.focus.set(c.x, this.deck + c.y, s.z);
    camera.position.set(
      c.x + sin(c.turn) * d,
      this.deck + c.y + c.high,
      s.z + cos(c.turn) * d,
    );
    camera.lookAt(this.focus);
    if (camera.fov !== s.fov) {
      camera.fov = s.fov;
      camera.updateProjectionMatrix();
    }
    this.seen = camera;
    if (!this.ring) return;
    const me = won === null && this.crew.get(this.me);
    if (me) {
      camera.updateMatrixWorld();
      F.copy(this.me.root.position).add(me.rig.j.Head.at).y += 0.36;
    }
    this.ring.mark(me ? F.project(camera) : null);
  }
  dispose() {
    this.ring?.dispose();
    this.ring = null;
    if (!this.group) return;
    for (const p of this.crew.values()) p.rig.release();
    this.crew.clear();
    this.drummer?.dispose();
    for (const g of new Set(this.fists)) g.free?.();
    this.scene.remove(this.group);
    for (const o of this.owned) o.dispose();
    this.group = this.map = this.cam = null;
    // Give the camera its own lens back.
    if (this.seen && this.lens) {
      this.seen.fov = this.lens;
      this.seen.updateProjectionMatrix();
    }
    this.lens = this.seen = undefined;
  }
}
const p2 = (tier, p) =>
  tier.pbr
    ? new THREE.MeshStandardMaterial({ ...p, roughness: 0.85 })
    : new THREE.MeshLambertMaterial(p);

// Beat ring ------------------------------------------------------------------
// A hoop closes on a target and lands on it with the drum. It moves at one
// speed however fast the beat gets, so a thumb can learn it.
const CLOSE = 1.9,
  WORDS = ["Miss", "Good", "Perfect"];
class Ring {
  constructor(root) {
    this.root = root;
    this.button = document.querySelector(".pads .t-jump");
    this.still = calm();
    root.className = "tugview on" + (this.button ? " touch" : "");
    const team = (t) => `<b style="color:${TEAMS[t].css}">${TEAMS[t].name}</b>`,
      six = `<div class="hands">${"<i></i>".repeat(SIDE)}</div>`;
    root.innerHTML = `<div class="tug-meter">${team(0)}<div class="bar"><i class="fill" style="background:${TEAMS[0].css}"></i><i class="fill" style="background:${TEAMS[1].css}"></i><div class="marks">${"<i></i>".repeat(7)}</div><div class="slide"></div></div>${team(1)}${six}${six}</div>
    <div class="tug-beat"><div class="flash"></div><div class="key">Space</div><div class="goal"></div><div class="hoop"></div><div class="hoop"></div><div class="word"></div></div>
    <div class="tug-you">You</div>
    <div class="tug-tip">${this.button ? "Tap Pull" : "Press Space"} on every drum beat</div>`;
    const $ = (s) => root.querySelector(s),
      all = (s) => [...root.querySelectorAll(s)];
    this.beat = $(".tug-beat");
    this.hoops = all(".hoop");
    this.goal = $(".goal");
    this.flash = $(".flash");
    this.word = $(".word");
    this.tip = $(".tug-tip");
    this.you = $(".tug-you");
    this.fills = all(".fill");
    this.slide = $(".slide");
    this.bar = $(".bar");
    this.names = all(".tug-meter b");
    this.dots = all(".hands i");
    this.run = 0;
    if (this.button) {
      this.label = this.button.textContent;
      this.button.textContent = "Pull";
    }
    this.fit = () => (this.wide = 0);
    addEventListener("resize", this.fit);
  }
  // Measured once and after every resize, never while playing.
  measure() {
    this.wide = this.bar.offsetWidth / 2 || 0;
    const b = this.button?.getBoundingClientRect();
    if (!b?.width) return;
    this.beat.style.left = b.left + b.width / 2 + "px";
    this.beat.style.top = b.top + b.height / 2 + "px";
  }
  // Which of them is you: a place on the screen, -1 to 1, or null.
  mark(p) {
    const on = !!p && p.z < 1 && abs(p.x) < 1;
    if (on !== this.marked) this.you.classList.toggle("on", (this.marked = on));
    if (on)
      this.you.style.transform = `translate(-50%,-100%) translate(${(((p.x + 1) / 2) * innerWidth).toFixed(1)}px,${(((1 - p.y) / 2) * innerHeight).toFixed(1)}px)`;
  }
  press(tick, q, again) {
    const b = beat(tick),
      early = b.next - tick < tick - b.at;
    this.run = q === 2 ? this.run + 1 : 0;
    const say = again
      ? "Once per beat"
      : b.n < 0 && b.next - tick > 11
        ? "Wait for it"
        : q
          ? WORDS[q] + (this.run > 1 ? `<small>×${this.run}</small>` : "")
          : `Miss<small>${early ? "early" : "late"}</small>`;
    this.word.className = "word q" + q;
    this.word.innerHTML = say;
    const pop = this.still
      ? [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }]
      : [
          { opacity: 1, transform: `scale(${q === 2 ? 1.35 : 0.9})` },
          { opacity: 1, transform: "scale(1)", offset: 0.22 },
          { opacity: 1, transform: "translateY(-5px)", offset: 0.7 },
          { opacity: 0, transform: "translateY(-14px)" },
        ];
    this.word.animate(pop, { duration: 620, easing: "ease-out" });
    if (q)
      this.flash.animate(
        [
          { opacity: q === 2 ? 0.75 : 0.35, transform: "scale(.95)" },
          { opacity: 0, transform: `scale(${this.still ? 1 : 1.5})` },
        ],
        { duration: 300, easing: "ease-out" },
      );
    this.goal.animate(
      [{ transform: "scale(.88)" }, { transform: "scale(1)" }],
      { duration: 160, easing: "ease-out" },
    );
    if (q === 2) navigator.vibrate?.(14);
  }
  update({ tick, state, pull, reach, won, slot, sides }) {
    if (!this.wide) this.measure();
    const at = clamp(pull / reach, -1, 1);
    this.slide.style.transform = `translateX(${(at * this.wide).toFixed(1)}px)`;
    this.fills[0].style.transform = `scaleX(${max(0, -at).toFixed(3)})`;
    this.fills[1].style.transform = `scaleX(${max(0, at).toFixed(3)})`;
    const b = beat(tick),
      play = slot !== undefined && won === null;
    if (play !== this.play) {
      this.play = play;
      this.beat.classList.toggle("on", play);
      this.root.classList.toggle("on", play);
    }
    const tip = play && tick > -90 && b.n < 2;
    if (tip !== this.tipped)
      this.tip.classList.toggle("on", (this.tipped = tip));
    if (play)
      this.hoops.forEach((o, i) => {
        // One hoop is closing while the other, just landed, fades away.
        const next = (((b.n + 1) % 2) + 2) % 2 === i,
          left = ((next ? b.next : b.at) - tick) / TICK,
          s = next ? 1 + left * CLOSE : max(0.7, 1 + left),
          seen = next
            ? smooth(0.95, 0.6, left)
            : b.n < 0
              ? 0
              : clamp(1 + left / 0.16);
        o.style.transform = `scale(${s.toFixed(3)})`;
        o.style.opacity = seen.toFixed(2);
      });
    if (won !== this.won) {
      this.won = won;
      this.names.forEach((o, t) => o.classList.toggle("won", won === t));
    }
    // Who was on time, once per beat.
    if (!state || state.n === this.beaten) return;
    this.beaten = state.n;
    this.dots.forEach((o, i) => {
      // The left six fill outward from the bar, like the people do.
      const s = i < SIDE ? SIDE - 1 - i : i;
      o.className = `${sides[s] ? "q" + state.last[s] : "none"}${s === slot ? " me" : ""}`;
    });
  }
  dispose() {
    removeEventListener("resize", this.fit);
    if (this.button) this.button.textContent = this.label;
    this.root.replaceChildren();
    this.root.className = "";
  }
}
