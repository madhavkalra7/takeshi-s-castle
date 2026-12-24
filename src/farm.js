// The farmyard of Egg Run: bales, hurdles, windmill, barn and nests. The
// course builder (coursemesh.js) hands every part and prop of it to this file.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { texture } from "./assets.js";
import { eggShape } from "./egg.js";
import { flat, planar, planks, rod, tint } from "./coursemesh.js";

const RED = 0x9e3529,
  WHITE = 0xe3dccb,
  OLD = 0xe2d2ba,
  ROOF = 0x7d4a3c,
  SLATE = 0x6b6864,
  TWINE = 0xd9632a;
const straws = [0xf4efe6, 0xe6dfcd, 0xf7ecd6, 0xdcd8c4, 0xefe4d6];
const pickOf = (a, r) => a[Math.floor(r() * a.length)];

// ---- Materials -------------------------------------------------------------
function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}
function printed(c, repeat, anisotropy = 4) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// Coarse cloth, over and under. Twill enough for sacks and for canvas sails.
function weave() {
  const [c, x] = canvas(256, 256);
  x.fillStyle = "#8d7a5a";
  x.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 32; j++)
    for (let i = 0; i < 32; i++) {
      const over = (i + j) % 2,
        k = 178 + Math.random() * 60;
      x.fillStyle = `rgb(${k},${k * 0.9},${k * 0.73})`;
      if (over) x.fillRect(i * 8 - 1, j * 8 + 1, 10, 6);
      else x.fillRect(i * 8 + 1, j * 8 - 1, 6, 10);
      x.fillStyle = "rgba(255,248,225,.25)";
      if (over) x.fillRect(i * 8, j * 8 + 2, 8, 1);
      else x.fillRect(i * 8 + 2, j * 8, 1, 8);
    }
  return printed(c, true);
}
// Farm paint on boards: pale, brushed along the grain, worn through in places.
function brushed() {
  const [c, x] = canvas(512, 512),
    any = Math.random;
  x.fillStyle = "#f4f2ee";
  x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1500; i++) {
    x.fillStyle = `rgba(${any() < 0.4 ? "255,255,255" : "70,56,44"},${any() * 0.13})`;
    x.fillRect(any() * 512, any() * 512, 60 + any() * 300, 1 + any() * 2);
  }
  for (let i = 0; i < 170; i++) {
    const w = 4 + any() ** 3 * 60;
    x.fillStyle = `rgba(108,88,70,${0.2 + any() * 0.45})`;
    x.fillRect(any() * 512, any() * 512, w, 1 + any() * 3);
  }
  return printed(c, true);
}
const CELL = {
  1: [0, 0, 512, 208],
  2: [512, 0, 512, 208],
  3: [0, 208, 512, 208],
  4: [512, 208, 512, 208],
  step: [0, 416, 512, 208],
  eggs: [512, 416, 512, 208],
  farm: [0, 624, 1024, 200],
  feed: [0, 824, 512, 200],
};
// Every painted board of the farm shares one picture.
async function signs() {
  await document.fonts
    ?.load('900 90px "Barlow Condensed"')
    .catch(() => undefined);
  const [c, x] = canvas(1024, 1024);
  const board = (id, bg, fg, lines, size) => {
    const [l, t, w, h] = CELL[id];
    x.save();
    x.beginPath();
    x.rect(l, t, w, h);
    x.clip();
    x.fillStyle = bg;
    x.fillRect(l, t, w, h);
    if (fg) {
      x.strokeStyle = fg;
      x.lineWidth = 9;
      x.strokeRect(l + 13, t + 13, w - 26, h - 26);
    }
    x.fillStyle = fg;
    x.textAlign = "center";
    x.textBaseline = "middle";
    lines.forEach((s, i) => {
      x.font = `italic 900 ${size}px "Barlow Condensed", Impact, sans-serif`;
      x.fillText(
        s,
        l + w / 2,
        t + h / 2 + (i - (lines.length - 1) / 2) * size * 0.9 + size * 0.05,
        w - 60,
      );
    });
    // Planks, grain and flaking paint show through.
    for (let y = t + h / 3; y < t + h - 4; y += h / 3) {
      x.fillStyle = "rgba(30,18,8,.5)";
      x.fillRect(l, y, w, 3);
      x.fillStyle = "rgba(255,255,255,.2)";
      x.fillRect(l, y + 3, w, 2);
    }
    for (let i = 0; i < 260; i++) {
      x.fillStyle = `rgba(70,48,26,${Math.random() * 0.12})`;
      x.fillRect(
        l + Math.random() * w,
        t + Math.random() * h,
        20 + Math.random() * 120,
        1 + Math.random(),
      );
    }
    for (let i = 0; i < 46; i++) {
      x.fillStyle = `rgba(120,96,70,${0.25 + Math.random() * 0.4})`;
      x.fillRect(
        l + Math.random() * w,
        t +
          (Math.random() < 0.6
            ? Math.round(Math.random() * 3) / 3
            : Math.random()) *
            h -
          3,
        3 + Math.random() * 16,
        2 + Math.random() * 4,
      );
    }
    x.restore();
  };
  for (let i = 1; i < 5; i++)
    board(
      i,
      i % 2 ? "#f0e6cf" : "#a8382a",
      i % 2 ? "#a8382a" : "#f3e8d0",
      [`NEST ${i}`],
      150,
    );
  board("step", "#e8b13a", "#33261a", ["STEP OFF,", "DON'T JUMP"], 88);
  board("eggs", "#17706f", "#f3e8d0", ["FRESH EGGS"], 112);
  board("farm", "#f0e6cf", "#a8382a", ["HEADLONG FARM"], 150);
  board("feed", "#cdb68a", "#6d3a26", ["HEN CORN"], 120);
  return printed(c, false, 8);
}
let shared; // the drawn textures, once per visit
export async function farmMaterials(tier) {
  const o = { max: Math.min(512, tier.tex), anisotropy: tier.shadow ? 8 : 2 };
  shared ||= {
    weave: weave(),
    paint: brushed(),
    signs: await signs(),
  };
  const [straw, bump, litter] = await Promise.all([
    texture("tex/straw_diff.webp", o),
    tier.normals ? texture("tex/straw_nor.webp", { ...o, srgb: false }) : null,
    texture("tex/straw_litter.webp", { ...o, repeat: false }),
  ]);
  const matte = ({ roughness = 0.92, ...p }) =>
    tier.pbr
      ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness, ...p })
      : new THREE.MeshLambertMaterial({ vertexColors: true, ...p });
  const m = {
    straw: matte({ map: straw }),
    litter: matte({
      map: litter,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    painted: matte({ map: shared.paint, roughness: 0.62 }),
    jute: matte({ map: shared.weave, side: THREE.DoubleSide }),
    farmsign: matte({ map: shared.signs, side: THREE.DoubleSide }),
  };
  // Straw is all relief, so matte tiers with normal maps show it as well.
  if (bump) m.straw.normalMap = bump;
  return m;
}

// ---- Building blocks -------------------------------------------------------
// Painted boards and bare ones are different materials. The grain of the paint
// runs across its picture, that of the bare planks up it.
const PAINTS = [RED, WHITE, ROOF, SLATE];
function grain(g, c, k, r, across) {
  g.userData.painted = PAINTS.includes(c);
  return planar(tint(g, c, k), 0.5, r(), r(), across !== g.userData.painted);
}
const box = (w, h, d, c, r, k = 0.35) =>
  grain(
    new THREE.BoxGeometry(w, h, d),
    c,
    (r() - 0.5) * k,
    r,
    w >= d && w >= h,
  );
function lay(put, g, m) {
  put(g.userData.painted ? "painted" : "board", g, m);
}
// A squared timber from a to b.
function spar(a, b, t, c, r, w = t) {
  const A = new THREE.Vector3(...a),
    d = new THREE.Vector3(...b).sub(A),
    L = d.length(),
    m = new THREE.Matrix4().lookAt(
      new THREE.Vector3(),
      d,
      Math.abs(d.y) > L * 0.99
        ? new THREE.Vector3(1, 0, 0)
        : new THREE.Vector3(0, 1, 0),
    );
  return box(w, t, L, c, r)
    .applyMatrix4(m)
    .translate(...A.addScaledVector(d, 0.5).toArray());
}
const log = (a, b, rad, r) =>
  planar(tint(rod(a, b, rad, 9), 0xd8c6b2, (r() - 0.5) * 0.3), 0.7, r(), r());
// Plain boards for places nobody runs on.
function floor(w, h, d, r) {
  const n = Math.round(d / 0.26);
  return Array.from({ length: n }, (_, i) =>
    planar(
      tint(
        new THREE.BoxGeometry(w + (r() - 0.5) * 0.08, h, d / n - 0.018),
        0xe6d3b4,
        (r() - 0.5) * 0.42,
      ),
      0.55,
      r() * 7,
      r() * 7,
    ).translate(0, 0, -d / 2 + ((i + 0.5) * d) / n),
  );
}
function plate(id, w, h) {
  const [l, t, cw, ch] = CELL[id],
    g = tint(new THREE.PlaneGeometry(w, h), 0xffffff),
    uv = g.attributes.uv;
  for (let i = 0; i < 4; i++)
    uv.setXY(
      i,
      (l + 2 + uv.getX(i) * (cw - 4)) / 1024,
      1 - (t + 2 + (1 - uv.getY(i)) * (ch - 4)) / 1024,
    );
  return g;
}
// Twine round a bale with its corners cut, turning about y.
function band(w, h) {
  const g = new THREE.CylinderGeometry(1, 1, 0.02, 8, 1, true),
    p = g.attributes.position,
    cut = 0.035;
  for (let i = 0; i < p.count; i++) {
    const k = i % 9,
      sx = k % 8 < 4 ? 1 : -1,
      sz = (k + 2) % 8 < 4 ? 1 : -1,
      flank = [1, 2, 5, 6].includes(k % 8);
    p.setX(i, sx * (w / 2 + 0.003 - (flank ? 0 : cut)));
    p.setZ(i, sz * (h / 2 + 0.003 - (flank ? cut : 0)));
  }
  g.computeVertexNormals();
  return tint(g, TWINE);
}
// One tied bale, its straw lying along the longer side.
function bale(w, h, d, r) {
  const g = new RoundedBoxGeometry(w - 0.012, h - 0.012, d - 0.012, 1, 0.055),
    P = g.attributes.position,
    seed = r() * 9;
  // Pressed by hand: the faces belly out, and no two are alike.
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i) / w,
      y = P.getY(i) / h,
      z = P.getZ(i) / d,
      k = 1 + 0.022 * Math.sin(x * 7 + y * 5 + z * 6 + seed);
    P.setXYZ(i, P.getX(i) * k, P.getY(i), P.getZ(i) * k);
  }
  const along = w >= d;
  planar(tint(g, pickOf(straws, r), 0.12 + (r() - 0.5) * 0.36), 0.85, r(), r());
  if (!along) {
    // Turn the picture on top so the straw still runs lengthwise.
    const n = g.attributes.normal,
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      if (Math.abs(n.getY(i)) > 0.7) uv.setXY(i, uv.getY(i), uv.getX(i));
  }
  const ties = [-0.24, 0.24].map((k) => {
    const [across, long] = along ? [d, w] : [w, d],
      g = band(across, h)
        .translate(0, k * long, 0)
        .rotateX(Math.PI / 2);
    return along ? g.rotateY(Math.PI / 2) : g;
  });
  return [g, ties];
}
// Fills a box with bales in a bond, leaving out those nobody can see.
function stackOf(s, r, out) {
  const wide = s[0] >= s[2],
    L = wide ? s[0] : s[2],
    D = wide ? s[2] : s[0],
    nl = Math.max(1, Math.round(L / 1.08)),
    nd = Math.max(1, Math.round(D / 0.56)),
    ny = Math.max(1, Math.round(s[1] / 0.5));
  for (let k = 0; k < ny; k++) {
    const odd = k % 2 && nl > 1;
    for (let i = 0; i < nl + (odd ? 1 : 0); i++) {
      const from = odd ? Math.max(0, i - 0.5) : i,
        to = odd ? Math.min(nl, i + 0.5) : i + 1;
      for (let j = 0; j < nd; j++) {
        if (k < ny - 1 && from > 0 && to < nl && j && j < nd - 1) continue;
        const l = ((to - from) * L) / nl,
          a = -L / 2 + ((from + to) / 2) * (L / nl),
          b = -D / 2 + (j + 0.5) * (D / nd),
          [g, ties] = bale(wide ? l : D / nd, s[1] / ny, wide ? D / nd : l, r),
          turn = (r() - 0.5) * 0.03,
          y = -s[1] / 2 + (k + 0.5) * (s[1] / ny);
        out("straw", g.rotateY(turn).translate(wide ? a : b, y, wide ? b : a));
        for (const q of ties)
          out("pad", q.rotateY(turn).translate(wide ? a : b, y, wide ? b : a));
      }
    }
  }
}
// Upright barn boards between two heights, with holes cut for hatches.
function boards(x0, x1, low, high, holes, c, r, out) {
  const n = Math.round((x1 - x0) / 0.31),
    w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * w,
      hole = holes.find((q) => x > q[0] && x < q[1]),
      spans = hole
        ? [
            [low(x), hole[2]],
            [hole[3], high(x)],
          ]
        : [[low(x), high(x)]];
    const k = (r() - 0.5) * 0.5;
    for (const [a, b] of spans)
      if (b - a > 0.05)
        out(
          grain(
            new THREE.BoxGeometry(w - 0.014, b - a, 0.05),
            c,
            0.1 + k,
            r,
            false,
          ).translate(x, (a + b) / 2, (i % 2) * 0.018),
        );
  }
}
// Lapped weatherboards round a four-sided house.
function siding(w, h, d, c, r, out, x, y, z) {
  const n = Math.round(h / 0.3),
    s = h / n;
  for (let i = 0; i < n; i++) {
    const g = new THREE.BoxGeometry(w, s + 0.02, d),
      P = g.attributes.position;
    for (let k = 0; k < P.count; k++)
      if (P.getY(k) > 0)
        P.setXYZ(
          k,
          P.getX(k) * (1 - 0.07 / w),
          P.getY(k),
          P.getZ(k) * (1 - 0.07 / d),
        );
    out(
      grain(g, c, (r() - 0.5) * 0.2, r, true).translate(
        x,
        y + (i + 0.5) * s,
        z,
      ),
    );
  }
}
// Thatch: three thick courses of straw down each slope, ridge along z.
function thatch(half, rise, len, r, out, x, y, z) {
  const a = Math.atan2(rise, half),
    L = Math.hypot(rise, half);
  for (const e of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const g = new RoundedBoxGeometry(L * 0.42, 0.17, len - i * 0.02, 1, 0.07);
      planar(
        tint(g, i % 2 ? 0xc9bda4 : 0xd6cbb4, (r() - 0.5) * 0.2),
        0.9,
        r(),
        r(),
      );
      const t = ((i + 0.62) / 3) * L;
      out(
        g
          .rotateZ(-e * (a - 0.05))
          .translate(
            x + e * Math.cos(a) * t,
            y - Math.sin(a) * t + 0.1 - i * 0.015,
            z,
          ),
      );
    }
  out(
    planar(
      tint(new THREE.CylinderGeometry(0.15, 0.15, len + 0.08, 8), 0xdcd2bc),
      0.9,
      r(),
      r(),
    )
      .rotateX(Math.PI / 2)
      .translate(x, y + 0.08, z),
  );
}

// ---- Fixed parts -----------------------------------------------------------
export function farmPart(p, s, m, { put, pile, r }) {
  switch (p.mat) {
    case "bales":
      stackOf(s, r, (mat, g) => put(mat, g, m));
      // The haystack stands on a raft of its own between the decks.
      if (s[0] > 7) {
        const base = p.p[1] - s[1] / 2;
        for (const g of floor(s[0] + 0.3, 0.4, s[2] + 0.1, r))
          put("wood", g.translate(0, -s[1] / 2 - 0.2, 0), m);
        for (const x of [-1, 0, 1])
          for (const z of [-1, 1])
            pile(
              p.p[0] + x * (s[0] / 2 - 0.3),
              base,
              p.p[2] + z * (s[2] / 2 - 0.4),
              0.2,
            );
      }
      break;
    case "hurdle": {
      // A sheep hurdle: rails let into posts, a brace, a white top bar.
      const [w, h] = s,
        n = Math.max(1, Math.round(w / 2.1));
      for (let i = 0; i <= n; i++)
        lay(
          put,
          box(0.1, h + 0.14, 0.11, RED, r).translate(
            -w / 2 + 0.05 + (i / n) * (w - 0.1),
            0.03,
            0,
          ),
          m,
        );
      for (let k = 0; k < 4; k++)
        lay(
          put,
          box(w, 0.09, 0.05, OLD, r, 0.5).translate(
            0,
            -h / 2 + 0.14 + k * 0.185,
            0.02,
          ),
          m,
        );
      lay(
        put,
        box(w + 0.04, 0.13, 0.13, WHITE, r, 0.1).translate(0, h / 2 - 0.06, 0),
        m,
      );
      for (let i = 0; i < n; i++) {
        const a = -w / 2 + (i / n) * w,
          b = a + w / n,
          turn = i % 2 ? [b, a] : [a, b];
        lay(
          put,
          spar(
            [turn[0], -h / 2 + 0.1, -0.03],
            [turn[1], h / 2 - 0.14, -0.03],
            0.035,
            OLD,
            r,
            0.08,
          ),
          m,
        );
      }
      break;
    }
    case "timber":
      // The narrow way over: one squared trunk with painted ends.
      lay(
        put,
        planar(
          tint(new RoundedBoxGeometry(s[0], s[1], s[2], 1, 0.035), OLD, 0.4),
          0.5,
          r(),
          r(),
          false,
        ),
        m,
      );
      for (const e of [-1, 1])
        for (let k = 0; k < 3; k++)
          put(
            "pad",
            tint(
              new RoundedBoxGeometry(
                s[0] + 0.012,
                s[1] + 0.012,
                0.16,
                1,
                0.035,
              ),
              k % 2 ? WHITE : RED,
            ).translate(0, 0, e * (s[2] / 2 - 0.1 - k * 0.16)),
            m,
          );
      for (const z of [-0.33, 0, 0.33])
        pile(p.p[0], p.p[1], p.p[2] + z * s[2], 0.14);
      break;
    case "chute": {
      // Laid boards with raised sides; the bales wear the middle pale.
      const [w, h, L] = s;
      for (let i = 0; i < 5; i++)
        put(
          "wood",
          planar(
            tint(
              new THREE.BoxGeometry(w / 5 - 0.015, h, L),
              i === 2 ? 0xf6e6c8 : 0xdcc4a0,
              (r() - 0.5) * 0.3,
            ),
            0.55,
            r(),
            r(),
          ).translate(-w / 2 + (i + 0.5) * (w / 5), 0, 0),
          m,
        );
      for (const e of [-1, 1]) {
        lay(
          put,
          box(0.07, 0.42, L, RED, r).translate(e * (w / 2 + 0.03), 0.12, 0),
          m,
        );
        lay(
          put,
          box(0.11, 0.05, L, WHITE, r).translate(e * (w / 2 + 0.03), 0.35, 0),
          m,
        );
      }
      break;
    }
    case "field": {
      // The hill: turf held in by a wall of logs, standing in the lake.
      const [w, h, L] = s;
      put(
        "dirt",
        planar(
          tint(new THREE.BoxGeometry(...s, 6, 1, 10), 0xf2ffd8, 0.5),
          0.24,
          r(),
          r(),
        ),
        m,
      );
      const top = (z) =>
          p.p[1] +
          h / 2 / Math.cos(p.rot[0]) -
          (z - p.p[2]) * Math.tan(p.rot[0]),
        front = p.p[2] + (L / 2) * Math.cos(p.rot[0]);
      for (let y = top(front) - 0.2; y > -0.6; y -= 0.4)
        put(
          "bark",
          log(
            [-w / 2 - 1.1, y, front + 0.02],
            [w / 2 + 1.1, y, front + 0.02],
            0.215,
            r,
          ),
        );
      lay(
        put,
        box(w + 2.3, 0.1, 0.5, OLD, r).translate(
          0,
          top(front) + 0.0,
          front - 0.02,
        ),
      );
      const back = 2 * p.p[2] - front;
      for (const e of [-1, 1]) {
        for (let y = top(front) - 0.6; y > -0.6; y -= 0.4)
          put(
            "bark",
            log(
              [e * (w / 2 + 1.1), y, front],
              [e * (w / 2 + 1.1), y, back],
              0.215,
              r,
            ),
          );
        // Above the level logs the side steps up with the slope.
        for (let z = front - 1.5; z > back; z -= 2.05)
          lay(
            put,
            box(0.2, top(z) - top(front) + 0.9, 2.05, OLD, r, 0.5).translate(
              e * (w / 2 + 1.05),
              (top(z) + top(front) - 0.9) / 2 - 0.2,
              z - 0.5,
            ),
          );
        for (let z = front; z > back; z -= 3.4)
          pile(e * (w / 2 + 1.32), top(front), z, 0.2);
      }
    }
  }
}

// ---- Moving parts ----------------------------------------------------------
export function farmMover(p, s, r) {
  if (p.mat === "sack") {
    // A full sack on a rope: bellied below, gathered and tied above.
    const R = p.r,
      h = p.h / 2,
      prof = [
        [0, -h],
        [R * 0.7, -h + 0.02],
        [R * 0.98, -h + 0.16],
        [R * 1.05, -h * 0.35],
        [R * 0.98, h * 0.3],
        [R * 0.72, h * 0.72],
        [R * 0.26, h * 0.94],
        [R * 0.2, h],
        [R * 0.34, h + 0.13],
        [R * 0.3, h + 0.2],
      ],
      g = new THREE.LatheGeometry(
        prof.map((q) => new THREE.Vector2(...q)),
        20,
      ),
      P = g.attributes.position,
      uv = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const a = Math.atan2(P.getZ(i), P.getX(i)),
        y = P.getY(i),
        // Folds run down from the knot.
        k =
          1 +
          0.07 * Math.max(0, y / h) * Math.sin(a * 9) +
          0.025 * Math.sin(a * 3 + y * 4);
      P.setX(i, P.getX(i) * k);
      P.setZ(i, P.getZ(i) * k);
      uv.setXY(i, uv.getX(i) * 5, y * 2.2);
    }
    g.computeVertexNormals();
    const rope = [];
    for (const [a, b, q] of [
      [h, p.motion.len, 0.032],
      [h * 0.9, h * 0.97, 0.12],
    ])
      rope.push(
        tint(new THREE.CylinderGeometry(q, q, b - a, 7), 0xc9a469).translate(
          0,
          (a + b) / 2,
          0,
        ),
      );
    const bent = [1, -1].map((e) => {
      const wide = new THREE.PlaneGeometry(0.62, 0.26, 6, 1),
        q = wide.attributes.position,
        [l, t, cw, ch] = CELL.feed;
      for (let i = 0; i < q.count; i++) {
        const a = q.getX(i) / (R * 1.09);
        wide.attributes.uv.setXY(
          i,
          (l + 40 + wide.attributes.uv.getX(i) * (cw - 80)) / 1024,
          1 - (t + 24 + (1 - wide.attributes.uv.getY(i)) * (ch - 48)) / 1024,
        );
        q.setXYZ(
          i,
          Math.sin(a) * R * 1.09,
          q.getY(i) - h * 0.2,
          Math.cos(a) * R * 1.09,
        );
      }
      return tint(wide, 0xffffff).rotateY(e > 0 ? 0 : Math.PI);
    });
    return [
      { mat: "jute", g: flat([tint(g, 0xfff2d8, 0.15), ...rope]) },
      { mat: "farmsign", g: flat(bent) },
    ];
  }
  if (p.mat === "roundbale") {
    const R = p.r,
      h = p.h,
      body = new THREE.CylinderGeometry(R, R, h, 28, 5, true),
      P = body.attributes.position,
      uv = body.attributes.uv,
      parts = [];
    for (let i = 0; i < P.count; i++) {
      const a = Math.atan2(P.getZ(i), P.getX(i)),
        edge = Math.abs(P.getY(i)) > h * 0.45 ? 0.95 : 1,
        k =
          edge *
          (1 +
            0.014 * Math.sin(a * 5 + P.getY(i) * 6) +
            0.01 * Math.sin(a * 11));
      P.setX(i, P.getX(i) * k);
      P.setZ(i, P.getZ(i) * k);
      uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * h * 0.95);
    }
    body.computeVertexNormals();
    parts.push(tint(body, 0xf0e8d8, 0.15));
    // Rolled up like a rug: rings of straw that lie round the middle.
    const rings = 7;
    for (const e of [-1, 1])
      for (let i = 0; i < rings; i++) {
        const a = (i / rings) * R * 0.955,
          b = ((i + 1) / rings) * R * 0.955,
          g = new THREE.RingGeometry(a, b, 24, 1),
          q = g.attributes.position,
          u = g.attributes.uv,
          deep = i % 2 ? 0.018 : 0;
        for (let k = 0; k < q.count; k++) {
          const l = Math.hypot(q.getX(k), q.getY(k)),
            t = Math.floor(k % 25) / 24;
          u.setXY(
            k,
            t * Math.max(1, Math.round((a + b) * 3)),
            l * 0.9 + i * 0.13,
          );
        }
        parts.push(
          tint(g, i % 2 ? 0xd6ccb8 : 0xf0e8d8, 0.05)
            .rotateX((-e * Math.PI) / 2)
            .translate(0, e * (h / 2 - deep), 0),
        );
      }
    const net = [-0.36, -0.12, 0.12, 0.36].map((k) =>
      tint(
        new THREE.CylinderGeometry(R * 1.022, R * 1.022, 0.028, 24, 1, true),
        TWINE,
      ).translate(0, k * h, 0),
    );
    return [{ mat: "straw", g: flat([...parts, ...net]) }];
  }
  if (p.mat === "sail") {
    // One spar with a sail at either end: a lattice, half dressed in canvas.
    const [L, H, W] = s,
      wood = [box(L, H, 0.2, OLD, r).translate(0, 0, 0)],
      cloth = [],
      pads = [];
    for (const e of [-1, 1]) {
      for (let x = 1.15; x < L / 2 - 0.1; x += 0.56)
        wood.push(box(0.05, 0.05, W, OLD, r).translate(e * x, 0.02, 0));
      for (const z of [-0.5, 0.5])
        wood.push(
          box(L / 2 - 1.1, 0.06, 0.07, WHITE, r).translate(
            e * (L / 4 + 0.55),
            0.01,
            z * (W - 0.07),
          ),
        );
      for (const z of [-1, 1]) {
        const g = new THREE.PlaneGeometry(
            L / 2 - 1.9,
            W / 2 - 0.12,
            8,
            1,
          ).rotateX(-Math.PI / 2),
          q = g.attributes.position,
          u = g.attributes.uv;
        for (let i = 0; i < q.count; i++) {
          // Canvas bellies a little between the bars.
          q.setY(
            i,
            -0.03 - 0.035 * Math.abs(Math.sin((q.getX(i) / 0.56) * Math.PI)),
          );
          u.setXY(i, q.getX(i) * 1.6, q.getZ(i) * 1.6);
        }
        cloth.push(
          tint(g, 0xfff3dc, 0.4).translate(
            e * (L / 4 + 0.2),
            0,
            z * (W / 4 + 0.03),
          ),
        );
      }
      pads.push(
        tint(new RoundedBoxGeometry(0.62, H + 0.06, W, 2, 0.07), RED).translate(
          e * (L / 2 - 0.31),
          0,
          0,
        ),
      );
      pads.push(
        tint(
          new RoundedBoxGeometry(0.2, H + 0.08, W + 0.02, 2, 0.07),
          WHITE,
        ).translate(e * (L / 2 - 0.34), 0, 0),
      );
    }
    return [
      { mat: "painted", g: flat([...wood, ...pads]) },
      { mat: "jute", g: flat(cloth) },
    ];
  }
  // A punt: boards over two floats, yellow lips where you step on and off.
  const [w, h, d] = s,
    hull = [],
    top = planks(w, h, d, r);
  for (const x of [-1, 0, 1])
    hull.push(
      planar(
        tint(
          new THREE.CylinderGeometry(0.3, 0.3, d + 0.1, 12).rotateX(
            Math.PI / 2,
          ),
          0xd8c6b2,
        ),
        0.7,
        r(),
        r(),
      ).translate(x * (w / 2 - 0.34), -h / 2 - 0.22, 0),
    );
  const lips = [-1, 1].flatMap((e) => [
    tint(
      new RoundedBoxGeometry(w + 0.04, 0.14, 0.14, 1, 0.03),
      0xe0a81c,
    ).translate(0, h / 2 - 0.062, e * (d / 2 - 0.06)),
    ...[-1, 1].map((x) =>
      tint(
        new THREE.TorusGeometry(0.17, 0.065, 6, 14).rotateY(Math.PI / 2),
        0x2b2d2f,
      ).translate(x * (w / 2 + 0.03), -0.05, e * d * 0.28),
    ),
  ]);
  return [
    { mat: "wood", g: flat([...top, ...hull]) },
    { mat: "pad", g: flat(lips) },
  ];
}

// ---- Scenery ---------------------------------------------------------------
export function farmProp(q, { put, pile, r }) {
  const [x, y, z] = q.p,
    at = (g, dx = 0, dy = 0, dz = 0) => g.translate(x + dx, y + dy, z + dz),
    wood = (g) => lay(put, g);
  if (q.model === "nest") {
    // A thatched stall beside the deck, with a trough of spare eggs in straw.
    const s = q.ry,
      n = q.s,
      face = 0.35;
    for (const g of floor(2.7, 0.3, 4.6, r)) put("wood", at(g, 0, -0.15, 0));
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        pile(x + a * 1.15, y - 0.2, z + b * 2, 0.16);
        wood(at(box(0.13, 2.35, 0.13, OLD, r), a * 1.08, 1.17, b * 1.85));
        wood(
          spar(
            [x + a * 1.08, y + 1.75, z + b * 1.85],
            [x + a * 1.08, y + 2.3, z + b * 1.25],
            0.07,
            OLD,
            r,
          ),
        );
      }
    for (const b of [-1, 1])
      wood(at(box(2.5, 0.13, 0.13, OLD, r), 0, 2.3, b * 1.85));
    for (const a of [-1, 1])
      wood(at(box(0.13, 0.13, 4.2, OLD, r), a * 1.08, 2.38, 0));
    thatch(1.62, 0.95, 4.9, r, (g) => put("straw", g), x, y + 3.18, z);
    // Gable boards, and the sign the runners see.
    for (const b of [-1, 1])
      boards(
        -1.15,
        1.15,
        () => 2.36,
        (v) => 3.12 - Math.abs(v) * 0.6,
        [],
        RED,
        r,
        (g) => wood(at(g, 0, 0, b * 1.86)),
      );
    wood(at(box(2.36, 0.94, 0.05, OLD, r), 0, 1.98, 1.95));
    put("farmsign", at(plate(n, 2.3, 0.9), 0, 1.98, 1.985));
    // The trough leans its open side to the deck.
    const X = x - s * face;
    for (const e of [-1, 1]) {
      wood(
        box(0.05, 0.46, 3, 0xd8c3a2, r)
          .rotateZ(-e * 0.42)
          .translate(X + e * 0.36, y + 0.72, z),
      );
      wood(
        box(0.92, 0.52, 0.06, 0xd8c3a2, r).translate(X, y + 0.7, z + e * 1.49),
      );
      for (const b of [-1, 1])
        wood(
          spar(
            [X + e * 0.42, y, z + b * 1.3],
            [X - e * 0.1, y + 0.62, z + b * 1.3],
            0.08,
            OLD,
            r,
          ),
        );
    }
    wood(box(0.5, 0.05, 3, OLD, r).translate(X, y + 0.52, z));
    put(
      "straw",
      planar(
        tint(new RoundedBoxGeometry(0.72, 0.3, 2.9, 1, 0.1), 0xf4ecdc, 0.2),
        0.9,
        r(),
        r(),
      ).translate(X, y + 0.68, z),
    );
    for (let i = 0; i < 13; i++) {
      const g = eggShape(0.2 + r() * 0.03, 12, 8);
      tint(g, pickOf([0xf0e4cc, 0xe8d4b4, 0xf4ecdc, 0xd9b890], r), 0.1);
      put(
        "pad",
        g
          .rotateX(0.9 + r() * 0.9)
          .rotateY(r() * 6.28)
          .translate(
            X + (i % 2 ? 0.15 : -0.14) + (r() - 0.5) * 0.05,
            y + 0.9,
            z - 1.24 + i * 0.205,
          ),
      );
    }
    wood(at(box(0.05, 0.42, 1.5, OLD, r), -s * 1.17, 1.42, 0.6));
    put(
      "farmsign",
      plate("eggs", 1.44, 0.4)
        .rotateY((-s * Math.PI) / 2)
        .translate(x - s * 1.205, y + 1.42, z + 0.6),
    );
    const [g, ties] = bale(0.56, 0.5, 1.05, r);
    for (const [mat, k] of [["straw", g], ...ties.map((k) => ["pad", k])])
      put(mat, at(k, s * 0.9, 0.25, -1.2));
    put("litter", at(litterCard(2.4, r), 0, 0.012, 0));
  } else if (q.model === "board") {
    // Friendly advice on both corners of the haystack.
    for (const e of [-1, 1]) {
      wood(at(box(0.09, 1.5, 0.09, OLD, r), e * 3.2, 0.7, 0.05));
      wood(at(box(1.34, 0.58, 0.05, OLD, r), e * 2.98, 1.25, 0.12));
      put("farmsign", at(plate("step", 1.3, 0.54), e * 2.98, 1.25, 0.152));
    }
  } else if (q.model === "hoist") {
    const h = q.s + 0.14,
      sides = q.ry ? [q.ry] : [-1, 1],
      far = 3.45,
      pole = (a, b, rad) => put("bark", log(a, b, rad, r));
    for (const e of sides) {
      pole([x + e * (far + 0.25), -3, z], [x + e * far, y + h + 0.35, z], 0.15);
      pole(
        [x + e * (far + 0.03), y + h - 1.5, z],
        [x + e * (far - 1.5), y + h, z],
        0.09,
      );
      if (q.ry)
        for (const b of [-1, 1])
          pole(
            [x + e * (far + 0.2), y + 1.2, z],
            [x + e * (far + 0.25), -2, z + b * 1.7],
            0.1,
          );
      // Rope lashings where the poles cross.
      put(
        "jute",
        tint(new THREE.CylinderGeometry(0.2, 0.2, 0.34, 9), 0xc9a469).translate(
          x + e * far,
          y + h,
          z,
        ),
      );
    }
    pole(
      [x - (sides.length > 1 ? far + 0.4 : sides[0] * 0.5), y + h, z],
      [x + sides.at(-1) * (far + 0.4), y + h, z],
      0.13,
    );
    put(
      "jute",
      tint(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 9), 0xc9a469)
        .rotateZ(Math.PI / 2)
        .translate(x, y + h, z),
    );
  } else if (q.model === "mill") {
    // A post mill: the house stands on a trestle, high enough to run beneath.
    const hub = q.s,
      f = z + 2.0, // front wall
      b = z - 1.9,
      mid = (f + b) / 2,
      floor = 4.75,
      wall = 3.35,
      hw = 1.75;
    siding(hw * 2, wall, f - b, WHITE, r, wood, x, y + floor, mid);
    wood(at(box(hw * 2 + 0.24, 0.26, f - b + 0.24, OLD, r), 0, floor, mid - z));
    // Cap: a steep shingle roof, ridge along the course.
    const rise = 1.9,
      over = 0.32,
      A = Math.atan2(rise, hw + over),
      len = Math.hypot(rise, hw + over);
    for (const e of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const t = ((i + 0.55) / 6) * len;
        wood(
          box(len / 6 + 0.07, 0.07, f - b + 0.7, ROOF, r, 0.4)
            .rotateZ(-e * (A - 0.07))
            .translate(
              x + e * Math.cos(A) * t,
              y + floor + wall + rise - Math.sin(A) * t - 0.02,
              mid,
            ),
        );
      }
    for (const [w, e] of [
      [f, 1],
      [b, -1],
    ]) {
      boards(
        -hw,
        hw,
        () => floor + wall - 0.05,
        (v) => floor + wall + rise * (1 - Math.abs(v) / (hw + over)) - 0.06,
        [],
        WHITE,
        r,
        (g) => wood(at(g, 0, 0, w - z - e * 0.04)),
      );
      for (const k of [-1, 1])
        wood(
          spar(
            [x + k * (hw + over), y + floor + wall - 0.02, w + e * 0.32],
            [x, y + floor + wall + rise + 0.02, w + e * 0.32],
            0.16,
            RED,
            r,
            0.05,
          ),
        );
      for (const k of [-1, 1])
        wood(
          at(
            box(0.14, wall, 0.08, RED, r),
            k * (hw - 0.05),
            floor + wall / 2,
            w - z + e * 0.02,
          ),
        );
    }
    // Windows and the little door at the back.
    for (const [wx, wy, wz, w, h] of [
      [0, floor + 1.15, f - z, 0.7, 0.8],
      [0, floor + 1.1, b - z, 0.9, 1.9],
    ]) {
      wood(
        at(
          box(w + 0.2, h + 0.2, 0.08, RED, r),
          wx,
          wy,
          wz + Math.sign(wz) * 0.02,
        ),
      );
      put(
        "iron",
        at(
          tint(new THREE.BoxGeometry(w, h, 0.1), 0x20262b),
          wx,
          wy,
          wz + Math.sign(wz) * 0.025,
        ),
      );
      wood(
        at(box(0.05, h, 0.13, WHITE, r), wx, wy, wz + Math.sign(wz) * 0.025),
      );
      wood(
        at(box(w, 0.05, 0.13, WHITE, r), wx, wy, wz + Math.sign(wz) * 0.025),
      );
    }
    // Axle, hub and the painted boss that ends in front of the sails.
    const axle = z + 3.2;
    put(
      "bark",
      planar(
        tint(new THREE.CylinderGeometry(0.2, 0.24, 1.7, 14), 0xd8c6b2),
        0.7,
      )
        .rotateX(Math.PI / 2)
        .translate(x, y + hub, axle - 0.75),
    );
    put(
      "pad",
      tint(new THREE.CylinderGeometry(0.42, 0.42, 0.42, 18), RED)
        .rotateX(Math.PI / 2)
        .translate(x, y + hub, axle + 0.02),
    );
    put(
      "pad",
      tint(new THREE.SphereGeometry(0.3, 16, 8), 0xe0a81c)
        .scale(1, 1, 0.6)
        .translate(x, y + hub, axle + 0.23),
    );
    // The trestle straddles the gangway.
    for (const e of [-1, 1]) {
      for (const w of [f - 0.4, b + 0.4]) {
        wood(
          spar(
            [x + e * 3.3, -2.5, w],
            [x + e * 1.95, y + floor, w],
            0.3,
            OLD,
            r,
          ),
        );
        wood(
          spar(
            [x + e * 2.62, y + 1.1, w],
            [x + e * 0.95, y + floor - 0.1, w],
            0.17,
            OLD,
            r,
          ),
        );
      }
      wood(
        spar(
          [x + e * 2.6, y + 0.3, f - 0.4],
          [x + e * 2.15, y + floor - 0.5, b + 0.4],
          0.16,
          OLD,
          r,
        ),
      );
      wood(
        spar(
          [x + e * 2.6, y + 0.3, b + 0.4],
          [x + e * 2.15, y + floor - 0.5, f - 0.4],
          0.16,
          OLD,
          r,
        ),
      );
    }
  } else if (q.model === "barn") {
    barn(x, y, z, q.s, put, r);
  }
}
function barn(x, y, z, loft, put, r) {
  const deep = 4.6,
    half = 6.35,
    eave = loft + 2.2,
    knee = [4.3, loft + 3.9],
    ridge = loft + 5.2,
    wood = (g) => lay(put, g.translate(x, y, z)),
    roof = (v) => {
      const a = Math.abs(v);
      return a < knee[0]
        ? ridge - ((ridge - knee[1]) * a) / knee[0]
        : knee[1] - ((knee[1] - eave) * (a - knee[0])) / (half - knee[0]);
    };
  const hatches = [-3.6, 0, 3.6].map((v) => [
    v - 0.92,
    v + 0.92,
    loft - 0.1,
    loft + 1.86,
  ]);
  boards(
    -half,
    half,
    () => loft - 0.35,
    (v) => roof(v) - 0.06,
    hatches,
    RED,
    r,
    (g) => wood(g.translate(0, 0, -0.02)),
  );
  boards(
    -half,
    half,
    () => loft - 0.35,
    (v) => roof(v) - 0.06,
    [],
    RED,
    r,
    (g) => wood(g.translate(0, 0, -deep)),
  );
  for (const e of [-1, 1]) {
    // Gable ends of the loft, and the posts the runners pass between.
    boards(
      -deep,
      0,
      () => loft - 0.35,
      () => eave,
      [],
      RED,
      r,
      (g) => wood(g.rotateY(Math.PI / 2).translate(e * half, 0, -deep)),
    );
    for (const w of [-0.12, -deep + 0.12]) {
      wood(
        box(0.34, y + loft + 2, 0.34, OLD, r).translate(
          e * (half - 0.2),
          (loft - y - 2) / 2,
          w,
        ),
      );
      wood(
        spar(
          [e * (half - 0.2), loft - 1.6, w],
          [e * (half - 1.7), loft - 0.3, w],
          0.17,
          OLD,
          r,
        ),
      );
    }
    // Weatherboarded side aisles, half open like a cart shed.
    boards(
      -deep,
      0,
      () => 0.0,
      () => 1.5,
      [],
      RED,
      r,
      (g) => wood(g.rotateY(Math.PI / 2).translate(e * half, 0, -deep)),
    );
    wood(box(0.12, 0.1, deep, WHITE, r).translate(e * half, 1.53, -deep / 2));
    // Two slopes a side.
    for (const [a, b] of [
      [[0, ridge], knee],
      [knee, [half + 0.45, eave - 0.36]],
    ]) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
        t = Math.atan2(a[1] - b[1], b[0] - a[0]),
        n = Math.round(L / 0.42);
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n;
        wood(
          box(L / n + 0.08, 0.06, deep + 1, SLATE, r, 0.45)
            .rotateZ(-e * (t - 0.08))
            .translate(
              e * (a[0] + (b[0] - a[0]) * k),
              a[1] + (b[1] - a[1]) * k + 0.05,
              -deep / 2,
            ),
        );
      }
      for (const w of [0.47, -deep - 0.47])
        wood(
          spar(
            [e * a[0], a[1] - 0.03, w],
            [e * b[0], b[1] - 0.03, w],
            0.24,
            WHITE,
            r,
            0.06,
          ),
        );
    }
  }
  // Loft floor and its white beam.
  wood(
    box(half * 2 - 0.1, 0.16, deep - 0.05, 0xbfae95, r).translate(
      0,
      loft - 0.1,
      -deep / 2,
    ),
  );
  for (const w of [0.05, -deep - 0.05])
    wood(
      box(half * 2 + 0.2, 0.34, 0.12, WHITE, r).translate(0, loft - 0.27, w),
    );
  for (let v = -5; v <= 5; v += 2)
    wood(
      box(0.14, 0.2, deep - 0.2, OLD, r).translate(v, loft - 0.28, -deep / 2),
    );
  // Hatches: dark inside, white frames, doors folded back.
  wood(
    box(half * 2 - 0.2, 2.1, 0.05, 0x17120d, r).translate(
      0,
      loft + 1.05,
      -deep + 0.35,
    ),
  );
  for (const [a, b, lo, hi] of hatches) {
    for (const v of [a, b])
      wood(
        box(0.13, hi - lo + 0.16, 0.1, WHITE, r).translate(
          v,
          (hi + lo) / 2,
          0.05,
        ),
      );
    wood(
      box(b - a + 0.13, 0.14, 0.1, WHITE, r).translate(
        (a + b) / 2,
        hi + 0.02,
        0.05,
      ),
    );
    for (const v of [-1, 1])
      wood(
        box(0.05, 1.8, 0.75, RED, r).translate(
          (v < 0 ? a : b) + v * 0.05,
          (hi + lo) / 2,
          0.4,
        ),
      );
  }
  put(
    "farmsign",
    plate("farm", 6, 1.17).translate(x, y + loft + 2.85, z + 0.12),
  );
  wood(box(6.16, 1.32, 0.07, OLD, r).translate(0, loft + 2.85, 0.07));
  // A weathercock's perch: ball, rod and arrow.
  put(
    "iron",
    tint(
      rod(
        [x, y + ridge, z - deep / 2],
        [x, y + ridge + 1.3, z - deep / 2],
        0.03,
      ),
      0x2f3438,
    ),
  );
  put(
    "iron",
    tint(new THREE.SphereGeometry(0.11, 12, 8), 0xe0a81c).translate(
      x,
      y + ridge + 0.5,
      z - deep / 2,
    ),
  );
  put(
    "iron",
    tint(
      rod(
        [x - 0.5, y + ridge + 1, z - deep / 2],
        [x + 0.5, y + ridge + 1, z - deep / 2],
        0.025,
      ),
      0x2f3438,
    ),
  );
  put(
    "iron",
    tint(new THREE.ConeGeometry(0.1, 0.28, 8), 0x2f3438)
      .rotateZ(-Math.PI / 2)
      .translate(x + 0.6, y + ridge + 1, z - deep / 2),
  );
}
const litterCard = (d, r) =>
  tint(new THREE.PlaneGeometry(d, d), 0xf2ede4, (r() - 0.5) * 0.4)
    .rotateX(-Math.PI / 2)
    .rotateY(r() * 6.28);
// Loose straw over the boards, thickest at the nests.
export function strew(course, { put, matrixOf, r }) {
  for (const p of course.parts) {
    if (!["deck", "mud", "field", "bales"].includes(p.mat)) continue;
    const m = matrixOf(p.p, p.rot),
      [w, h, d] = p.s,
      R = Math.min(1.5, w * 0.7, d * 0.7);
    if (R < 0.7) continue;
    // Wisps of all sizes that run into each other, more of them at the nests.
    const thick = p.mat === "deck" && w > 4 && w < 5 ? 1.5 : w > 6 ? 0.4 : 0.75,
      n = Math.round((w * d * 4 * thick) / 3.4);
    for (let i = 0; i < n; i++) {
      const D = R * (0.55 + r() ** 2 * 1.15),
        long = 1 + r() * 0.8,
        a = Math.max(0, w - D * long * 0.52),
        b = Math.max(0, d - D * long * 0.52);
      put(
        "litter",
        litterCard(D, r)
          .scale(long, 1, 1)
          .rotateY(r() * 3.14)
          .translate(
            (r() * 2 - 1) * a,
            h + 0.012 + i * 0.0004,
            (r() * 2 - 1) * b,
          ),
        m,
      );
    }
  }
}
