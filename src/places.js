// What the fair, the snow, the desert and the newer games are built from. The
// shapes go through coursemesh.js, so rain, night and shadows work as everywhere.
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { texture } from "./assets.js";
import { LONG, WIDE } from "../shared/kabaddi.js";
import { flat, planar, planks, rod, tint, truss } from "./coursemesh.js";
export const PLACE_MATS = new Set(
  "ice pine paved matting cup stamper floe pillar fort cart".split(" "),
);
// Extra materials, loaded with the first course that wants them.
export async function placeMaterials(tier, scene) {
  const o = { max: tier.tex, anisotropy: tier.shadow ? 8 : 2 },
    made = (p) =>
      tier.pbr
        ? new THREE.MeshStandardMaterial({ vertexColors: true, ...p })
        : new THREE.MeshLambertMaterial({ vertexColors: true, map: p.map });
  if (scene === "snow") {
    const nor = tier.normals
      ? await texture("tex/rocky_terrain_02_nor.webp", { ...o, srgb: false })
      : null;
    const snowy = made({ roughness: 0.82 });
    if (tier.pbr && nor) {
      snowy.normalMap = nor;
      snowy.normalScale.set(0.9, 0.9);
    }
    const ice = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.12,
      metalness: 0.05,
      envMapIntensity: 1.3,
    });
    return { snowy, ice };
  }
  const map = await texture("tex/concrete_floor_worn_001_diff.webp", o),
    nor = tier.pbr
      ? await texture("tex/concrete_floor_worn_001_nor.webp", {
          ...o,
          srgb: false,
        })
      : null;
  const sandy = made({ map, roughness: 0.92 });
  // The slabs in the picture are darker than sandstone.
  sandy.color.setScalar(1.75);
  if (nor) sandy.normalMap = nor;
  return { sandy };
}
export const extra = { snow: "snowy", desert: "sandy" };

const lump = (r, detail, seed = 1, flatten = 1) => {
  const raw = new THREE.IcosahedronGeometry(r, detail);
  raw.deleteAttribute("uv");
  raw.deleteAttribute("normal");
  const g = mergeVertices(raw, 1e-4),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k =
        1 +
        0.035 * Math.sin((x * 3.1 + y * 2.3) / r + seed) +
        0.03 * Math.sin((z * 3.7 - y * 1.9) / r + seed * 2);
    p.setXYZ(i, x * k, y * k * flatten, z * k);
  }
  g.computeVertexNormals();
  return g;
};
const pile = (put, x, y, z, hex = 0x8c6f52) =>
  put(
    "bark",
    planar(
      tint(new THREE.CylinderGeometry(0.17, 0.2, y + 4, 9), hex),
      0.7,
    ).translate(x, (y - 4) / 2, z),
  );
// The same obstacles in other places wear other clothes. -> true when drawn.
export function dress(p, s, m, scene, { put, r }) {
  if (scene === "snow") {
    if (p.mat === "dirt") {
      const g = new THREE.BoxGeometry(s[0], s[1], s[2], 14, 1, 24),
        q = g.attributes.position;
      for (let i = 0; i < q.count; i++)
        if (q.getY(i) > 0)
          q.setY(
            i,
            q.getY(i) +
              0.035 * Math.sin(q.getX(i) * 1.9) * Math.sin(q.getZ(i) * 1.3),
          );
      g.computeVertexNormals();
      put("snowy", planar(tint(g, 0x93a9be), 0.2), m);
      put(
        "rock",
        planar(
          tint(new THREE.BoxGeometry(s[0] + 1.4, 9, s[2]), 0xb7c3cc),
          0.14,
        ).translate(0, -4.75, 0),
        m,
      );
      return true;
    }
    if (p.mat === "deck") {
      // Trodden boards, and the snow that was swept aside.
      for (const g of planks(s[0], s[1], s[2], r, 0xcfd0cc)) put("wood", g, m);
      for (const x of [-1, 1])
        for (let z = -s[2] / 2 + 0.6; z < s[2] / 2; z += 0.95)
          put(
            "snowy",
            planar(
              tint(lump(0.34 + r() * 0.3, 2, r() * 9, 0.42), 0x9bb0c4),
              0.2,
            ).translate(x * (s[0] / 2 - 0.12), s[1] / 2, z),
            m,
          );
      for (let z = -s[2] / 2 + 0.6; z <= s[2] / 2; z += 4.2)
        for (const x of [-1, 1])
          pile(put, p.p[0] + x * (s[0] / 2 - 0.3), p.p[1], p.p[2] + z);
      return true;
    }
    if (p.mat === "bank") {
      const n = Math.round(s[2] / 1.7);
      for (let i = 0; i < n; i++)
        put(
          "snowy",
          planar(
            tint(lump(1.15 + r() * 0.5, 2, r() * 9, 0.85), 0x9bb0c4),
            0.2,
          ).translate(
            Math.sign(p.p[0]) * (0.3 + r() * 0.3),
            0,
            -s[2] / 2 + (i + 0.5) * (s[2] / n),
          ),
          m,
        );
      return true;
    }
    if (p.mat === "rock")
      // A cap of snow on top of the stone itself.
      put(
        "snowy",
        planar(
          tint(
            lump(p.r * 1.02, 2, r() * 9, 0.42).translate(0, p.h * 0.46, 0),
            0x9bb0c4,
          ),
          0.2,
        ),
        m,
      );
  }
  if (scene === "desert" && p.mat === "deck") {
    paved(p, s, m, put, r);
    return true;
  }
  return false;
}
// Slabs of sandstone on a bed of the same.
function paved(p, s, m, put, r) {
  const n = Math.max(1, Math.round(s[2] / 1.5)),
    k = Math.max(1, Math.round(s[0] / 1.8)),
    d = s[2] / n,
    w = s[0] / k;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < k; j++)
      put(
        "sandy",
        planar(
          tint(
            new RoundedBoxGeometry(w - 0.03, 0.16, d - 0.03, 1, 0.03),
            0xf0bd84,
            (r() - 0.5) * 0.26,
          ),
          0.4,
          r() * 5,
          r() * 5,
        ).translate(
          -s[0] / 2 + (j + 0.5) * w,
          s[1] / 2 - 0.08 + (r() - 0.5) * 0.008,
          -s[2] / 2 + (i + 0.5) * d,
        ),
        m,
      );
  put(
    "sandy",
    planar(
      tint(new THREE.BoxGeometry(s[0] - 0.1, s[1] - 0.12, s[2]), 0xb9804f),
      0.4,
    ).translate(0, -0.08, 0),
    m,
  );
  // Piers with a pointed look instead of wooden piles.
  const count = Math.max(1, Math.round(s[2] / 6));
  for (let i = 0; i < count; i++)
    for (const x of [-1, 1]) {
      const y = p.p[1];
      put(
        "sandy",
        planar(
          tint(new THREE.CylinderGeometry(0.42, 0.55, y + 4, 8), 0xd59a62),
          0.4,
        ).translate(
          p.p[0] + x * (s[0] / 2 - 0.5),
          (y - 4) / 2 - 0.2,
          p.p[2] - s[2] / 2 + ((i + 0.5) / count) * s[2],
        ),
      );
    }
}
export function placePart(p, s, m, { put, r }) {
  switch (p.mat) {
    case "ice": {
      put(
        "ice",
        planar(tint(new RoundedBoxGeometry(...s, 1, 0.04), 0xb9e2f2), 0.3),
        m,
      );
      // Tracks of those who went before.
      for (let i = 0; i < 14; i++)
        put(
          "snowy",
          tint(
            new THREE.BoxGeometry(0.05 + r() * 0.05, 0.012, 2 + r() * 5),
            0xffffff,
          )
            .rotateY((r() - 0.5) * 0.3)
            .translate(
              (r() - 0.5) * (s[0] - 1),
              s[1] / 2 + 0.003,
              (r() - 0.5) * (s[2] - 7),
            ),
          m,
        );
      put(
        "rock",
        planar(
          tint(new THREE.BoxGeometry(s[0] + 1, 9, s[2]), 0xb7c3cc),
          0.14,
        ).translate(0, -4.85, 0),
        m,
      );
      break;
    }
    case "pine": {
      const [x, y, z] = p.p,
        foot = y - p.h / 2;
      put(
        "bark",
        planar(
          tint(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 9), 0x8a6a50),
          0.7,
        ).translate(x, foot + 0.7, z),
      );
      const turn = r() * 6;
      for (let i = 0; i < 4; i++) {
        const w = 1.15 - i * 0.24,
          h = 1.05 - i * 0.08,
          at = foot + 1.35 + i * 0.62;
        put(
          "pad",
          tint(
            new THREE.ConeGeometry(w, h, 9, 1).rotateY(turn + i),
            i % 2 ? 0x2f5a45 : 0x28503d,
          ).translate(x, at, z),
        );
        put(
          "snowy",
          tint(
            new THREE.ConeGeometry(w * 0.72, h * 0.62, 9, 1).rotateY(turn + i),
            0xa9bccd,
          ).translate(x, at + h * 0.23, z),
        );
      }
      break;
    }
    case "paved":
      paved(p, s, m, put, r);
      break;
    case "matting": {
      // One mat of rubber tiles, the halves in the colours of the teams.
      const top = s[1] / 2,
        half = (x0, x1, z, hex) =>
          put(
            "pad",
            planar(
              tint(new THREE.BoxGeometry(x1 - x0, 0.05, 2 * z), hex),
              0.55,
            ).translate((x0 + x1) / 2, top - 0.025, 0),
            m,
          );
      half(-LONG, 0, WIDE, 0xd9703a);
      half(0, LONG, WIDE, 0x2f8f8d);
      put(
        "pad",
        planar(
          tint(new THREE.BoxGeometry(s[0], 0.44, s[2]), 0x3d4a55),
          0.55,
        ).translate(0, -0.055, 0),
        m,
      );
      const line = (x, z, w, d) =>
        put(
          "pad",
          tint(new THREE.BoxGeometry(w, 0.02, d), 0xfaf6ec).translate(
            x,
            top + 0.004,
            z,
          ),
          m,
        );
      for (const q of [-1, 1]) {
        line(0, q * WIDE, 2 * LONG + 0.1, 0.1);
        line(q * LONG, 0, 0.1, 2 * WIDE);
        line(q * 4.6, 0, 0.06, 2 * WIDE);
        // A bench and a low wall of cushions behind it.
        put(
          "wood",
          planar(
            tint(new RoundedBoxGeometry(0.5, 0.1, 8.6, 2, 0.04), 0xe6d3b4),
            0.5,
          ).translate(q * (LONG + 2.35), top + 0.45, 0),
          m,
        );
        for (const z of [-3.6, 0, 3.6])
          put(
            "paint",
            tint(new THREE.BoxGeometry(0.4, 0.42, 0.1), 0x59636b).translate(
              q * (LONG + 2.35),
              top + 0.21,
              z,
            ),
            m,
          );
        for (let i = 0; i < 9; i++)
          put(
            "pad",
            tint(
              new RoundedBoxGeometry(2 * LONG * 0.108, 0.7, 0.34, 3, 0.1),
              i % 2 ? 0xf4efe4 : q > 0 ? 0xe0a81c : 0xd8342b,
            ).translate((i - 4) * LONG * 0.222, top + 0.35, q * (WIDE + 1.35)),
            m,
          );
      }
      line(0, 0, 0.16, 2 * WIDE);
      for (let x = -s[0] / 2 + 0.6; x <= s[0] / 2; x += 3.6)
        for (const z of [-1, 1]) pile(put, x, p.p[1], z * (s[2] / 2 - 0.5));
      break;
    }
  }
}
export function placeMover(p, s, r, scene) {
  const one = (mat, gs) => [{ mat, g: flat(gs) }];
  if (p.mat === "boulder" && scene === "snow")
    return one("snowy", [
      planar(tint(lump(p.r, 3, p.id), 0x86a0ba, (r() - 0.5) * 0.04), 0.35),
    ]);
  switch (p.mat) {
    case "cup": {
      const w = 0xf7f1e4,
        R = p.r,
        h = p.h,
        profile = [
          [0.02, -h / 2],
          [R * 0.62, -h / 2],
          [R * 0.88, -h * 0.2],
          [R, h / 2],
          [R * 0.9, h / 2],
          [R * 0.78, -h * 0.1],
          [0.02, -h * 0.28],
        ].map((v) => new THREE.Vector2(...v));
      const dots = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        dots.push(
          tint(new THREE.SphereGeometry(0.1, 10, 8), w)
            .scale(1, 1, 0.4)
            .translate(0, h * 0.16, R * 0.95)
            .rotateY(a),
        );
      }
      return one("pad", [
        tint(new THREE.LatheGeometry(profile, 26), p.tint),
        tint(
          new THREE.TorusGeometry(R * 0.955, 0.05, 8, 30).rotateX(Math.PI / 2),
          w,
        ).translate(0, h / 2, 0),
        tint(new THREE.TorusGeometry(0.24, 0.07, 8, 18), p.tint).translate(
          R * 1.05,
          0.05,
          0,
        ),
        ...dots,
      ]);
    }
    case "stamper": {
      const g = [
        tint(
          new RoundedBoxGeometry(s[0], s[1] * 0.72, s[2], 3, 0.16),
          p.tint,
        ).translate(0, s[1] * 0.14, 0),
        tint(
          new RoundedBoxGeometry(s[0] + 0.1, s[1] * 0.3, s[2] + 0.1, 3, 0.12),
          0x22282c,
        ).translate(0, -s[1] * 0.36, 0),
      ];
      const stars = [-1.2, 0, 1.2].flatMap((x) =>
        [-1, 1].map((z) =>
          tint(new THREE.CircleGeometry(0.27, 5), 0xffd766)
            .rotateY(z < 0 ? Math.PI : 0)
            .translate(x, s[1] * 0.14, z * (s[2] / 2 + 0.01)),
        ),
      );
      return [
        { mat: "pad", g: flat([...g, ...stars]) },
        {
          mat: "iron",
          g: flat([
            tint(
              new THREE.CylinderGeometry(0.16, 0.16, 5, 14),
              0xb9c0c5,
            ).translate(0, s[1] / 2 + 2.4, 0),
          ]),
        },
      ];
    }
    case "floe":
      return [
        {
          mat: "ice",
          g: flat([
            tint(
              new THREE.CylinderGeometry(p.r, p.r * 0.84, p.h * 0.7, 11),
              0x9fd3e8,
            ).translate(0, -p.h * 0.15, 0),
            tint(
              new THREE.CylinderGeometry(p.r * 0.8, p.r * 0.3, 2, 9),
              0x6fb4cf,
            ).translate(0, -p.h / 2 - 0.9, 0),
          ]),
        },
        {
          mat: "snowy",
          g: flat([
            tint(
              new THREE.CylinderGeometry(p.r * 0.95, p.r, p.h * 0.3, 11),
              0xa3b7ca,
            ).translate(0, p.h * 0.35, 0),
          ]),
        },
      ];
    case "pillar": {
      const g = [
        tint(
          new THREE.CylinderGeometry(p.r, p.r, 0.34, 10),
          0xf4c791,
        ).translate(0, p.h / 2 - 0.17, 0),
        tint(
          new THREE.CylinderGeometry(p.r * 0.95, p.r * 0.74, 0.4, 10),
          0xd59a62,
        ).translate(0, p.h / 2 - 0.54, 0),
        tint(
          new THREE.CylinderGeometry(p.r * 0.7, p.r * 0.8, p.h - 0.7, 10),
          0xe2a86d,
        ).translate(0, -0.36, 0),
      ];
      for (let i = 0; i < 10; i++)
        g.push(
          tint(
            new THREE.BoxGeometry(0.22, 0.2, 0.08)
              .translate(0, p.h / 2 - 0.42, p.r * 0.93)
              .rotateY(((i + 0.5) / 10) * Math.PI * 2),
            0x9c5f36,
          ),
        );
      return one(
        "sandy",
        g.map((q) => planar(q, 0.45, r(), r())),
      );
    }
    case "fort": {
      const g = [
          planar(tint(new THREE.BoxGeometry(...s), 0xe0a368), 0.32, r(), r()),
        ],
        n = Math.round(s[0] / 1.05);
      for (let i = 0; i < n; i++)
        g.push(
          planar(
            tint(
              new THREE.CylinderGeometry(0.34, 0.34, s[2] * 0.8, 14, 1, false)
                .rotateX(Math.PI / 2)
                .scale(1, 1.25, 1),
              0xeab57e,
            ),
            0.4,
          ).translate(-s[0] / 2 + (i + 0.5) * (s[0] / n), s[1] / 2 + 0.12, 0),
        );
      for (const z of [-1, 1]) {
        for (const y of [-0.36, 0.3])
          g.push(
            tint(new THREE.BoxGeometry(s[0], 0.12, 0.1), 0xf6cf9e).translate(
              0,
              s[1] * y,
              z * (s[2] / 2 + 0.03),
            ),
          );
        // Blind arches.
        for (let i = 0; i < 4; i++) {
          const x = -s[0] / 2 + ((i + 0.5) / 4) * s[0];
          g.push(
            tint(new THREE.BoxGeometry(0.8, 1.2, 0.04), 0x9c5f36).translate(
              x,
              -0.35,
              z * (s[2] / 2 + 0.01),
            ),
            tint(
              new THREE.CylinderGeometry(0.4, 0.4, 0.04, 16)
                .rotateX(Math.PI / 2)
                .scale(1, 1.3, 1),
              0x9c5f36,
            ).translate(x, 0.25, z * (s[2] / 2 + 0.01)),
          );
        }
      }
      return one("sandy", g);
    }
    case "cart": {
      const wood = [
          planar(
            tint(new RoundedBoxGeometry(s[0], 0.5, s[2], 2, 0.05), 0xb5703c),
            0.6,
          ).translate(0, 0.02, 0),
        ],
        bags = [],
        iron = [];
      for (const [x, y, z, c] of [
        [-0.5, 0.42, -0.25, 0xd8342b],
        [0.5, 0.42, 0.2, 0xe0a81c],
        [0, 0.5, 0.05, 0x1f8a8c],
      ])
        bags.push(
          tint(
            new THREE.SphereGeometry(0.42, 14, 10).scale(1.1, 0.7, 0.95),
            c,
          ).translate(x, y - 0.02, z),
        );
      for (const x of [-0.6, 0.6])
        for (const z of [-1, 1])
          iron.push(
            tint(
              new THREE.CylinderGeometry(0.34, 0.34, 0.12, 18).rotateX(
                Math.PI / 2,
              ),
              0x5b4636,
            ).translate(x, -s[1] / 2 + 0.34, z * (s[2] / 2 + 0.02)),
          );
      return [
        { mat: "board", g: flat(wood) },
        { mat: "pad", g: flat(bags) },
        { mat: "paint", g: flat(iron) },
      ];
    }
  }
}
export function placeProp(q, { put }) {
  const [x, y, z] = q.p;
  if (q.model === "frame") {
    const w = q.s / 2 + 0.35,
      h = y + 6.4;
    for (const s of [-1, 1])
      for (const g of truss(
        [x + s * w, y - 0.4, z],
        [x + s * w, h, z],
        0.36,
        0.035,
      ))
        put("paint", tint(g, 0xe7c14a));
    for (const g of truss([x - w, h, z], [x + w, h, z], 0.36, 0.035))
      put("paint", tint(g, 0xe7c14a));
  } else if (q.model === "rails")
    for (const e of [-0.45, 0.45])
      put(
        "iron",
        tint(rod([-8, y + 0.03, z + e], [8, y + 0.03, z + e], 0.045), 0x8d7f74),
      );
}
