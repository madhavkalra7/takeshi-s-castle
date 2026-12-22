import { euler } from "./sim.js";
// Every course runs towards -Z above a lake (water level y = 0).
export const COURSES = [
  {
    id: "splinter",
    name: "Splinter Run",
    type: "race",
    sky: "lakeside",
    time: 110,
    blurb: "Five walls of doors. Some burst open. Some really don't.",
  },
  {
    id: "logdrive",
    name: "Log Drive",
    type: "race",
    sky: "montorfano",
    time: 120,
    blurb: "Spinning timber over cold water. Keep your feet moving.",
  },
  {
    id: "gully",
    name: "Boulder Gully",
    type: "race",
    sky: "lakeside_sunrise",
    time: 120,
    blurb: "Uphill sprint. The hill is throwing rocks.",
  },
  {
    id: "barrels",
    name: "Barrel Bay",
    type: "race",
    sky: "lakeside",
    time: 110,
    blurb: "Floating barrels. The rusty ones sink.",
  },
  {
    id: "broadside",
    name: "Broadside",
    type: "race",
    sky: "shudu_lake",
    time: 120,
    blurb: "Narrow jetties under cannon fire. Use the crates.",
  },
  {
    id: "wrecking",
    name: "Wrecking Yard",
    type: "race",
    sky: "shudu_lake",
    time: 120,
    blurb: "Tonnes of swinging steel and one skinny walkway.",
  },
  {
    id: "turntable",
    name: "Turntables",
    type: "race",
    sky: "lakeside_sunrise",
    time: 120,
    blurb: "Spinning discs with sweeper arms. Time the jump.",
  },
  {
    id: "slick",
    name: "Slick Rise",
    type: "race",
    sky: "montorfano",
    time: 120,
    blurb: "Greased ramps and runaway tyres.",
  },
  {
    id: "sweep",
    name: "The Sweep",
    type: "survival",
    sky: "lakeside_sunrise",
    time: 100,
    blurb: "Two arms, one platform, always faster. Last one dry wins.",
  },
  {
    id: "fallthrough",
    name: "Fallthrough",
    type: "survival",
    sky: "lakeside",
    time: 120,
    blurb: "Every tile drops once you touch it. Four floors, then the lake.",
  },
  {
    id: "crossfire",
    name: "Crossfire",
    type: "survival",
    sky: "shudu_lake",
    time: 100,
    blurb: "Cannons on every side and a deck that keeps shrinking.",
  },
  {
    id: "longhaul",
    name: "The Long Haul",
    type: "race",
    sky: "montorfano",
    time: 200,
    blurb: "A bit of everything, back to back. The finale.",
  },
];
export const courseInfo = (id) => COURSES.find((c) => c.id === id);
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
class Builder {
  constructor(seed) {
    this.r = rng(seed);
    this.parts = [];
    this.checkpoints = [];
    this.hints = [];
    this.props = [];
    this.z = 0;
    this.y = 2.4;
  }
  add(part) {
    part.id = this.parts.length;
    part.rot ||= [0, 0, 0];
    part.m = euler(...part.rot);
    this.parts.push(part);
    return part;
  }
  box(x, y, z, w, h, d, mat, extra) {
    return this.add({
      shape: "box",
      p: [x, y, z],
      s: [w / 2, h / 2, d / 2],
      mat,
      ...extra,
    });
  }
  cyl(x, y, z, r, h, mat, extra) {
    return this.add({ shape: "cyl", p: [x, y, z], r, h, mat, ...extra });
  }
  ball(x, y, z, r, mat, extra) {
    return this.add({ shape: "sphere", p: [x, y, z], r, mat, ...extra });
  }
  prop(model, x, y, z, s = 1, ry = 0) {
    this.props.push({ model, p: [x, y, z], s, ry });
  }
  hint(z0, z1, xs) {
    this.hints.push({ z0, z1, xs });
  }
  pick(a) {
    return a[Math.floor(this.r() * a.length)];
  }
  // Solid platform whose top is at the cursor height; advances the cursor.
  deck(w, d, mat = "deck", x = 0) {
    this.box(x, this.y - 0.25, this.z - d / 2, w, 0.5, d, mat);
    this.z -= d;
  }
  checkpoint(w = 9, d = 8, rails = true) {
    const at = this.z;
    this.deck(w, d, "deck");
    this.checkpoints.push({
      at: at - 1,
      p: [0, this.y, at - d / 2 - 1.2],
      w: w - 2.2,
    });
    this.hint(at, at - d, [0]);
    if (rails)
      for (const s of [-1, 1])
        this.box(
          s * (w / 2 - 0.1),
          this.y + 0.5,
          at - d / 2,
          0.16,
          1,
          d,
          "rail",
        );
    for (const s of [-1, 1])
      this.prop("flag", s * (w / 2 - 0.2), this.y, at - 0.4);
  }
  start() {
    this.checkpoints.push({ at: 99, p: [0, this.y, -5.6], w: 11 });
    this.box(0, this.y - 0.25, -5, 14, 0.5, 14, "deck");
    this.box(0, this.y + 0.6, 1.9, 14, 1.2, 0.3, "rail");
    for (const s of [-1, 1])
      this.box(s * 6.9, this.y + 0.5, -5, 0.16, 1, 14, "rail");
    this.prop("gantry", 0, this.y, -10.8, 14);
    this.z = -12;
    this.hint(2, -12, [0]);
  }
  finish() {
    const z = this.z;
    this.finishZ = z - 3;
    this.box(0, this.y - 0.25, z - 9, 14, 0.5, 18, "deck");
    this.box(0, this.y + 0.75, z - 17.8, 14, 1.5, 0.4, "pad", {
      tint: 0xd8342b,
    });
    for (const s of [-1, 1])
      this.box(s * 6.9, this.y + 0.5, z - 9, 0.16, 1, 18, "rail");
    this.prop("finish", 0, this.y, z - 3, 14);
    this.hint(z, z - 18, [0]);
    this.z = z - 18;
  }
  gap(d) {
    this.z -= d;
  }
  // ---- obstacle sections -------------------------------------------------
  doors(real, w = 13) {
    const count = 5,
      gate = w / count,
      z0 = this.z;
    this.deck(w, 10, "mud");
    const z = z0 - 7.5,
      order = [0, 1, 2, 3, 4].sort(() => this.r() - 0.5),
      xs = [];
    for (let i = 0; i <= count; i++)
      this.box(-w / 2 + i * gate, this.y + 1.7, z, 0.34, 3.4, 0.5, "post");
    this.box(0, this.y + 3.1, z, w, 0.7, 0.4, "beam");
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + (i + 0.5) * gate,
        ok = order.indexOf(i) < real;
      this.box(x, this.y + 1.35, z, gate - 0.36, 2.7, 0.16, "door", {
        pass: ok,
        door: true,
        tint: this.pick([0xb5402f, 0x2f6f8f, 0xc79a3a, 0x4d7a4a]),
      });
      xs.push(x);
    }
    this.hint(z0 - 2, z - 0.6, xs);
    for (const s of [-1, 1])
      this.box(s * (w / 2 - 0.08), this.y + 0.5, z0 - 5, 0.16, 1, 10, "rail");
  }
  crossLogs(count, speed = 1) {
    for (let i = 0; i < count; i++) {
      const dir = i % 2 ? 1 : -1;
      this.cyl(0, this.y - 0.85, this.z - 1.7, 0.85, 8, "log", {
        rot: [0, 0, Math.PI / 2],
        motion: {
          k: "log",
          w: dir * speed * (0.9 + this.r() * 0.6),
          ph: i,
          bob: 0.07,
        },
      });
      this.z -= 2.75;
    }
    this.z -= 0.55;
  }
  longLogs(len, lanes = 3) {
    const xs = [];
    for (let i = 0; i < lanes; i++) {
      const x = (i - (lanes - 1) / 2) * 3;
      xs.push(x);
      this.cyl(x, this.y - 0.95, this.z - len / 2 - 0.2, 0.95, len, "log", {
        rot: [Math.PI / 2, 0, 0],
        motion: {
          k: "log",
          w: (i % 2 ? 1 : -1) * (0.7 + this.r() * 0.7),
          ph: i,
          bob: 0.04,
        },
      });
    }
    this.hint(this.z + 3, this.z - len, xs);
    this.z -= len + 0.4;
  }
  gully(len, rise, rows, w = 12) {
    const y0 = this.y,
      z0 = this.z,
      a = Math.atan2(rise, len),
      L = Math.hypot(rise, len);
    this.box(
      0,
      y0 + rise / 2 - 0.3 / Math.cos(a),
      z0 - len / 2,
      w,
      0.6,
      L + 0.3,
      "dirt",
      { rot: [a, 0, 0] },
    );
    for (const s of [-1, 1])
      this.box(
        s * (w / 2 + 0.5),
        y0 + rise / 2 + 0.6,
        z0 - len / 2,
        1.2,
        2.6,
        L,
        "bank",
        { rot: [a, 0, 0] },
      );
    for (let i = 0; i < rows; i++) {
      const k = (i + 0.7) / (rows + 0.3),
        zz = z0 - len * k,
        yy = y0 + rise * k;
      for (const x of i % 2 ? [-3.4, 3.4] : [0, w / 2 - 1.2, -w / 2 + 1.2])
        this.cyl(x, yy + 0.7, zz, 0.85, 2.4, "rock");
    }
    const lanes = [-4.4, -2.1, 0, 2.1, 4.4];
    lanes.forEach((x, i) => {
      const r = 0.95 + this.r() * 0.35,
        v = 7 + this.r() * 2.5,
        per = L / v + 1.2 + this.r() * 1.6;
      const drift = (this.r() - 0.5) * 1.6;
      const off = r / Math.cos(a);
      const pts = [
        [x, y0 + rise + off, z0 - len],
        [x + drift, y0 + off, z0],
        [x + drift, -3, z0 + 5],
      ];
      this.ball(x, pts[0][1], pts[0][2], r, "boulder", {
        hit: 9,
        motion: {
          k: "path",
          pts,
          seg: segs(pts),
          v,
          per,
          ph: this.r() * per + i,
          r,
        },
      });
    });
    this.y += rise;
    this.z -= len;
  }
  barrels(rows) {
    const lanes = [-3.1, 0, 3.1];
    let good = 1;
    for (let i = 0; i < rows; i++) {
      this.z -= 2.3;
      good = Math.max(0, Math.min(2, good + this.pick([-1, 0, 1])));
      lanes.forEach((x, j) => {
        if (j !== good && this.r() < 0.16) return;
        const safe = j === good;
        this.cyl(
          x + (this.r() - 0.5) * 0.5,
          this.y - 0.5,
          this.z,
          0.95,
          1,
          safe ? "barrel" : "rust",
          {
            motion: {
              k: "tile",
              delay: safe ? 3.2 : 0.55,
              back: 2.2,
              ph: this.r() * 6,
              bob: 0.05,
            },
          },
        );
      });
    }
    this.z -= 1.5;
  }
  broadside(len, shots) {
    const z0 = this.z;
    this.deck(3, len, "deck");
    this.hint(z0, z0 - len, [0]);
    for (let i = 0; i < shots; i++) {
      const z = z0 - ((i + 0.7) / shots) * len,
        side = i % 2 ? 1 : -1,
        v = 19,
        per = 2.1 + this.r() * 1.3,
        g = 0.35;
      const T = 24 / v,
        vy = 0.5 * 9.8 * g * T,
        y = this.y + 0.95;
      this.ball(side * 24, y - 0 + 0, z, 0.34, "shot", {
        hit: 10,
        motion: {
          k: "shot",
          v: [-side * v, vy, 0],
          g,
          per,
          ph: this.r() * per,
          life: 2.35,
        },
      });
      this.prop(
        "cannon",
        side * 25.2,
        y - 0.75,
        z,
        1,
        side > 0 ? -Math.PI / 2 : Math.PI / 2,
      );
    }
    for (let i = 1; i < 3; i++)
      this.box(
        i % 2 ? -0.95 : 0.95,
        this.y + 0.55,
        z0 - (len * i) / 3,
        1.1,
        1.1,
        1.1,
        "crate",
      );
  }
  wrecking(len, balls, w = 3.4) {
    const z0 = this.z;
    this.deck(w, len, "steel");
    this.hint(z0, z0 - len, [0]);
    for (let i = 0; i < balls; i++) {
      const z = z0 - ((i + 0.6) / balls) * len;
      this.ball(0, this.y + 8.6, z, 1.05, "wreck", {
        hit: 11,
        motion: {
          k: "pend",
          len: 7.4,
          amp: 0.95,
          per: 3 + this.r() * 0.9,
          ph: this.r(),
        },
      });
      this.prop("crane", 0, this.y, z, 8.6);
    }
  }
  sliders(count) {
    for (let i = 0; i < count; i++) {
      this.z -= 1.1;
      this.box(0, this.y - 0.2, this.z - 1.6, 3.6, 0.4, 3.2, "steel", {
        motion: {
          k: "slide",
          a: [3, 0, 0],
          per: 5.2 + this.r() * 1.4,
          ph: this.r(),
        },
      });
      this.z -= 3.2;
    }
    this.z -= 1.1;
  }
  turntables(count) {
    for (let i = 0; i < count; i++) {
      const R = 4.3;
      this.z -= 0.9;
      const c = [i % 2 ? 1.4 : -1.4, this.z - R],
        dir = i % 2 ? 1 : -1;
      this.cyl(c[0], this.y - 0.25, c[1], R, 0.5, "disc", {
        motion: { k: "spin", c, w: dir * 0.55, ph: 0 },
      });
      this.cyl(c[0], this.y + 0.6, c[1], 0.45, 1.2, "hub");
      this.arm(
        c,
        R - 0.25,
        this.y + 0.42,
        -dir * (1.25 + this.r() * 0.5),
        this.r() * 6,
      );
      this.hint(this.z + 1, this.z - R * 2, [c[0] + 2.2, c[0] - 2.2]);
      this.z -= R * 2;
    }
    this.z -= 0.9;
  }
  arm(c, len, y, w, ph, extra = {}) {
    this.cyl(c[0] + len / 2, y, c[1], 0.2, len, "arm", {
      rot: [0, 0, Math.PI / 2],
      hit: 8,
      motion: { k: "spin", c, w, ph, ...extra },
    });
  }
  slick(len, rise, tyres, w = 9) {
    const a = Math.atan2(rise, len),
      L = Math.hypot(rise, len),
      y0 = this.y,
      z0 = this.z;
    this.box(
      0,
      y0 + rise / 2 - 0.25 / Math.cos(a),
      z0 - len / 2,
      w,
      0.5,
      L + 0.2,
      "slick",
      { rot: [a, 0, 0], slip: 0.28 },
    );
    for (const s of [-1, 1])
      this.box(
        s * (w / 2 + 0.25),
        y0 + rise / 2 + 0.25,
        z0 - len / 2,
        0.5,
        0.9,
        L,
        "pad",
        { rot: [a, 0, 0], tint: 0x1f5f9e },
      );
    for (let i = 0; i < 3; i++) {
      const k = (i + 0.8) / 3.6;
      this.box(
        (i % 2 ? 1 : -1) * 2,
        y0 + rise * k + 0.25,
        z0 - len * k,
        3,
        0.7,
        0.5,
        "pad",
        { tint: 0xe0b02c },
      );
    }
    for (let i = 0; i < tyres; i++) {
      const x = (i / Math.max(1, tyres - 1) - 0.5) * (w - 2),
        r = 0.5,
        v = 6.5 + this.r() * 2,
        per = L / v + 1.4 + this.r() * 1.4,
        off = r / Math.cos(a);
      const pts = [
        [x, y0 + rise + off, z0 - len],
        [x, y0 + off, z0],
        [x, -3, z0 + 4],
      ];
      this.ball(x, pts[0][1], pts[0][2], r, "tyre", {
        hit: 6.5,
        motion: {
          k: "path",
          pts,
          seg: segs(pts),
          v,
          per,
          ph: this.r() * per,
          r,
        },
      });
    }
    this.y += rise;
    this.z -= len;
  }
  drop(len, down) {
    const a = Math.atan2(-down, len),
      L = Math.hypot(down, len);
    this.box(
      0,
      this.y - down / 2 - 0.25 / Math.cos(a),
      this.z - len / 2,
      7,
      0.5,
      L + 0.2,
      "slick",
      { rot: [a, 0, 0], slip: 0.2 },
    );
    for (const s of [-1, 1])
      this.box(
        s * 3.75,
        this.y - down / 2 + 0.25,
        this.z - len / 2,
        0.5,
        0.9,
        L,
        "pad",
        { rot: [a, 0, 0], tint: 0xd8342b },
      );
    this.y -= down;
    this.z -= len;
  }
}
function segs(pts) {
  return pts
    .slice(1)
    .map((p, i) =>
      Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1], p[2] - pts[i][2]),
    );
}
const LAYOUT = {
  splinter(b) {
    b.doors(3);
    b.doors(2);
    b.checkpoint(9, 6);
    b.doors(2);
    b.gap(2.2);
    b.doors(1);
    b.checkpoint(9, 6);
    b.crossLogs(2, 0.6);
    b.doors(1);
  },
  logdrive(b) {
    b.crossLogs(4, 0.9);
    b.checkpoint();
    b.longLogs(11);
    b.checkpoint();
    b.crossLogs(5, 1.3);
    b.checkpoint();
    b.longLogs(9, 2);
    b.crossLogs(2, 1.5);
  },
  gully(b) {
    b.gully(26, 5, 3);
    b.checkpoint(12, 7);
    b.gully(30, 7, 4);
    b.checkpoint(12, 7);
    b.gully(26, 7.5, 3);
  },
  barrels(b) {
    b.barrels(6);
    b.checkpoint();
    b.barrels(8);
    b.checkpoint();
    b.crossLogs(2, 0.7);
    b.barrels(6);
  },
  broadside(b) {
    b.broadside(22, 5);
    b.checkpoint();
    b.broadside(26, 8);
    b.checkpoint();
    b.sliders(2);
    b.broadside(20, 7);
  },
  wrecking(b) {
    b.wrecking(20, 3);
    b.checkpoint();
    b.sliders(3);
    b.checkpoint();
    b.wrecking(26, 6, 3);
  },
  turntable(b) {
    b.turntables(2);
    b.checkpoint();
    b.turntables(3);
    b.checkpoint();
    b.sliders(2);
    b.turntables(1);
  },
  slick(b) {
    b.slick(24, 6, 5);
    b.checkpoint();
    b.drop(18, 5);
    b.crossLogs(3, 1.2);
    b.checkpoint();
    b.slick(30, 9, 6);
    b.checkpoint();
    b.turntables(1);
  },
  longhaul(b) {
    b.doors(2);
    b.checkpoint();
    b.crossLogs(4, 1.1);
    b.checkpoint();
    b.wrecking(18, 4);
    b.checkpoint();
    b.barrels(6);
    b.checkpoint();
    b.turntables(2);
    b.checkpoint();
    b.broadside(20, 6);
    b.checkpoint(12, 7);
    b.gully(28, 7, 4);
  },
  sweep(b) {
    const c = [0, 0];
    b.cyl(0, b.y - 0.35, 0, 8.6, 0.7, "disc");
    b.cyl(0, b.y + 0.7, 0, 0.7, 1.4, "hub");
    b.arm(c, 8.4, b.y + 0.42, 0.95, 0.5, { acc: 0.022, until: 80 });
    b.arm(c, 8.4, b.y + 0.42, 0.95, 0.5 + Math.PI, { acc: 0.022, until: 80 });
    b.arm(c, 8.4, b.y + 0.42, -0.6, 2, { acc: 0.016, until: 80 });
    b.ring = 6;
  },
  fallthrough(b) {
    for (let l = 0; l < 4; l++) {
      const y = b.y + 12 - l * 4;
      for (let q = -5; q <= 5; q++)
        for (let r = -5; r <= 5; r++) {
          if (Math.abs(q + r) > 5) continue;
          b.cyl(2.02 * (q + r / 2), y - 0.2, 1.75 * r, 1.0, 0.4, "hex", {
            layer: l,
            motion: { k: "tile", delay: 1.1, ph: 0 },
          });
        }
    }
    b.y += 12;
    b.ring = 6.6;
  },
  crossfire(b) {
    const S = 3.2;
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const ring = Math.max(Math.abs(i), Math.abs(j));
        const at =
          ring === 2 ? 14 + b.r() * 26 : ring === 1 ? 45 + b.r() * 28 : 200;
        b.box(i * S, b.y - 0.25, j * S, S, 0.5, S, "deck", {
          motion: { k: "tile", at, delay: 0, ph: 0 },
        });
      }
    for (let i = 0; i < 12; i++) {
      const side = i % 4,
        lane = ((i * 7) % 5) - 2,
        v = 14,
        g = 0.3,
        T = 24 / v,
        per = 3.4 + b.r() * 2.4;
      const dx = [1, 0, -1, 0][side],
        dz = [0, 1, 0, -1][side];
      const x = -dx * 24 + (dx ? 0 : lane * S),
        z = -dz * 24 + (dz ? 0 : lane * S),
        y = b.y + 0.8;
      b.ball(x, y, z, 0.36, "shot", {
        hit: 9,
        motion: {
          k: "shot",
          v: [dx * v, 0.5 * 9.8 * g * T, dz * v],
          g,
          per,
          ph: b.r() * per,
          life: 3.3,
        },
      });
      b.prop(
        "cannon",
        x - dx * 1.2,
        y - 0.75,
        z - dz * 1.2,
        1,
        Math.atan2(dx, dz),
      );
    }
    b.ring = 5;
  },
};
export function buildCourse(id, seed = 1) {
  const info = courseInfo(id);
  if (!info) throw new Error("Unknown course " + id);
  const b = new Builder(seed);
  const survival = info.type === "survival";
  if (survival) {
    LAYOUT[id](b);
    b.checkpoints = [{ at: 99, p: [0, b.y, 0], ring: b.ring }];
  } else {
    b.start();
    LAYOUT[id](b);
    b.finish();
  }
  return {
    ...info,
    seed,
    survival,
    parts: b.parts,
    props: b.props,
    checkpoints: b.checkpoints,
    hints: b.hints,
    finishZ: b.finishZ,
    endZ: b.z,
    topY: b.y,
    killY: -0.7,
  };
}
