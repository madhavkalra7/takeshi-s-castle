import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Eleven hats made in code: a few curved sheets each, merged into one mesh with one
// painted texture. Sizes are centimetres on a standard head. The origin is the middle of
// the hat band, +Z is the face, and an egg of W x D is the skin under the band;
// outfits.js stretches that egg to the head of whoever wears it.
export const W = 8.8,
  D = 10.4;
const { PI, sin, cos, abs, min, max, hypot, sqrt, sign, round, floor, atan2 } =
    Math,
  TAU = PI * 2;
const span = (a, b, n) =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const mix = (a, b, t) => a + (b - a) * t;
const step = (a, b, x) => {
  x = min(1, max(0, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
const bell = (x, w) => Math.exp(-(x * x) / (w * w));
const rnd = (n) => {
  const s = sin(n * 127.1 + 311.7) * 43758.5453;
  return s - floor(s);
};
// A smooth line through points, walked by length from 0 to 1.
const line = (...p) => {
  const c = new THREE.SplineCurve(p.map((q) => new THREE.Vector2(...q))),
    at = c.getSpacedPoints(400);
  return (t) => {
    const i = min(1, max(0, t)) * 400,
      a = at[min(399, i | 0)],
      b = at[min(399, i | 0) + 1],
      k = i - min(399, i | 0);
    return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) };
  };
};
// The outline of a head from above, r cm outside the skin and shrunk by k. a = 0 is the face.
const egg = (a, r = 0, k = 1) => [
  (W + r - 1.14 * cos(a)) * sin(a) * k,
  (D + r) * cos(a) * k,
];
// A dome over that outline: v runs from the band to the crown, n is how boxy it is.
const dome = (a, v, H, r, n = 2.6) => {
  const f = (v * PI) / 2,
    k = max(0, cos(f)) ** (2 / n),
    [x, z] = egg(a, r, k);
  return [x, H * sin(f) ** (2 / n), z];
};
const P = new THREE.Vector3(),
  A = new THREE.Vector3(),
  B = new THREE.Vector3();
// A curved sheet: f(u, v) is a point in cm, box the corners on the texture (left, bottom,
// right, top, in 1/1024 of its width) or a function giving the place, dark shades a spot.
function sheet(us, vs, f, box, dark) {
  const n = us.length,
    pos = [],
    nor = [],
    uv = [],
    col = [],
    idx = [],
    [u0, u1] = [us[0], us[n - 1]],
    [v0, v1] = [vs[0], vs.at(-1)],
    e = (u1 - u0) / 2000,
    g = (v1 - v0) / 2000;
  vs.forEach((v, j) =>
    us.forEach((u, i) => {
      const p = f(u, v),
        w = min(max(v, v0 + g), v1 - g);
      A.set(...f(u + e, w)).sub(P.set(...f(u - e, w)));
      B.set(...f(u, w + g)).sub(P.set(...f(u, w - g)));
      A.cross(B).normalize();
      pos.push(...p);
      nor.push(A.x, A.y, A.z);
      uv.push(
        ...(typeof box === "function"
          ? box(u, v, p)
          : [
              mix(box[0], box[2], (u - u0) / (u1 - u0)),
              mix(box[1], box[3], (v - v0) / (v1 - v0)),
            ]),
      );
      const c = dark ? 1 - dark(u, v, p) : 1;
      col.push(c, c, c);
      if (!i || !j) return;
      const d = j * n + i,
        far = (a, b) =>
          hypot(
            pos[a * 3] - pos[b * 3],
            pos[a * 3 + 1] - pos[b * 3 + 1],
            pos[a * 3 + 2] - pos[b * 3 + 2],
          ) > 1e-4;
      if (far(d - n - 1, d - n)) idx.push(d - n - 1, d - n, d);
      if (far(d - 1, d)) idx.push(d - n - 1, d, d - 1);
    }),
  );
  const o = new THREE.BufferGeometry().setIndex(idx);
  for (const [k, a, s] of [
    ["position", pos, 3],
    ["normal", nor, 3],
    ["uv", uv, 2],
    ["color", col, 3],
  ])
    o.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  return o;
}
const ring = (n = 36, from = 0) => span(from, from + TAU, n);
// A band that follows the head: line gives [r, y] from its lower to its upper edge.
const band = (us, vs, profile, box, dark) =>
  sheet(
    us,
    vs,
    (a, v) => {
      const p = profile(v, a),
        [x, z] = egg(a, p.x ?? p[0]);
      return [x, p.y ?? p[1], z];
    },
    box,
    dark,
  );
// A small dome (rivet, stone, button) at p, facing n, wide along t.
function stud(p, n, w, h, box, t = [0, 1, 0], { l = w, sides = 6, rows } = {}) {
  const up = new THREE.Vector3(...n).normalize(),
    side = new THREE.Vector3(...t).cross(up).normalize(),
    along = up.clone().cross(side);
  return sheet(
    span(0, TAU, sides),
    rows || [0, 1],
    (a, v) => {
      const f = (v * PI) / 2,
        q = new THREE.Vector3(...p)
          .addScaledVector(side, cos(a) * cos(f) * w)
          .addScaledVector(along, sin(a) * cos(f) * l)
          .addScaledVector(up, sin(f) * h);
      return q.toArray();
    },
    (a, v) => [
      box[0] + box[2] * (1 + cos(a) * (1 - v) * 0.92),
      box[1] + box[2] * (1 - sin(a) * (1 - v) * 0.92),
    ],
  );
}

// Paint -------------------------------------------------------------------
const NOISE = Float32Array.from({ length: 128 * 128 }, (_, i) => rnd(i) - 0.5),
  noise = (x, y) => NOISE[((y & 127) << 7) | (x & 127)],
  // The same, smooth between the points.
  soft = (x, y) => {
    const i = floor(x),
      j = floor(y),
      a = x - i,
      b = y - j;
    return mix(
      mix(noise(i, j), noise(i + 1, j), a),
      mix(noise(i, j + 1), noise(i + 1, j + 1), a),
      b,
    );
  };
let tile;
function noiseTile() {
  if (tile) return tile;
  tile = document.createElement("canvas");
  tile.width = tile.height = 128;
  const g = tile.getContext("2d"),
    d = g.createImageData(128, 128);
  NOISE.forEach((v, i) => d.data.fill((v + 0.5) * 255, i * 4, i * 4 + 3));
  for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255;
  g.putImageData(d, 0, 0);
  return tile;
}
// Fibres, weave, dust: random greys stretched by sx, sy.
function grain(g, [x, y, w, h], alpha, sx = 1, sy = sx, turn = 0) {
  const p = g.createPattern(noiseTile(), "repeat");
  p?.setTransform?.(new DOMMatrix().rotate(turn).scale(sx, sy));
  g.save();
  g.globalAlpha = alpha;
  g.globalCompositeOperation = "overlay";
  g.fillStyle = p;
  g.fillRect(x, y, w, h);
  g.restore();
}
const fill = (g, colour, x, y, w, h) => {
  g.fillStyle = colour;
  g.fillRect(x, y, w, h);
};
function stroke(g, colour, width, points, dash = []) {
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.setLineDash(dash);
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  g.setLineDash([]);
}
// Weaves are worked out for every pixel, after the painting: [tint, lift] multiplies the colour
// there and adds to its height.
const yarn = new Float32Array(2),
  spin = (tint, lift) => {
    yarn[0] = tint;
    yarn[1] = lift;
  };
// Terry: thousands of little loops, in soft vertical gathers.
function terry(x, y) {
  const v = noise(x * 0.55, y * 0.55);
  spin(1 + v * 0.13, v * 110 + soft(x * 0.09, 3) * 70);
}
// Wool: two columns of plain stitches, then two sunk ones, all the way round.
function knit(x, y) {
  // Not on the patch.
  if (y > 376 && y < 452 && (x > TW - 60 || x < 60)) return spin(1, 0);
  const col = (x / TW) * 72,
    i = floor(col),
    side = abs(col - i - 0.5) * 2,
    up = ((i + 1) & 3) < 2,
    v = y / 12.6 + (up ? side * 0.8 : side * -0.25),
    j = floor(v),
    loop = sqrt(sin(PI * (v - j)) * (sin(PI * side * 0.96) + 0.04)),
    fuzz = noise(x * 0.8, y * 0.8);
  spin(
    (up ? 0.86 : 0.56) + loop * 0.24 + noise(i * 7, j * 3) * 0.16 + fuzz * 0.14,
    (up ? 40 : -60) + loop * (up ? 85 : 40) + fuzz * 26,
  );
}
// Braided straw, sewn in a spiral from the middle of the crown to the edge of the brim.
function braid(x, y) {
  let across, along;
  if (y > 640) {
    across = (y - 826) / 9.4;
    along = x / 5.2;
  } else if (y < 530 && x < 530) {
    across = sqrt((x - 264) ** 2 + (y - 264) ** 2) / 9.4;
    along =
      (atan2(y - 264, x - 264) / TAU) *
      max(6, round((floor(across) + 0.5) * 11.36));
  } else return spin(1, 0);
  const row = floor(across),
    side = across - row - 0.5,
    u = along + abs(side) * 1.5,
    n = floor(u),
    strand = sqrt(sin(PI * (u - n)) * (1 - abs(side) * 1.75));
  spin(
    0.6 +
      strand * 0.42 +
      noise(n * 5 + (side > 0 ? 64 : 0), row * 3) * 0.24 +
      noise(x, y) * 0.07,
    strand * 120 - 60,
  );
}
// Pressed felt: fine hairs over soft blotches; k is how rough it is.
const felted = (k) => (x, y) => {
  const hair = noise(x, y),
    cloud = soft(x / 9, y / 7) + soft(x / 34, y / 27) * 1.3;
  spin(
    1 + (hair * 0.22 + cloud * 0.17) * k,
    y > 530 && y < 622 ? 0 : (hair * 16 + cloud * 12) * k,
  );
};
// Both passes work on the rows from y0 up to y1.
function weave(C, H, X, k, pattern, y0, y1) {
  for (let j = y0 * X, i = j * 4; j < y1 * X; j++, i += 4) {
    pattern((j % X) / k, floor(j / X) / k);
    H[j] += yarn[1];
    C[i] *= yarn[0];
    C[i + 1] *= yarn[0];
    C[i + 2] *= yarn[0];
  }
}
// Light on the relief H goes into the normals M, and a little into the colours C. Light tiers
// have no normals, so there it is all in the colours; and as matte white burns out in the
// sun, it is painted a little greyer.
function relief(C, H, M, X, Y, deep, y0, y1) {
  const shade = M ? 0.1 : 0.55,
    rise = (M ? 0.16 : 0.26) / 128,
    dim = M ? 0 : 0.17 / 65025;
  for (let y = y0, j = y * X, i = j * 4; y < y1; y++) {
    const up = y ? -X : 0,
      down = y < Y - 1 ? X : 0;
    for (let x = 0; x < X; x++, i += 4, j++) {
      const nx = (H[x ? j - 1 : j] - H[x < X - 1 ? j + 1 : j]) * deep,
        ny = (H[j + down] - H[j + up]) * deep,
        l = 1 / sqrt(nx * nx + ny * ny + 1),
        s =
          (1 + ny * l * shade + (H[j] - 128) * rise) *
          (1 - C[i + 1] * C[i + 1] * dim);
      C[i] *= s;
      C[i + 1] *= s;
      C[i + 2] *= s;
      if (!M) continue;
      M[i] = 127.5 + 127.5 * nx * l;
      M[i + 1] = 127.5 + 127.5 * ny * l;
      M[i + 2] = 127.5 + 127.5 * l;
      M[i + 3] = 255;
    }
  }
}
const dot = (g, colour, x, y, r, ry = r) => {
  g.fillStyle = colour;
  g.beginPath();
  g.ellipse(x, y, r, ry, 0, 0, TAU);
  g.fill();
};
// Sewing thread: a sunk line with raised stitches on it.
function stitches(c, b, thread, points, size = 2.4) {
  stroke(b, "#4c4c4c", size * 2, points);
  stroke(b, "#d8d8d8", size, points, [size * 3.4, size * 1.6]);
  stroke(c, "rgba(0,0,0,.28)", size * 1.8, points);
  stroke(c, thread, size, points, [size * 3.4, size * 1.6]);
}
// Our own mark: a leaning H with speed lines.
function mark(g, colour, x, y, s) {
  g.save();
  g.transform(1, 0, -0.24, 1, x, y);
  g.fillStyle = colour;
  for (const [l, t, w, h] of [
    [-0.42, -0.5, 0.27, 1],
    [0.15, -0.5, 0.27, 1],
    [-0.2, -0.12, 0.4, 0.24],
    [-0.86, -0.12, 0.34, 0.09],
    [-0.72, 0.03, 0.2, 0.09],
  ])
    g.fillRect(l * s, t * s, w * s, h * s);
  g.restore();
}
// Turns the painted colours and heights into textures. Light tiers get no normal map, so
// for them the relief is shaded into the colours. Every yield is a chance to pause.
function* finish(hat, fine) {
  const [w, h] = hat.size,
    k = fine ? 0.75 : 0.5,
    make = (base) => {
      const e = document.createElement("canvas");
      e.width = w * k;
      e.height = h * k;
      const g = e.getContext("2d", { willReadFrequently: true });
      g.scale(k, k);
      g.lineCap = "round";
      g.lineJoin = "round";
      fill(g, base, 0, 0, w, h);
      return g;
    };
  const c = make("#fff"),
    b = make("#808080"),
    m = hat.metal && make("#0ff");
  yield;
  hat.paint(c, b, m);
  yield;
  const X = w * k,
    Y = h * k,
    ic = c.getImageData(0, 0, X, Y),
    ib = b.getImageData(0, 0, X, Y),
    H = new Float32Array(X * Y),
    deep = ((hat.depth ?? 1) * k) / 26;
  for (let j = 0; j < H.length; j++) H[j] = ib.data[j * 4];
  if (hat.weave)
    for (let y = 0; y < Y; y += 4) {
      yield;
      weave(ic.data, H, X, k, hat.weave, y, min(Y, y + 4));
    }
  for (let y = 0; y < Y; y += 8) {
    yield;
    relief(ic.data, H, fine && ib.data, X, Y, deep, y, min(Y, y + 8));
  }
  yield;
  c.putImageData(ic, 0, 0);
  if (fine) b.putImageData(ib, 0, 0);
  const t = [c, fine && b, m].map(
    (g) => g && new THREE.CanvasTexture(g.canvas),
  );
  t[0].colorSpace = THREE.SRGBColorSpace;
  for (const q of t) if (q) q.anisotropy = 4;
  return t;
}
const TW = 1024;

// Hats --------------------------------------------------------------------
// seat: height of the band over the eyes, front and back, or "crown" for on top of the head.
// hide: hair is pressed under a dome this high ("band": only pinched by a band).
// strap: how far a strap behind the head reaches down.
const COTTON = "#e9e4d8",
  NAVY = "#1d2939",
  PANEL = PI / 3;
export const HATS = {
  sweatband: {
    weave: terry,
    seat: [6, 3],
    hide: "band",
    size: [TW, 128],
    rough: 0.95,
    build() {
      const p = line(
        [-0.5, -2.2],
        [0.35, -2.6],
        [0.75, -1.5],
        [0.72, 0],
        [0.5, 1.4],
        [0.05, 2.5],
        [-1, 2.3],
      );
      return [band(ring(40), span(0, 1, 8), p, [0, 128, TW, 0])];
    },
    paint(c, b) {
      fill(c, COTTON, 0, 0, TW, 128);
      fill(c, "#a81f2b", 0, 40, TW, 15);
      fill(c, "#22386b", 0, 73, TW, 15);
      for (const g of [c, b])
        mark(g, g === c ? "#1c2230" : "#c0c0c0", 512, 64, 44);
    },
  },

  cap: {
    seat: [4.3, 0.5],
    hide: 9.7,
    size: [TW, 512],
    rough: 0.86,
    build() {
      const H = 10.7,
        low = (a) => 6.1 * sqrt(max(0, 1 - ((a - PI) / 0.45) ** 2)),
        crown = (a, v) => {
          const f0 = Math.asin((low(a) / H) ** 1.3) / (PI / 2),
            q = f0 + (1 - f0) * v,
            r = 0.35 + 0.75 * step(0.35, 1, cos(a)) * sin(PI * min(1, q * 1.3)),
            p = dome(a, q, H, r);
          return p;
        },
        around = [
          ...span(PANEL, PI - 0.52, 9),
          ...[-0.45, -0.42, -0.34, -0.18, 0, 0.18, 0.34, 0.42, 0.45].map(
            (d) => PI + d,
          ),
          ...span(PI + 0.52, PANEL + TAU, 18),
        ];
      // q: 1 = the seam on top of the bill, 0 = its rim, -1 = the seam underneath.
      const bill = (s, q) => {
        const w = 1 - abs(q) ** 1.35,
          t = (max(-1, min(1, s)) * PI) / 2,
          [ix, iz] = egg(s * 1.14, 0.25),
          x = mix(ix, 9 * sign(s) * abs(sin(t)) ** 0.8, w),
          z = mix(iz, 4.4 + 13.6 * max(0, cos(t)) ** 0.8, w);
        return [
          x,
          0.75 -
            0.5 * s * s -
            2.3 * (x / 9) ** 2 * w ** 0.7 -
            0.15 * (z - iz) +
            0.17 * sign(q) * sqrt(max(0, 1 - w ** 10)),
          z,
        ];
      };
      const strap = (v, a) => [
        0.62 - 0.25 * ((a - PI) / 0.56) ** 2 - 0.12 * (2 * v - 1) ** 2,
        v * 2,
      ];
      return [
        sheet(around, [0, 0.12, 0.3, 0.48, 0.64, 0.79, 0.91, 1], crown, [
          0,
          300,
          TW,
          0,
        ]),
        // The hem turns inwards and closes the gap to the hair.
        sheet(
          around,
          [0, 1],
          (a, v) => {
            const [x, z] = egg(a, mix(-1.2, 0.36, v));
            return [x, low(a) + 0.02, z];
          },
          [0, 322, TW, 302],
          () => 0.45,
        ),
        band(
          span(PI - 0.56, PI + 0.56, 12),
          [0, 0.5, 1],
          strap,
          [640, 390, 900, 330],
        ),
        sheet(
          span(-1, 1, 16),
          [0, 0.06, 0.25, 0.5, 0.78, 1],
          bill,
          [0, 330, 400, 510],
        ),
        sheet(
          span(-1, 1, 16),
          [-1, -0.5, -0.12, 0],
          bill,
          [410, 510, 630, 330],
        ),
        stud([0, H - 0.05, 0], [0, 1, 0], 0.8, 0.5, [935, 335, 24], [0, 0, 1], {
          sides: 9,
          rows: [0, 0.5, 1],
        }),
      ];
    },
    paint(c, b) {
      const px = (a) => (((a - PANEL + TAU) % TAU) / TAU) * TW,
        front = px(0) - TW / 6;
      fill(c, NAVY, 0, 0, TW, 512);
      fill(c, COTTON, front, 0, TW / 3, 302);
      // Twill: a fine slanted weave.
      grain(c, [0, 0, TW, 512], 0.24, 0.8, 3.4, 38);
      grain(b, [0, 0, TW, 512], 0.14, 0.8, 3.4, 38);
      const edge = (x) => [
        [x, 300],
        [x, 0],
      ];
      for (let i = 0; i <= 6; i++) {
        const x = (i * TW) / 6,
          light = x >= front - 1;
        stroke(b, "#1a1a1a", 3, edge(x));
        stroke(c, "rgba(0,0,0,.45)", 2.4, edge(x));
        for (const d of [-7, 7])
          stitches(c, b, light ? "#b9b2a2" : "#51627c", edge(x + d), 2);
      }
      for (let i = 0; i < 6; i++) {
        const x = ((i + 0.5) * TW) / 6,
          y = 92;
        dot(b, "#fff", x, y, 8, 6);
        dot(b, "#000", x, y, 3.6, 2.8);
        dot(c, i > 3 ? "#cfc8b8" : "#33435c", x, y, 8, 6);
        dot(c, "#05070a", x, y, 3.6, 2.8);
      }
      // A chequered tape runs round the band.
      for (let i = 0; i < 128; i++)
        for (const r of [0, 1])
          fill(
            c,
            (i + r) % 2 ? "#10141c" : "#ece8df",
            i * 8,
            274 + r * 8,
            8.4,
            8.4,
          );
      stitches(
        c,
        b,
        "#8b8f98",
        [
          [0, 269],
          [TW, 269],
        ],
        1.8,
      );
      for (const [g, k1, k2] of [
        [b, "#c8c8c8", "#d8d8d8"],
        [c, NAVY, "#c22b2f"],
      ]) {
        mark(g, k1, px(0) + 6, 196, 86);
        mark(g, k2, px(0) + 1, 191, 86);
      }
      c.fillStyle = "#e8e2d2";
      b.fillStyle = "#c4c4c4";
      for (const g of [c, b]) {
        g.font =
          'italic 900 25px "Barlow Condensed", "Arial Narrow", sans-serif';
        g.textAlign = "center";
        g.fillText("HEADLONG", px(PI), 102);
      }
      // The bill: rows of stitching that follow its edge, and a pale rim.
      const row = (q) =>
        span(-1, 1, 24).map((s) => [
          200 + s * 200,
          330 + q * 180 * (1 - 0.2 * abs(s) ** 6),
        ]);
      fill(c, NAVY, 0, 326, 636, 186);
      grain(c, [0, 326, 636, 186], 0.24, 0.8, 3.4, 38);
      grain(b, [0, 326, 636, 186], 0.14, 0.8, 3.4, 38);
      stroke(c, "#e8e2d2", 9, row(0));
      for (const q of [0.12, 0.23, 0.34, 0.45, 0.56, 0.68])
        stitches(c, b, "#4c5d78", row(q), 1.8);
      const g = c.createLinearGradient(0, 380, 0, 510);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,.42)");
      fill(c, g, 0, 380, 400, 132);
      fill(c, "#27313f", 410, 326, 224, 186);
      // Strap, buckle and button.
      fill(c, "#18212e", 638, 326, 264, 68);
      grain(b, [638, 326, 264, 68], 0.4, 3, 0.7);
      for (const y of [338, 382])
        stitches(
          c,
          b,
          "#51627c",
          [
            [640, y],
            [900, y],
          ],
          2,
        );
      fill(c, "#8f9399", 742, 330, 44, 60);
      fill(c, "#d6d9dc", 744, 332, 40, 7);
      fill(c, "#141b26", 752, 340, 24, 40);
      fill(b, "#fff", 742, 330, 44, 60);
      fill(b, "#555", 752, 340, 24, 40);
      fill(c, NAVY, 904, 326, 120, 90);
      dot(b, "#fff", 959, 359, 12);
    },
  },

  beanie: {
    weave: knit,
    seat: [4, 0.1],
    hide: 9.8,
    size: [TW, 512],
    rough: 1,
    depth: 1.6,
    build() {
      const rib = (a) => 0.13 * cos(18 * a),
        knit = (a, v) => {
          const q = 0.22 + 0.78 * v,
            p = dome(a, q, 12.6, 0.6 + rib(a) * (1 - v ** 3), 2.25);
          // The loose top sinks a little and hangs back.
          p[2] -= 1.7 * step(0.35, 1, v);
          p[1] -= 0.7 * step(0.7, 1, v) + 0.35 * sin(a * 3 + 1) * v * (1 - v);
          return p;
        },
        fold = line(
          [-0.9, 0.3],
          [0.5, -0.4],
          [1.35, 0.35],
          [1.55, 2],
          [1.45, 4],
          [1.05, 5.1],
          [0.3, 5.3],
        );
      return [
        sheet(ring(36), span(0, 1, 9), knit, [0, 330, TW, 0], (a, v) =>
          max(0, 0.3 - v * 2.4),
        ),
        band(
          ring(36),
          span(0, 1, 7),
          (v, a) => {
            const p = fold(v);
            return [p.x + rib(a) * step(0.1, 0.3, v), p.y];
          },
          [0, 500, TW, 340],
        ),
      ];
    },
    paint(c, b) {
      fill(c, "#84383a", 0, 0, TW, 512);
      // A stitched leather patch on the cuff.
      const x = TW - 58;
      for (const at of [x, x - TW]) {
        fill(c, "#8a5a31", at, 378, 116, 72);
        fill(b, "#e0e0e0", at, 378, 116, 72);
        grain(c, [at, 378, 116, 72], 0.4, 2);
        for (const g of [c, b])
          mark(g, g === c ? "#3a2312" : "#6e6e6e", at + 62, 414, 40);
        stitches(
          c,
          b,
          "#e2cfa6",
          [
            [at + 6, 384],
            [at + 110, 384],
            [at + 110, 444],
            [at + 6, 444],
            [at + 6, 384],
          ],
          2,
        );
      }
    },
  },

  // A wedding turban: cloth wound round in slanting folds, and a jewel.
  safa: {
    weave: knit,
    seat: [4, 0.1],
    hide: 9.8,
    size: [TW, 512],
    rough: 1,
    depth: 1.6,
    build() {
      const fold = (a, v) => 0.34 * Math.abs(sin(a * 1.5 + v * 9)) + 0.5 * v,
        wound = (a, v) => {
          const p = dome(a, 0.2 + 0.8 * v, 12.2, 1.1 + fold(a, v), 2.7);
          p[1] += 0.9 * sin(a + 0.6) * v;
          return p;
        },
        rim = line(
          [-0.8, 0.2],
          [0.7, -0.5],
          [2.1, 0.5],
          [2.5, 2.4],
          [2.1, 4.4],
          [1.2, 5.4],
          [0.2, 5.6],
        );
      return [
        sheet(ring(36), span(0, 1, 10), wound, [0, 330, TW, 0], (a, v) =>
          max(0, 0.25 - v * 1.6),
        ),
        band(
          ring(36),
          span(0, 1, 7),
          (v, a) => {
            const p = rim(v);
            return [p.x + 0.4 * sin(a * 4 + v * 5) * v, p.y + 0.5 * sin(a)];
          },
          [0, 500, TW, 340],
        ),
      ];
    },
    paint(c, b) {
      fill(c, "#c4145f", 0, 0, TW, 512);
      // Slanting folds in gold and orange.
      for (let i = -4; i < 40; i++) {
        c.fillStyle = b.fillStyle = "#000";
        c.strokeStyle = i % 3 ? "rgba(80,0,40,.35)" : "#f2b632";
        c.lineWidth = i % 3 ? 5 : 12;
        c.beginPath();
        c.moveTo(i * (TW / 32), 0);
        c.lineTo(i * (TW / 32) + 120, 512);
        c.stroke();
        b.strokeStyle = "#5a5a5a";
        b.lineWidth = 6;
        b.beginPath();
        b.moveTo(i * (TW / 32) + 8, 0);
        b.lineTo(i * (TW / 32) + 128, 512);
        b.stroke();
      }
      for (const x of [0, TW]) {
        c.fillStyle = "#f2b632";
        c.beginPath();
        c.arc(x, 420, 34, 0, 7);
        c.fill();
        c.fillStyle = "#1b8f5a";
        c.beginPath();
        c.arc(x, 420, 19, 0, 7);
        c.fill();
      }
    },
  },

  hardhat: {
    seat: [5.4, 3.2],
    hide: 9.4,
    strap: 3.6,
    size: [TW, 512],
    rough: 0.34,
    build() {
      const H = 11.8,
        R = 1.7,
        n = 2.35,
        front = (a) => step(0.3, 1, cos(a)),
        // Height of the shell over a point on the plan.
        shell = (x, z, up = 0) => {
          const d = hypot(x / (W + R - (1.14 * z) / (D + R)), z / (D + R)),
            y = H * max(0, 1 - d ** n) ** (1 / n),
            l = hypot(x, y - 3, z);
          return [x + (x / l) * up, y + ((y - 3) / l) * up, z + (z / l) * up];
        },
        ridge = (at, half, high, box) =>
          sheet(
            [-1, -0.62, 0, 0.62, 1],
            span(-1, 1, 11),
            (s, t) => {
              const x = at - s * half,
                f = mix(-1.33, 0.98, (t + 1) / 2),
                z =
                  (D + R) *
                  sqrt(1 - (x / (W + R)) ** 2) *
                  sign(f) *
                  abs(sin(f)) ** (2 / n);
              return shell(
                x,
                z,
                high * step(1.02, 0.5, abs(s)) * step(1, 0.72, t) - 0.03,
              );
            },
            box,
          ),
        rim = (a, q) => {
          // q -1..0 underside, 0..1 the top with a rain gutter.
          const out = 2.75 + 3.7 * front(a) ** 1.4,
            w = abs(q),
            r =
              q < 0
                ? mix(out, -0.6, w ** 1.2)
                : mix(out, R + 0.02, step(0, 1, w) ** 0.8),
            lip =
              q < 0 ? 0 : 0.42 * bell(q - 0.16, 0.16) + 1.1 * step(0.7, 1, q),
            [x, z] = egg(a, r);
          return [
            x,
            (q < 0 ? -0.1 + 0.9 * w * w : 0.04) +
              lip -
              0.2 * front(a) * max(0, r - R),
            z,
          ];
        };
      const strap = (v) => [0.55 - 0.2 * (2 * v - 1) ** 2, -3.4 + v * 2];
      return [
        sheet(
          ring(36),
          [0.02, 0.18, 0.36, 0.52, 0.68, 0.84, 1],
          (a, v) => dome(a, v, H, R, n),
          [0, 300, TW, 0],
        ),
        ridge(0, 1.35, 0.62, [0, 320, 300, 390]),
        ridge(4, 0.8, 0.45, [0, 320, 300, 390]),
        ridge(-4, 0.8, 0.45, [0, 320, 300, 390]),
        sheet(ring(36), [0, 0.1, 0.25, 0.5, 1], rim, [0, 440, TW, 400]),
        sheet(ring(36), [-1, -0.45, 0], rim, [320, 330, 600, 390], () => 0.35),
        band(
          span(PI - 1.15, PI + 1.15, 10),
          [0, 0.5, 1],
          strap,
          [620, 390, 900, 330],
        ),
        stud(
          [0, -2.4, -D - 0.5],
          [0, 0, -1],
          1.25,
          0.9,
          [925, 335, 24],
          [0, 1, 0],
          { sides: 9 },
        ),
      ];
    },
    paint(c, b) {
      fill(c, "#f0b511", 0, 0, TW, 512);
      const g = c.createLinearGradient(0, 0, 0, 300);
      g.addColorStop(0, "rgba(255,246,190,.4)");
      g.addColorStop(0.5, "rgba(255,240,170,.05)");
      g.addColorStop(1, "rgba(120,60,0,.22)");
      fill(c, g, 0, 0, TW, 300);
      // Scuffs and dust from work.
      for (let i = 0; i < 90; i++) {
        const x = rnd(i) * TW,
          y = rnd(i + 0.3) * 300,
          l = 4 + rnd(i + 0.6) * 26,
          t = rnd(i + 0.9) * 6;
        stroke(
          c,
          i % 3 ? "rgba(90,60,10,.2)" : "rgba(255,250,220,.35)",
          0.8 + rnd(i + 0.2),
          [
            [x, y],
            [x + cos(t) * l, y + sin(t) * l],
          ],
        );
      }
      grain(c, [0, 0, TW, 512], 0.1, 5);
      grain(b, [0, 0, TW, 512], 0.02, 3);
      // Our mark on the brow, reflective tape at the back.
      for (const x of [0, TW]) mark(c, "#1c2a33", x + 6, 251, 58);
      for (const [x, k] of [
        [430, "#d7dadb"],
        [512, "#c62d2f"],
        [594, "#d7dadb"],
      ])
        fill(c, k, x - 40, 236, 80, 26);
      for (let x = 392; x < 632; x += 7)
        stroke(c, "rgba(0,0,0,.1)", 1, [
          [x, 236],
          [x + 9, 262],
        ]);
      fill(c, "#2c2a24", 310, 322, 300, 76);
      fill(c, "#23262a", 612, 322, 412, 76);
      for (let x = 640; x < 890; x += 12) {
        fill(c, "#0f1114", x, 352, 6, 14);
        fill(b, "#303030", x, 352, 6, 14);
      }
      dot(c, "#33373d", 949, 359, 24);
      for (let i = 0; i < 12; i++)
        dot(
          c,
          "#15181b",
          949 + cos((i * TAU) / 12) * 20,
          359 + sin((i * TAU) / 12) * 20,
          3,
        );
    },
  },

  straw: brimmed({
    weave: braid,
    seat: [5, 2.3],
    hide: 9.4,
    rough: 0.9,
    depth: 1.5,
    H: 9.8,
    crown: [
      [1, 0],
      [0.985, 3],
      [0.94, 6.2],
      [0.84, 8.5],
      [0.6, 9.6],
      [0.3, 9.85],
      [0, 9.9],
    ],
    reach: () => 9.2,
    thick: 0.32,
    lift: (a, w) =>
      w *
        w *
        (0.5 * sin(2 * a + 0.7) + 0.4 * sin(3 * a + 2) - 1.1 * cos(2 * a)) -
      0.5 * w,
    tape: [0.35, 3.3],
    paint(c, b) {
      fill(c, "#dcc085", 0, 0, TW, TW);
      ribbon(c, b, "#1c2a44", "#31456b");
      fill(c, "#b3272f", 0, 575, TW, 17);
    },
    extra: () => [
      // The ribbon's knot and tails, at the side towards the back.
      ...tails(
        2.15,
        1.9,
        [540, 610, 700, 545],
        [
          [0.35, -0.2, 3.6, -1.9],
          [-0.35, -0.2, 3.1, -3],
        ],
      ),
    ],
  }),

  party: {
    seat: "crown",
    hide: 0,
    size: [TW, 512],
    rough: 0.5,
    build() {
      const H = 17,
        R = 5.7,
        cone = (a, v) => {
          const r = mix(R, 0.3, v);
          return [sin(a) * r, v * H - 1.7, cos(a) * r];
        },
        // Foil fringe: rings of strands with uneven ends.
        frill = (y, r, n, hang, seed) =>
          sheet(
            span(0, TAU, n),
            [0, 0.5, 1],
            (a, v) => {
              const i = round((a / TAU) * n) % n,
                out = r + (1 - v) * hang * (0.7 + 0.6 * rnd(i + seed));
              return [
                sin(a) * out,
                y - (1 - v) * hang * (0.35 + 0.75 * rnd(i * 3 + seed)),
                cos(a) * out,
              ];
            },
            [0, 510, TW, 410],
          );
      const tuft = (i) => {
        const a = i * 2.4,
          e = Math.asin(mix(-0.55, 1, (i + 0.5) / 26)),
          l = 2.1 + rnd(i) * 1,
          d = [cos(e) * sin(a), sin(e), cos(e) * cos(a)],
          s = [cos(a) * 0.42, 0, -sin(a) * 0.42];
        return sheet(
          [-1, 1],
          [0, 1],
          (u, v) =>
            [0, 1, 2].map(
              (k) =>
                d[k] * l * v + s[k] * u * (0.5 + v) + (k === 1 ? H - 1.8 : 0),
            ),
          [40 * (i % 20), 510, 40 * (i % 20) + 40, 410],
        );
      };
      return [
        sheet(span(0, TAU, 28), [0, 0.35, 0.7, 1], cone, [0, 400, TW, 0]),
        frill(-1.1, R - 0.1, 40, 1.5, 1),
        frill(-0.7, R - 0.25, 40, 1.2, 9),
        ...Array.from({ length: 26 }, (_, i) => tuft(i)),
      ];
    },
    both: true,
    paint(c, b) {
      const k = [
        "#f3efe6",
        "#d5323a",
        "#f3efe6",
        "#f2b632",
        "#f3efe6",
        "#2b62b8",
      ];
      fill(c, k[0], 0, 0, TW, 402);
      // Slanted stripes, then a scatter of confetti dots.
      for (let i = -6; i < 24; i++) {
        c.fillStyle = k[((i % 6) + 6) % 6];
        c.beginPath();
        const x = (i * TW) / 18;
        c.moveTo(x, 402);
        c.lineTo(x + TW / 18, 402);
        c.lineTo(x + TW / 18 + 230, 0);
        c.lineTo(x + 230, 0);
        c.fill();
      }
      for (let i = 0; i < 170; i++)
        dot(
          c,
          ["#f3efe6", "#d5323a", "#f2b632", "#2b62b8", "#2f9a5b"][i % 5],
          rnd(i) * TW,
          390 - rnd(i + 0.4) * 330,
          9 * (0.6 + rnd(i + 0.8) * 0.5),
          7,
        );
      // The seam where the card is glued.
      fill(c, "rgba(0,0,0,.22)", 506, 0, 3, 402);
      fill(b, "#a8a8a8", 508, 0, 60, 402);
      grain(b, [0, 0, TW, 402], 0.025, 4);
      for (let x = 0; x < TW; x += 3) {
        const v = rnd(x);
        fill(
          c,
          `hsl(${40 + v * 8} ${70 + v * 20}% ${34 + v * v * 52}%)`,
          x,
          406,
          3.4,
          106,
        );
        fill(b, v > 0.5 ? "#c0c0c0" : "#404040", x, 406, 3.4, 106);
      }
    },
  },

  cowboy: brimmed({
    weave: felted(1),
    seat: [5, 2.3],
    hide: 8,
    rough: 0.95,
    H: 11.6,
    crown: [
      [1, 0],
      [0.99, 3.5],
      [0.95, 7.4],
      [0.88, 9.9],
      [0.72, 11.3],
      [0.4, 11.6],
      [0, 11.6],
    ],
    // Creased like felt that was pinched by hand: a gutter along the top, a dent each side.
    dent(p, a, v) {
      const top = step(0.42, 0.78, v),
        pinch = bell(abs(a) - 0.66, 0.42) * bell(v - 0.5, 0.2),
        k = 1 - 0.17 * pinch;
      p[0] *= k;
      p[2] *= k;
      p[1] -=
        top *
          (3.3 * bell(p[0], 2.1) * step(-11, -6, -abs(p[2])) + 0.07 * p[2]) +
        1.1 * pinch;
      return p;
    },
    reach: (a) => 8.8 - 1.9 * sin(a) ** 2,
    thick: 0.36,
    lift: (a, w) =>
      w ** 1.7 * 5.2 * sin(a) ** 2 - w * w * (1.5 + 0.5 * cos(a)) * cos(a) ** 2,
    tape: [0.35, 2.6],
    paint(c, b) {
      felt(c, "#a77b4e", "#7d5732");
      // Leather band with silver studs.
      fill(c, "#3a2416", 0, 536, TW, 80);
      grain(c, [0, 536, TW, 80], 0.45, 3);
      grain(b, [0, 536, TW, 80], 0.35, 2);
      for (const y of [545, 607])
        stitches(
          c,
          b,
          "#a98559",
          [
            [0, y],
            [TW, y],
          ],
          2.2,
        );
      for (let x = 16; x < TW; x += 32) {
        dot(c, "#6b6e72", x, 576, 8);
        dot(c, "#d9dcdf", x - 1, 574, 6);
        dot(b, "#fff", x, 576, 8);
      }
    },
    extra: () => [
      stud(
        [0, 1.6, D * 0.995 + 0.55],
        [0, 0, 1],
        2,
        0.45,
        [900, 640, 44],
        [0, 1, 0],
        { l: 1.45, sides: 14, rows: [0, 0.3, 1] },
      ),
    ],
  }),

  chef: {
    seat: [5.6, 3.4],
    hide: 9.4,
    size: [TW, 512],
    rough: 0.95,
    build() {
      const fold = (a, v) =>
          cos(13 * a + 0.9 * sin(3 * a) + 0.8 * sin(v * 4 + a * 2)) * 0.62 +
          cos(5 * a + 2 + v * 3) * 0.38,
        side = line(
          [0.3, 6.2],
          [1.9, 7.2],
          [4.2, 9.6],
          [5, 12.4],
          [3.6, 15.4],
          [-0.8, 17.4],
          [-5.5, 17.9],
          [-9.6, 17.5],
        ),
        puff = (a, v) => {
          const p = side(v),
            r = p.x + 1.25 * fold(a, v) * sin(PI * min(1, v * 1.12)) ** 0.7,
            k = max(0, (W + r) / (W + 5)),
            [x, z] = v > 0.55 ? egg(a, 5, k) : egg(a, r);
          // It flops over to one side.
          return [
            x + 0.012 * (p.y - 6) ** 2,
            p.y + 0.5 * fold(a, v) * step(0.4, 0.9, v) - 0.1 * x * v,
            z - 0.008 * (p.y - 6) ** 2,
          ];
        },
        cuff = line(
          [-0.9, 0.35],
          [0.3, -0.1],
          [0.55, 0.4],
          [0.6, 3.4],
          [0.75, 6.4],
          [0.2, 6.9],
        );
      return [
        sheet(
          ring(52),
          span(0, 1, 10),
          puff,
          [0, 330, TW, 0],
          (a, v) => max(0, 0.2 - 0.26 * fold(a, v)) + max(0, 0.3 - v * 2.5),
        ),
        band(ring(36), [0, 0.1, 0.17, 0.55, 0.92, 1], cuff, [0, 512, TW, 340]),
      ];
    },
    paint(c, b) {
      fill(c, "#f3f1ec", 0, 0, TW, 512);
      grain(b, [0, 0, TW, 512], 0.03, 0.8, 3);
      // Gathers in the crown, flat pleats in the band.
      for (let i = 0; i < 104; i++) {
        const x = (i / 104) * TW,
          l = 40 + rnd(i) * 130;
        stroke(b, "rgba(0,0,0,.2)", 3, [
          [x, 332],
          [x + rnd(i + 0.5) * 6, 332 - l],
        ]);
      }
      for (let i = 0; i < 52; i++) {
        const x = (i / 52) * TW,
          g = b.createLinearGradient(x, 0, x + TW / 52, 0);
        g.addColorStop(0, "#4a4a4a");
        g.addColorStop(0.14, "#c2c2c2");
        g.addColorStop(1, "#8a8a8a");
        fill(b, g, x, 352, TW / 52, 146);
        stroke(c, "rgba(70,70,90,.28)", 1.6, [
          [x, 352],
          [x, 498],
        ]);
      }
      for (const y of [350, 500])
        stitches(
          c,
          b,
          "#d9d5cb",
          [
            [0, y],
            [TW, y],
          ],
          1.8,
        );
    },
  },

  tophat: brimmed({
    weave: felted(0.45),
    seat: [5.2, 2.8],
    hide: 9.6,
    rough: 0.8,
    H: 14.4,
    crown: [
      [1, 0],
      [0.965, 3.5],
      [0.95, 7],
      [0.975, 10.6],
      [1.035, 13.6],
      [1.02, 14.3],
      [0.95, 14.55],
      [0.5, 14.62],
      [0, 14.65],
    ],
    rows: [0, 0.16, 0.32, 0.45, 0.555, 0.585, 0.615, 0.65, 0.8, 1],
    reach: (a) => 4.9 - 0.5 * sin(a) ** 2,
    thick: 0.45,
    lift: (a, w) => w ** 1.6 * 2.5 * sin(a) ** 2 - 0.9 * w * w * cos(a) ** 2,
    tape: [0.3, 4.1],
    paint(c, b) {
      felt(c, "#222329", "#121318");
      // Silk plush: soft streaks brushed around the crown.
      for (let i = 0; i < 260; i++) {
        const y = 770 + rnd(i) * 250,
          x = rnd(i + 0.3) * TW;
        stroke(c, i % 2 ? "rgba(120,126,150,.07)" : "rgba(0,0,0,.2)", 2, [
          [x, y],
          [x + 90 + rnd(i + 0.6) * 200, y + 3],
        ]);
      }
      ribbon(c, b, "#2a2b31", "#3a3b43");
    },
    extra: () => [
      ...tails(
        -PI / 2,
        1.9,
        [540, 610, 700, 545],
        [
          [0, 1.6, 3.1, 0],
          [0, 1.6, -3.1, 0],
        ],
      ),
    ],
  }),

  horns: {
    seat: [4.7, 2.2],
    hide: 9.8,
    size: [TW, 512],
    depth: 0.45,
    metal: true,
    build() {
      const H = 11.6,
        n = 2.2,
        cap = (a, v, up = 0) => {
          const p = dome(a, v, H, 0.6 + up, n);
          p[1] += 0.9 * v ** 6 + up * v;
          return p;
        },
        IRON = [0, 300, TW, 0],
        BRASS = [0, 380, 600, 325],
        RIVET = [968, 330, 24],
        list = [
          sheet(ring(32), [0, 0.18, 0.36, 0.54, 0.72, 0.88, 1], cap, IRON),
          band(
            ring(32),
            span(0, 1, 5),
            line(
              [-0.9, 0.5],
              [0.7, -0.4],
              [1.15, 0.1],
              [1.15, 2.5],
              [0.95, 3.1],
              [0.4, 3.1],
            ),
            [0, 400, TW, 330],
          ),
        ];
      // Straps over the dome, from the brow band to the point.
      for (const at of [0, 1, 2, 3])
        list.push(
          sheet(
            [-1, -0.8, 0.8, 1],
            [0.12, 0.35, 0.58, 0.8, 0.97],
            (s, v) => {
              const r = hypot(
                ...cap((at * PI) / 2, v).filter((_, i) => i !== 1),
              );
              return cap(
                (at * PI) / 2 + (s * 1.35) / max(1.35, r),
                v,
                abs(s) > 0.9 ? 0 : 0.24,
              );
            },
            BRASS,
          ),
        );
      for (let i = 0; i < 20; i++) {
        const a = ((i + 0.5) * TAU) / 20,
          [x, z] = egg(a, 1.12);
        list.push(stud([x, 1.35, z], [x, 0, z], 0.42, 0.3, RIVET));
      }
      for (const at of [0, 1, 2, 3])
        for (const v of [0.4, 0.6]) {
          const p = cap((at * PI) / 2, v, 0.22);
          list.push(
            stud(p, [p[0], p[1] - 2, p[2]], 0.42, 0.3, RIVET, [1, 0, 1]),
          );
        }
      list.push(
        stud([0, H + 0.95, 0], [0, 1, 0], 1, 0.9, RIVET, [0, 0, 1], {
          sides: 8,
        }),
      );
      for (const s of [-1, 1]) {
        const path = new THREE.CatmullRomCurve3(
            [
              [7.4, 5, -0.6],
              [11, 5.7, -0.4],
              [14.6, 8.2, 0.3],
              [16.4, 12.2, 1],
              [15.9, 16.4, 1.5],
            ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
          ),
          tube = (width) => (u, v) => {
            const o = path.getPointAt(v),
              t = path.getTangentAt(v),
              side = new THREE.Vector3(0, 0, 1).cross(t).normalize(),
              up = t.clone().cross(side),
              r = width(v);
            o.addScaledVector(side, cos(u) * r).addScaledVector(up, sin(u) * r);
            return [o.x * s, o.y, o.z];
          },
          around = s > 0 ? span(0, TAU, 8) : span(TAU, 0, 8);
        list.push(
          sheet(
            around,
            span(0.06, 1, 9),
            tube((v) => 2.25 * (1 - v ** 1.5) ** 0.75 + 0.06),
            [0, 510, 600, 410],
          ),
          sheet(
            around,
            [0.02, 0.13, 0.19, 0.2],
            tube((v) => (v > 0.195 ? 2.1 : 2.62 - 0.9 * v)),
            BRASS,
          ),
        );
      }
      return list;
    },
    paint(c, b, m) {
      const metal = (g, r, k, ...q) =>
        fill(g, `rgb(0,${r * 255},${k * 255})`, ...q);
      metal(m, 0.5, 1, 0, 0, TW, 512);
      fill(c, "#77746f", 0, 0, TW, 304);
      // Hammered iron: overlapping dents, then rust in the low spots and bright wear.
      for (let i = 0; i < 700; i++) {
        const x = rnd(i) * TW,
          y = rnd(i + 0.4) * 304,
          r = 9 + rnd(i + 0.8) * 13,
          g = b.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "rgba(60,60,60,.5)");
        g.addColorStop(0.7, "rgba(110,110,110,.25)");
        g.addColorStop(0.9, "rgba(210,210,210,.35)");
        g.addColorStop(1, "rgba(128,128,128,0)");
        b.fillStyle = g;
        b.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 130; i++) {
        const x = rnd(i + 0.1) * TW,
          y = 300 - rnd(i + 0.5) ** 2 * 280,
          r = 8 + rnd(i + 0.7) * 34;
        for (const [g, k] of [
          [c, "92,52,28"],
          [m, "0,225,60"],
        ]) {
          const q = g.createRadialGradient(x, y, 0, x, y, r);
          q.addColorStop(0, `rgba(${k},.42)`);
          q.addColorStop(1, `rgba(${k},0)`);
          g.fillStyle = q;
          g.fillRect(x - r, y - r, r * 2, r * 2);
        }
      }
      for (const g of [c, m]) grain(g, [0, 0, TW, 304], 0.35, 2.5);
      // Bronze for the bands and rivets.
      fill(c, "#a3753a", 0, 306, TW, 100);
      metal(m, 0.42, 1, 0, 306, TW, 100);
      grain(c, [0, 306, TW, 100], 0.4, 6, 3);
      grain(m, [0, 306, TW, 100], 0.4, 6, 3);
      for (const y of [336, 372]) {
        stroke(b, "#303030", 3, [
          [0, y],
          [TW, y],
        ]);
        stroke(c, "rgba(40,22,8,.6)", 3, [
          [0, y],
          [TW, y],
        ]);
      }
      for (let x = 0; x < TW; x += 26) {
        const p = [
          [x, 366],
          [x + 13, 343],
          [x + 26, 366],
        ];
        stroke(b, "#484848", 3, p);
        stroke(c, "rgba(40,22,8,.5)", 3, p);
      }
      fill(c, "#c29a58", 936, 306, 88, 98);
      // Horn: pale and ringed at the root, almost black at the tip.
      const g = c.createLinearGradient(0, 510, 0, 410);
      g.addColorStop(0, "#cdbd9c");
      g.addColorStop(0.45, "#a88f68");
      g.addColorStop(0.75, "#4a3a2a");
      g.addColorStop(1, "#17120e");
      fill(c, g, 0, 406, 640, 106);
      metal(m, 0.5, 0, 0, 408, 640, 104);
      for (const q of [c, b]) grain(q, [0, 406, 640, 106], 0.4, 1, 14);
      for (let y = 506; y > 440; y -= 5 + rnd(y) * 4) {
        stroke(b, "#505050", 2, [
          [0, y],
          [640, y],
        ]);
        stroke(c, "rgba(70,48,24,.3)", 1.6, [
          [0, y],
          [640, y],
        ]);
      }
    },
  },

  crown: {
    seat: [6.6, 4.7],
    hide: 5.8,
    size: [TW, 512],
    metal: true,
    build() {
      // Eight points: tall ones over the stones, lower ones between.
      const lean = (y) => 0.35 + 0.012 * y * y + 0.05 * y,
        tip = (a) => {
          const q = ((((a / TAU) * 16) % 2) + 2) % 2,
            d = min(q, 2 - q),
            tall = round(((a / TAU + 1) % 1) * 8) % 2 === 0;
          return 3.7 + (tall ? 4.4 : 3) * max(0, 1 - d * 1.05) ** 1.35;
        },
        at = [];
      for (let i = 0; i < 8; i++)
        for (const d of [0, 0.09, 0.2, 0.32, 0.5, 0.68, 0.8, 0.91])
          at.push(((i + d) * TAU) / 8);
      at.push(TAU);
      const wall = (r) => (a, v) => {
          const y = v * tip(a),
            [x, z] = egg(a, r + lean(y));
          return [x, y, z];
        },
        rope = (y, r, box) =>
          sheet(
            ring(40),
            span(-0.6, 0.6, 3),
            (a, v) => {
              const [x, z] = egg(a, lean(y) + r * cos(v * PI) - 0.06);
              return [x, y + r * sin(v * PI), z];
            },
            box,
          ),
        list = [
          sheet(at, [0, 0.45, 1], wall(0), (a, v, p) => [
            (a / TAU) * TW,
            250 - p[1] * 30,
          ]),
          sheet(
            [...at].reverse(),
            [0.4, 1],
            wall(-0.24),
            (a, v, p) => [(a / TAU) * TW, 250 - p[1] * 30],
            () => 0.35,
          ),
          rope(0.3, 0.42, [0, 300, TW, 262]),
          rope(3.3, 0.34, [0, 300, TW, 262]),
          sheet(
            ring(24),
            [0, 0.3, 0.6, 0.85, 1],
            (a, v) => {
              const p = dome(a, v, 6.9 + 0.35 * cos(8 * a) * v, 0.15, 2.5);
              return p;
            },
            [0, 400, 512, 310],
            (a, v) => 0.5 * (1 - v),
          ),
        ];
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8,
          y = tip(a),
          [x, z] = egg(a, lean(y) - 0.1),
          o = [x, 0, z],
          big = i % 2 === 0;
        list.push(
          // A gold ball on every point, stones round the band.
          sheet(
            span(0, TAU, 6),
            [-1, -0.35, 0.35, 1],
            (u, v) => {
              const f = (v * PI) / 2,
                s = big ? 0.62 : 0.48;
              return [
                x + sin(u) * cos(f) * s,
                y + 0.25 + sin(f) * s,
                z + cos(u) * cos(f) * s,
              ];
            },
            [900, 480, 1000, 420],
          ),
        );
        const [sx, sz] = egg(a, lean(1.8) - 0.05),
          [gx, gz] = egg(a + TAU / 16, lean(1.8) - 0.05);
        list.push(
          stud(
            [sx, 1.8, sz],
            o,
            big ? 1 : 0.78,
            0.55,
            [[540, 700, 540, 780][i % 4], 316, 34],
            [0, 1, 0],
            { l: big ? 1.05 : 0.8, sides: 8, rows: [0, 0.45, 1] },
          ),
          stud(
            [gx, 1.8, gz],
            [gx, 0, gz],
            0.42,
            0.36,
            [860, 316, 30],
            [0, 1, 0],
          ),
        );
      }
      return list;
    },
    paint(c, b, m) {
      const metal = (r, k, ...q) =>
        fill(m, `rgb(0,${r * 255},${k * 255})`, ...q);
      fill(c, "#e8b64c", 0, 0, TW, 512);
      metal(0.27, 1, 0, 0, TW, 512);
      grain(m, [0, 0, TW, 306], 0.35, 3);
      grain(b, [0, 0, TW, 306], 0.06, 3);
      const x8 = TW / 8;
      for (let i = 0; i < 8; i++) {
        const x = i * x8;
        // Chased scrolls either side of each stone, and a leaf up every point.
        for (const at of i ? [x] : [0, TW]) {
          for (const s of [-1, 1]) {
            for (const [g, k, w] of [
              [b, "#f4f4f4", 4],
              [c, "rgba(255,226,150,.5)", 3],
            ]) {
              g.strokeStyle = k;
              g.lineWidth = w;
              g.beginPath();
              g.arc(at + s * 45, 204, 8, 0, TAU);
              g.moveTo(at + s * 36, 184);
              g.quadraticCurveTo(at + s * 52, 176, at + s * 62, 196);
              g.moveTo(at, 128);
              g.quadraticCurveTo(at + s * 17, 104, at, 44);
              g.stroke();
            }
            stroke(c, "rgba(90,50,5,.5)", 2, [
              [at + s * 30, 170],
              [at + s * 34, 226],
            ]);
          }
          // Dirt in the setting around a stone.
          dot(b, "#ffffff", at, 196, 40, 40);
          dot(b, "#606060", at, 196, 34, 34);
          dot(c, "rgba(80,42,4,.55)", at, 196, 38, 38);
        }
      }
      // The rolled rims are a row of small beads.
      fill(b, "#404040", 0, 258, TW, 48);
      fill(c, "#a87a26", 0, 258, TW, 48);
      for (let x = 4; x < TW; x += 9.31) {
        dot(b, "#fff", x, 281, 4.2, 12);
        dot(c, "#f0c564", x, 281, 4, 12);
      }
      // Velvet cap, stones, pearls.
      fill(c, "#6d1020", 0, 306, 520, 100);
      metal(1, 0, 0, 306, 520, 100);
      grain(c, [0, 306, 520, 100], 0.35, 1.4);
      for (const [x, k, l] of [
        [574, "#a3081c", "#ff7a7a"],
        [734, "#0b2f9c", "#7fb0ff"],
        [814, "#0a6b3c", "#7be8ad"],
        [890, "#ece7de", "#ffffff"],
      ]) {
        metal(x > 850 ? 0.3 : 0.06, 0, x - 36, 306, 78, 90);
        fill(c, k, x - 36, 306, 78, 90);
        const g = c.createRadialGradient(x - 9, 338, 1, x, 350, 34);
        g.addColorStop(0, l);
        g.addColorStop(0.35, k);
        g.addColorStop(1, "rgba(0,0,0,.6)");
        fill(c, g, x - 36, 306, 78, 90);
        fill(b, "#808080", x - 36, 306, 78, 90);
      }
    },
  },
};

// Hats with a brim ----------------------------------------------------------
// The plan view (brim and top of the crown) is painted from above in a square, the side of
// the crown as a strip under it.
function brimmed(o) {
  const plan = (_u, _v, p) => [264 - p[0] * 12.4, 264 + p[2] * 12.4];
  return {
    ...o,
    size: [TW, TW],
    build() {
      const { reach, lift, thick, tape } = o,
        us = span(-PI, PI, 40),
        side = line(...o.crown.map(([x, y]) => [x * 9.6, y])),
        crown = (v) => {
          const p = side(v);
          return { x: p.x / 9.6, y: p.y };
        },
        // q -1..0 underside from the head to the edge, 0..1 back over the top.
        brim = (a, q) => {
          const w = 1 - abs(q) ** 1.25,
            r = mix(q < 0 ? -1 : 0.25, reach(a), w),
            [x, z] = egg(a, r),
            t = max(0, r / reach(0));
          return [
            x,
            lift(a, t) +
              thick * 0.5 * sign(q) * sqrt(1 - w ** 8) +
              (q > 0 ? 0.35 * step(0.8, 1, q) : 0),
            z,
          ];
        },
        cup = (a, v) => {
          const s = crown(v),
            [x, z] = egg(a, 0.35, max(0, s.x)),
            p = [x, s.y, z];
          return o.dent ? o.dent(p, a, v) : p;
        },
        rows = o.rows || [0, 0.18, 0.36, 0.5, 0.62, 0.73, 0.84, 0.93, 1],
        cut = o.rows ? 0.6 : 0.62;
      const tapeTop = (v, a) => {
        const y = tape[1] * v;
        let lo = 0,
          hi = 0.6;
        for (let i = 0; i < 12; i++) {
          const m = (lo + hi) / 2;
          if (crown(m).y < y) lo = m;
          else hi = m;
        }
        const [x, , z] = cup(a, lo),
          k = 1 + (tape[0] * (v > 0.98 || v < 0.02 ? 0.45 : 1)) / 10;
        return [x * k, max(y, 0.1), z * k];
      };
      return [
        sheet(us, [-1, -0.62, -0.25, 0], brim, plan, () => 0.3),
        sheet(us, [0, 0.08, 0.35, 0.68, 1], brim, plan),
        sheet(
          us,
          rows.filter((v) => v <= cut),
          cup,
          (a, v, p) => [512 + (a / PI) * 512, 1020 - crown(v).y * 17],
          (a, v) => 0.25 * (1 - step(0, 0.2, v)),
        ),
        sheet(
          us,
          rows.filter((v) => v >= max(...rows.filter((q) => q <= cut))),
          cup,
          plan,
          o.dent && ((a, v, p) => 0.34 * bell(p[0], 1.6) * step(0.6, 0.85, v)),
        ),
        sheet(us, [0, 0.12, 0.9, 1], (a, v) => tapeTop(v, a), [
          0,
          614,
          TW,
          538,
        ]),
        ...(o.extra?.() || []),
      ];
    },
  };
}
// Ribbon ends: flat strips on the band at angle a, each from (x, y) to (x2, y2).
function tails(a, y, box, list) {
  const at = (x, h, out) => {
    const b = a + x / 10.5,
      [ex, ez] = egg(b, out);
    return [ex, y + h, ez];
  };
  return [
    ...list.map(([x0, y0, x1, y1]) =>
      sheet(
        [-1, 1],
        span(0, 1, 3),
        (s, t) => {
          const l = hypot(x1 - x0, y1 - y0) || 1,
            nx = -(y1 - y0) / l,
            ny = (x1 - x0) / l,
            w = mix(0.75, 1.35, t) * s * (x1 > x0 ? -1 : 1);
          return at(
            mix(x0, x1, t) + nx * w,
            mix(y0, y1, t) + ny * w,
            1 + 0.9 * sin(PI * t) * 0.6,
          );
        },
        box,
      ),
    ),
    stud(
      at(0, 0.2, 0.95),
      at(0, 0, 0).map((q, i) => (i === 1 ? 0 : q)),
      1,
      0.7,
      [560, 548, 26],
      [0, 1, 0],
      { sides: 8 },
    ),
  ];
}
function ribbon(c, b, base, light) {
  fill(c, base, 0, 532, TW, 90);
  for (let x = 0; x < TW; x += 5) {
    stroke(c, light, 1.4, [
      [x, 532],
      [x, 622],
    ]);
    stroke(b, "#a8a8a8", 2, [
      [x, 532],
      [x, 622],
    ]);
  }
}
function felt(c, light, dark) {
  fill(c, light, 0, 0, TW, TW);
  const g = c.createRadialGradient(264, 264, 90, 264, 264, 262);
  g.addColorStop(0, "rgba(0,0,0,.05)");
  g.addColorStop(0.42, "rgba(0,0,0,.34)");
  g.addColorStop(0.62, "rgba(0,0,0,.02)");
  g.addColorStop(1, "rgba(0,0,0,.16)");
  fill(c, g, 0, 0, 530, 530);
  // Sweat and handling darken the foot of the crown.
  const s = c.createLinearGradient(0, 1020, 0, 830);
  s.addColorStop(0, dark);
  s.addColorStop(1, "rgba(0,0,0,0)");
  c.globalAlpha = 0.55;
  fill(c, s, 0, 820, TW, 204);
  c.globalAlpha = 1;
}
// Shared by everyone who wears the same hat, made on first use.
const geometry = new Map(),
  skins = new Map();
export function hatGeometry(id) {
  if (!geometry.has(id)) {
    const parts = HATS[id].build(),
      [w, h] = HATS[id].size,
      g = mergeGeometries(parts),
      uv = g.attributes.uv;
    for (const p of parts) p.dispose();
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) / w, 1 - uv.getY(i) / h);
    geometry.set(id, g);
  }
  return geometry.get(id);
}
// Metal needs reflections to look like metal, so crown and helmet keep the physical
// material on every tier; all the cloth is matte on the light ones.
function* skin(id, matte) {
  const hat = HATS[id];
  hatGeometry(id);
  const [map, normalMap, orm] = yield* finish(hat, !matte),
    look = { map, vertexColors: true };
  if (hat.both) look.side = THREE.DoubleSide;
  return matte && !hat.metal
    ? new THREE.MeshLambertMaterial(look)
    : new THREE.MeshStandardMaterial({
        ...look,
        ...(normalMap && { normalMap }),
        ...(orm && { roughnessMap: orm, metalnessMap: orm }),
        roughness: orm ? 1 : hat.rough,
        // Without a normal map a pure metal would look like a mirror.
        metalness: orm ? (matte ? 0.6 : 1) : 0,
      });
}
// Making a hat takes up to a few tenths of a second, so it happens in turns of a few
// milliseconds between the frames, one hat after the other.
const jobs = [];
function turn() {
  const { work, done } = jobs[0],
    until = performance.now() + 3;
  let r;
  try {
    do r = work.next();
    while (!r.done && performance.now() < until);
  } catch {
    // No canvas to be had: plain cloth is better than no hat.
    r = { done: true, value: new THREE.MeshLambertMaterial() };
  }
  if (r.done) {
    jobs.shift();
    done(r.value);
  }
  if (jobs.length) setTimeout(turn, 4);
}
// { material, ready }: the material is null until ready settles.
export function hatSkin(id, matte) {
  const key = id + matte;
  if (!skins.has(key)) {
    const s = { material: null };
    s.ready = new Promise((ok) => {
      jobs.push({
        work: skin(id, matte),
        done: (m) => ok((s.material = m)),
      });
    });
    skins.set(key, s);
    if (jobs.length === 1) setTimeout(turn);
  }
  return skins.get(key);
}
