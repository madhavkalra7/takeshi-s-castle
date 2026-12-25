// The winners' podium: a stage that comes with its own steps, truss and lamps.
// Races get it on the finish deck, arenas on legs in the lake by a grandstand.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { texture } from "./assets.js";

const W = 9,
  D = 5.4,
  H = 0.36, // the platform
  WIDE = 1.5,
  DEEP = 1.4,
  BACK = -0.5, // the steps stand a little behind the middle
  STEPS = [
    { x: 0, h: 1.05, paint: ["#f4c33c", "#c98a10"] },
    { x: -1.62, h: 0.78, paint: ["#d3d9de", "#8f9aa3"] },
    { x: 1.62, h: 0.55, paint: ["#d9955a", "#96552a"] },
  ],
  TOP = 4.65, // of the arch
  ARENA = 19.3;
// Where the sun stands in each sky, to turn an arena's stage towards it.
const SUN = {
  lakeside: 0.75,
  lakeside_sunrise: 2.5,
  shudu_lake: 0.9,
  montorfano: 0.6,
};
const PAPER = [0xff5a3c, 0xffc93a, 0x2cc4b8, 0xfff6e4, 0x4a90f0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// A free place for the stage. `water` lifts it when the tide has come in.
export function podiumSpot(course, water = 0) {
  const up = (y) => Math.max(y, water + 0.45);
  if (!course.arena)
    return { p: [0, up(course.topY), course.endZ + 3.4], yaw: 0 };
  // In the middle of the pitch, in front of the long stand.
  if (course.type === "football")
    return { p: [0, up(course.topY), -5], yaw: 0 };
  const az = course.az ?? SUN[course.sky] ?? 0.8,
    stands =
      course.id === "crossfire"
        ? [0.785, 2.356, 3.927, 5.498]
        : course.type === "tug" || course.bomb || course.crown || course.catch
          ? [3.14]
          : [0.4, 1.25, 2.1, 3.14, 4.18, 5.03, 5.88];
  const a = stands.reduce((x, y) =>
    Math.cos(y + Math.PI - az) > Math.cos(x + Math.PI - az) ? y : x,
  );
  return {
    p: [
      Math.sin(a) * ARENA,
      up(course.id === "fallthrough" ? 9.8 : 2.4),
      Math.cos(a) * ARENA,
    ],
    yaw: a - Math.PI,
  };
}

const col = new THREE.Color();
function tint(g, color) {
  if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes))
    if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
  col.set(color);
  const a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) col.toArray(a, i);
  return g.setAttribute("color", new THREE.BufferAttribute(a, 3));
}
// Texture coordinates in metres, looking along the main axis of each face.
function planar(g, k = 1, shift = 0) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(n.getX(i)),
      y = Math.abs(n.getY(i)),
      z = Math.abs(n.getZ(i));
    uv.setXY(
      i,
      (x > y && x > z ? p.getZ(i) : p.getX(i)) * k + shift,
      (y >= x && y >= z ? p.getZ(i) : p.getY(i)) * k + shift,
    );
  }
  return g;
}
const block = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 1, r);
const UP = new THREE.Vector3(0, 1, 0);
function rod(a, b, r, seg = 6) {
  const d = b.clone().sub(a),
    l = d.length();
  return new THREE.CylinderGeometry(r, r, l, seg, 1, true)
    .applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()),
    )
    .translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
// Square lattice truss from a to b, along x or y.
function truss(from, to, s = 0.3, r = 0.026, bay = 0.5) {
  const a = new THREE.Vector3(...from),
    d = new THREE.Vector3(...to).sub(a),
    l = d.length(),
    n = Math.max(1, Math.round(l / bay)),
    out = [],
    e1 = new THREE.Vector3(0, 0, 1),
    e2 = d.normalize().clone().cross(e1),
    at = (k, t) =>
      a
        .clone()
        .addScaledVector(d, t)
        .addScaledVector(e1, k % 3 ? s / 2 : -s / 2)
        .addScaledVector(e2, k < 2 ? s / 2 : -s / 2);
  for (let k = 0; k < 4; k++) {
    out.push(rod(at(k, 0), at(k, l), r, 7));
    for (let i = 0; i < n; i++)
      out.push(
        rod(
          at(k + (i % 2 ? 0 : 1) - (k === 3 && !(i % 2) ? 4 : 0), (i / n) * l),
          at(
            k + (i % 2 ? 1 : 0) - (k === 3 && i % 2 ? 4 : 0),
            ((i + 1) / n) * l,
          ),
          r * 0.55,
          4,
        ),
      );
  }
  return out;
}

// One picture holds everything printed: the carpet, the banner, the fronts.
const PAGE = 1536,
  FLOOR = 922,
  BAND = 240,
  FRONT = 512;
const HEAD = (px, weight = 900) =>
  `italic ${weight} ${px}px "Barlow Condensed", Impact, sans-serif`;
function fit(x, text, px, width, weight) {
  do x.font = HEAD(px, weight);
  while (x.measureText(text).width > width && (px *= 0.92) > 12);
}
function carpet(x) {
  const k = PAGE / W,
    X = (m) => (m + W / 2) * k,
    Z = (m) => (m + D / 2) * k;
  x.fillStyle = "#15565a";
  x.fillRect(0, 0, PAGE, FLOOR);
  x.strokeStyle = "#e8dfca";
  x.lineWidth = 7;
  x.strokeRect(26, 26, PAGE - 52, FLOOR - 52);
  // The red runner leads up to the winner.
  x.fillStyle = "#a82a22";
  x.fillRect(X(-0.85), Z(BACK), 1.7 * k, FLOOR);
  x.fillStyle = "#e8dfca";
  for (const s of [-0.79, 0.75]) x.fillRect(X(s), Z(BACK), 0.04 * k, FLOOR);
  // Pile, wear, and the dark the steps leave around their feet.
  for (let i = 0; i < 26000; i++) {
    x.fillStyle = i % 2 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.08)";
    x.fillRect(Math.random() * PAGE, Math.random() * FLOOR, 2, 5);
  }
  for (const s of STEPS)
    for (let i = 0; i < 9; i++) {
      const g = 0.03 + i * 0.045;
      x.fillStyle = "rgba(0,8,10,.09)";
      x.beginPath();
      x.roundRect(
        X(s.x - WIDE / 2 - g),
        Z(BACK - DEEP / 2 - g),
        (WIDE + 2 * g) * k,
        (DEEP + 2 * g) * k,
        g * k,
      );
      x.fill();
    }
}
function banner(x) {
  x.save();
  x.translate(0, FLOOR);
  x.beginPath();
  x.rect(0, 0, PAGE, BAND);
  x.clip();
  x.fillStyle = "#c8352a";
  x.fillRect(0, 0, PAGE, BAND);
  for (const [at, c, w] of [
    [-60, "#e8902f", 190],
    [150, "#f2c14a", 60],
    [PAGE - 130, "#e8902f", 190],
    [PAGE - 210, "#f2c14a", 60],
  ]) {
    x.fillStyle = c;
    x.beginPath();
    x.moveTo(at + 60, 0);
    x.lineTo(at + 60 + w, 0);
    x.lineTo(at + w, BAND);
    x.lineTo(at, BAND);
    x.fill();
  }
  x.fillStyle = "#fff";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.font = HEAD(214);
  x.fillText("HEADLONG", PAGE / 2, BAND * 0.545);
  x.restore();
}
function front(x, i, name) {
  const { paint, h } = STEPS[i],
    tall = (h / WIDE) * FRONT,
    size = Math.min(tall * 0.92, 300);
  x.save();
  x.translate(i * FRONT, FLOOR + BAND);
  const g = x.createLinearGradient(0, 0, FRONT * 0.5, tall);
  g.addColorStop(0, paint[0]);
  g.addColorStop(1, paint[1]);
  x.fillStyle = g;
  x.fillRect(0, 0, FRONT, PAGE - FLOOR - BAND);
  x.strokeStyle = "rgba(255,255,255,.75)";
  x.lineWidth = 6;
  x.strokeRect(13, 13, FRONT - 26, tall - 26);
  x.fillStyle = "#1a1512";
  x.textAlign = "center";
  x.textBaseline = "middle";
  // The number on top and the name below it; low steps put them side by side.
  if (i === 0) {
    x.font = HEAD(size * 0.74);
    x.fillText("1", FRONT / 2 - 8, tall * 0.39);
    fit(x, name, 76, FRONT - 70, 800);
    x.fillText(name, FRONT / 2, tall * 0.8);
  } else {
    x.font = HEAD(size * 0.9);
    x.fillText(String(i + 1), 86, tall * 0.55);
    fit(x, name, 76, FRONT - 190, 800);
    x.textAlign = "left";
    x.fillText(name, 158, tall * 0.55);
  }
  x.restore();
}
// Cuts a flat piece out of the page: x, y, w, h in page pixels.
function print(w, h, px, py, pw, ph) {
  const g = new THREE.PlaneGeometry(w, h),
    uv = g.attributes.uv;
  for (let i = 0; i < 4; i++)
    uv.setXY(
      i,
      (px + 2 + uv.getX(i) * (pw - 4)) / PAGE,
      1 - (py + 2 + (1 - uv.getY(i)) * (ph - 4)) / PAGE,
    );
  return tint(g, 0xffffff);
}
const CUP = [
  [0, 0],
  [0.17, 0],
  [0.17, 0.05],
  [0.07, 0.09],
  [0.035, 0.15],
  [0.045, 0.21],
  [0.12, 0.27],
  [0.19, 0.38],
  [0.215, 0.56],
  [0.23, 0.6],
  [0.2, 0.6],
  [0.17, 0.4],
  [0, 0.33],
];

export class Podium {
  constructor(scene) {
    this.scene = scene;
    this.group = null;
    this.rows = [];
    this.swapped = [];
    this.warm = new Map();
    this.made = 0;
    this.v = new THREE.Vector3();
  }
  // Builds the stage out of sight; show() reveals it. With renderer, camera and
  // people its shaders are ready by then as well.
  async build(course, tier, { water = 0, renderer, camera, people } = {}) {
    this.dispose();
    const turn = this.made;
    const o = { max: tier.tex, anisotropy: tier.shadow ? 8 : 2 },
      tex = (n, srgb) => texture(`tex/${n}.webp`, { ...o, srgb }),
      [ply, plyN, plyA] = await Promise.all([
        tex("plywood_diff", true),
        tier.normals && tier.pbr ? tex("plywood_nor", false) : null,
        tier.normals && tier.pbr ? tex("plywood_arm", false) : null,
        document.fonts?.load(HEAD(100)).catch(() => null),
      ]);
    if (turn !== this.made) return; // the next round has begun
    const spot = podiumSpot(course, water),
      pitch = course.type === "football",
      floating = (course.arena && !pitch) || spot.p[1] > course.topY + 0.1,
      night = !!course.night,
      owned = (this.owned = []),
      bins = { wood: [], paint: [], page: [], glow: [], beam: [] },
      put = (bin, g, x = 0, y = 0, z = 0) =>
        bins[bin].push(g.translate(x, y, z));
    // Platform and steps
    put("wood", planar(tint(block(W, H, D), 0x3b3f42), 0.4), 0, H / 2, 0);
    put(
      "paint",
      tint(new THREE.BoxGeometry(W + 0.05, 0.05, D + 0.05), 0xe0862c),
      0,
      H - 0.05,
      0,
    );
    put(
      "page",
      print(W - 0.06, D - 0.06, 0, 0, PAGE, FLOOR).rotateX(-Math.PI / 2),
      0,
      H + 0.006,
      0,
    );
    STEPS.forEach(({ x, h }, i) => {
      put(
        "wood",
        planar(tint(block(WIDE, h - 0.06, DEEP, 0.015), 0xf3ede0), 0.5, i),
        x,
        H + (h - 0.06) / 2,
        BACK,
      );
      put(
        "wood",
        planar(tint(block(WIDE + 0.07, 0.06, DEEP + 0.07), 0x9c2a22), 0.8, i),
        x,
        H + h - 0.03,
        BACK,
      );
      const tall = h - 0.1;
      put(
        "page",
        print(
          WIDE - 0.05,
          tall,
          i * FRONT,
          FLOOR + BAND,
          FRONT,
          (h / WIDE) * FRONT,
        ),
        x,
        H + tall / 2 + 0.01,
        BACK + DEEP / 2 + 0.008,
      );
    });
    // Arch with banner and lamps
    const ax = W / 2 - 0.45,
      az = -D / 2 + 0.45,
      alu = 0xc9cfd3;
    for (const s of [-1, 1]) {
      for (const g of truss([s * ax, H, az], [s * ax, TOP, az]))
        put("paint", tint(g, alu));
      put(
        "paint",
        tint(block(0.62, 0.05, 0.62), 0x2a2d30),
        s * ax,
        H + 0.03,
        az,
      );
      // Confetti cannons at the front corners
      put(
        "paint",
        tint(
          new THREE.CylinderGeometry(0.1, 0.085, 0.62, 12, 1, true),
          0x1c1e20,
        )
          .rotateZ(-s * 0.3)
          .rotateX(0.2),
        s * (W / 2 - 0.4),
        H + 0.36,
        D / 2 - 0.4,
      );
      put(
        "paint",
        tint(block(0.42, 0.12, 0.34), 0xc8352a),
        s * (W / 2 - 0.4),
        H + 0.06,
        D / 2 - 0.4,
      );
    }
    for (const g of truss(
      [-ax - 0.15, TOP + 0.15, az],
      [ax + 0.15, TOP + 0.15, az],
    ))
      put("paint", tint(g, alu));
    const bw = 5.5,
      bh = (bw * BAND) / PAGE;
    for (const back of [0, 1])
      put(
        "page",
        print(bw, bh, 0, FLOOR, PAGE, BAND).rotateY(back * Math.PI),
        0,
        TOP - 0.12 - bh / 2,
        az + 0.2 - back * 0.01,
      );
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 1.42,
        lean = -x * 0.12;
      const lamp = (g) =>
        g
          .rotateX(0.75)
          .rotateZ(lean)
          .translate(x, TOP + 0.05, az + 0.42);
      put(
        "paint",
        lamp(tint(new THREE.CylinderGeometry(0.13, 0.1, 0.34, 12), 0x17191b)),
      );
      put(
        "glow",
        lamp(
          tint(
            new THREE.CircleGeometry(0.115, 14)
              .rotateX(Math.PI / 2)
              .translate(0, -0.175, 0),
            0xffd9a0,
          ),
        ),
      );
      if (night)
        put(
          "beam",
          lamp(
            tint(
              new THREE.CylinderGeometry(
                0.12,
                0.75,
                4.6,
                14,
                1,
                true,
              ).translate(0, -2.48, 0),
              0xffd9a0,
            ),
          ),
        );
    }
    // A curtain in front of the finish deck's end wall
    if (!course.arena) {
      const wide = 13.7,
        g = tint(new THREE.PlaneGeometry(wide, 1.62, 150, 1), 0xb4c0c2),
        q = g.attributes.position,
        c = g.attributes.color,
        uv = g.attributes.uv;
      for (let i = 0; i < q.count; i++) {
        const fold = Math.sin(q.getX(i) * 11 + Math.sin(q.getX(i) * 2.3));
        q.setZ(i, fold * 0.05);
        for (let k = 0; k < 3; k++)
          c.setComponent(i, k, c.getComponent(i, k) * (0.68 + fold * 0.32));
        uv.setXY(i, 0.05 + uv.getX(i) * 0.25, 0.75 + uv.getY(i) * 0.15);
      }
      g.computeVertexNormals();
      put("page", g, 0, 0.81, -2.92);
    }
    // A string of bulbs along the front edge
    for (let i = 0; i < 24; i++)
      put(
        "glow",
        tint(new THREE.SphereGeometry(0.035, 6, 5), 0xffc46e),
        -W / 2 + 0.2 + (i / 23) * (W - 0.4),
        H - 0.13,
        D / 2 + 0.03,
      );
    // The cup on its plinth
    put(
      "wood",
      planar(tint(block(0.56, 0.8, 0.56), 0x24474a), 0.6),
      -2.85,
      H + 0.4,
      0.75,
    );
    put(
      "paint",
      tint(block(0.64, 0.05, 0.64), 0xe8dfca),
      -2.85,
      H + 0.82,
      0.75,
    );
    const gold = [
      new THREE.LatheGeometry(
        CUP.map(([x, y]) => new THREE.Vector2(x, y)),
        22,
      ),
      ...[-1, 1].map((s) =>
        new THREE.TorusGeometry(0.1, 0.017, 6, 14, Math.PI * 1.2)
          .rotateZ(s > 0 ? -Math.PI * 0.6 : Math.PI * 0.4)
          .translate(s * 0.2, 0.45, 0),
      ),
    ].map((g) => tint(g, 0xffc23e).translate(-2.85, H + 0.845, 0.75));
    // Legs and floats
    if (floating) {
      const down = spot.p[1] - water;
      for (const x of [-1, 0, 1])
        for (const z of [-1, 1]) {
          const X = x * (W / 2 - 0.35),
            Z = z * (D / 2 - 0.35);
          if (down > 1)
            for (const g of truss(
              [X, 0.35 - down, Z],
              [X, 0, Z],
              0.4,
              0.035,
              0.8,
            ))
              put("paint", tint(g, 0x9aa3a8));
          put(
            "paint",
            tint(
              new THREE.CylinderGeometry(0.42, 0.42, 2.5, 14).rotateZ(
                Math.PI / 2,
              ),
              0x2b6fae,
            ),
            X * 0.86,
            0.12 - down,
            Z,
          );
        }
      for (const z of [-1, 1])
        put(
          "wood",
          planar(tint(new THREE.BoxGeometry(W, 0.14, 0.5), 0xb79b78), 0.5),
          0,
          Math.min(-0.07, 0.62 - down),
          z * (D / 2 - 0.35),
        );
    }
    const std = (p) =>
        new THREE.MeshStandardMaterial({ vertexColors: true, ...p }),
      page = document.createElement("canvas"),
      k = tier.tex < 1024 ? 0.5 : 1;
    page.width = page.height = PAGE * k;
    this.pen = page.getContext("2d");
    this.pen.scale(k, k);
    carpet(this.pen);
    banner(this.pen);
    STEPS.forEach((s, i) => front(this.pen, i, ""));
    const map = (this.page = new THREE.CanvasTexture(page));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = o.anisotropy;
    // At night the lamps shine on the stage; real ones would cost every object
    // in sight, so what they light glows a little by itself.
    const lit = (m, by, mp = null) =>
      night
        ? Object.assign(m, {
            emissive: new THREE.Color(0xffd2a0),
            emissiveIntensity: by,
            emissiveMap: mp,
          })
        : m;
    const mats = {
      wood: lit(
        tier.pbr
          ? std({
              map: ply,
              normalMap: plyN,
              roughnessMap: plyA,
              metalnessMap: plyA,
              roughness: 1,
              metalness: 0,
            })
          : new THREE.MeshLambertMaterial({ map: ply, vertexColors: true }),
        0.1,
        ply,
      ),
      paint: std({ roughness: 0.42, metalness: 0.55 }),
      page: lit(
        tier.pbr
          ? std({ map, roughness: 0.8, color: 0xd6d6d6 })
          : new THREE.MeshLambertMaterial({ map, vertexColors: true }),
        0.42,
        map,
      ),
      gold: std({ roughness: 0.16, metalness: 1, side: THREE.DoubleSide }),
      glow: new THREE.MeshBasicMaterial({
        vertexColors: true,
        color: new THREE.Color().setScalar(night ? 3.2 : 1.7),
      }),
      beam: new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.045,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    };
    bins.gold = gold;
    const group = (this.group = new THREE.Group());
    for (const name in mats) {
      owned.push(mats[name]);
      if (!bins[name].length) continue;
      const g = mergeGeometries(
          bins[name].map((q) => (q.attributes.color ? q : tint(q, 0xffffff))),
        ),
        mesh = new THREE.Mesh(g, mats[name]);
      owned.push(g);
      for (const q of bins[name]) q.dispose();
      mesh.castShadow = !["glow", "beam"].includes(name);
      mesh.receiveShadow = mesh.castShadow;
      if (name === "beam") mesh.renderOrder = 6;
      group.add(mesh);
    }
    owned.push(map);
    group.position.fromArray(spot.p);
    group.rotation.y = spot.yaw;
    group.updateMatrixWorld(true);
    group.visible = false;
    this.night = night;
    this.spot = spot;
    this.roomy = !course.arena || pitch;
    this.scene.add(group);
    if (!renderer) return;
    const ready = [renderer.compileAsync(group, camera, this.scene)];
    const body = night && [...people].find((p) => p.body)?.body;
    if (body) {
      const old = this.light(body);
      ready.push(renderer.compileAsync(body, camera, this.scene));
      for (const [o, m] of old) o.material = m;
    }
    this.busy = Promise.all(ready);
    await this.busy;
  }
  // Local stage coordinates to the world.
  at(x, y, z, out = this.v) {
    return this.group.localToWorld(out.set(x, y, z));
  }
  show(rows, { fx, audio }) {
    if (!this.group) return;
    this.rows = rows.slice(0, 3);
    this.rows.forEach(({ person, dance, name }, i) => {
      person.play(null);
      person.play(person.clips?.[dance] ? dance : "cheer", true);
      front(this.pen, i, name);
    });
    this.page.needsUpdate = true;
    this.group.visible = true;
    this.time = 0;
    this.next = 0;
    // The lamps are painted light, so they have to reach the winners as well.
    if (this.night)
      for (const { person } of this.rows)
        if (person.body) this.swapped.push(...this.light(person.body));
    for (const s of [-1, 1])
      for (let i = 0; i < 70; i++)
        this.paper(
          fx,
          this.at(s * (W / 2 - 0.4), H + 0.7, D / 2 - 0.4),
          -s * (0.6 + Math.random() * 2.6),
          4 + Math.random() * 4.5,
          -Math.random() * 3,
          6,
        );
    audio.play("applause", 0.5);
  }
  // Gives a body materials that glow a little. -> [mesh, its own material]
  light(body) {
    const old = [];
    body.traverse((o) => {
      if (!o.isMesh) return;
      let m = this.warm.get(o.material);
      if (!m) {
        const from = o.material,
          key = from.customProgramCacheKey();
        m = from.clone();
        m.emissive.set(0xffd2a0);
        m.emissiveIntensity = 0.3;
        // Clones forget these, and with them the dye. The glow then takes on
        // whatever colour the cloth has in the end.
        m.onBeforeCompile = (s, r) => {
          from.onBeforeCompile(s, r);
          s.fragmentShader = s.fragmentShader.replace(
            "#include <emissivemap_fragment>",
            "totalEmissiveRadiance *= diffuseColor.rgb;",
          );
        };
        m.customProgramCacheKey = () => key + "|warm";
        this.warm.set(o.material, m);
      }
      old.push([o, o.material]);
      o.material = m;
    });
    return old;
  }
  // One scrap of confetti; velocities along the stage, not the world.
  paper(fx, p, x, y, z, fall) {
    const c = Math.cos(this.spot.yaw),
      s = Math.sin(this.spot.yaw);
    fx.emit(
      ...[p.x, p.y, p.z, x * c + z * s, y, z * c - x * s],
      0.13 + Math.random() * 0.09,
      2.6 + Math.random() * 1.6,
      PAPER[Math.floor(Math.random() * PAPER.length)],
      0,
      fall,
      1,
    );
  }
  update(dt, { fx }) {
    if (!this.group?.visible) return;
    this.time += dt;
    // Then it keeps snowing gently, mostly behind the faces.
    this.next += dt * (this.time < 9 ? 34 : 14);
    for (; this.next > 1; this.next--) {
      const p = this.at(
        (Math.random() - 0.5) * 8,
        TOP - 0.3,
        Math.random() < 0.92 ? -2.2 + Math.random() : 1 + Math.random() * 2,
      );
      this.paper(fx, p, Math.random() - 0.5, -0.4, Math.random() - 0.5, 0.7);
    }
    this.rows.forEach(({ person }, i) => {
      const { x, h } = STEPS[i],
        p = this.at(x, H + h, BACK + 0.08);
      person.visible = true;
      person.update(dt, { speed: 0, air: false, vy: 0 });
      person.place(p.x, p.y, p.z, this.spot.yaw - x * 0.06, p.y);
    });
  }
  camera(camera, aspect, panel = {}) {
    if (!this.group) return;
    this.held ??= { camera, fov: camera.fov };
    this.frame(camera, aspect, panel, this.time || 0);
  }
  // Fits the three winners into the part of the screen nothing covers.
  frame(camera, aspect, { right = 0, bottom = 0 }, time) {
    const ease = 1 - Math.pow(1 - clamp(time / 6, 0, 1), 3),
      wide = 6.5,
      high = 4.5,
      mid = H + 1.95;
    let d = 7.1,
      t = Math.max(
        wide / (2 * d * aspect * (1 - right)),
        high / (2 * d * (1 - bottom)),
        0.3,
      );
    if (t > 0.74) {
      // Where an arena leaves no room to step back, a wider lens has to do.
      const need = d * t;
      d = Math.min(this.roomy ? 9.5 : 7.3, need / 0.74);
      t = Math.min(1, need / d);
    }
    d *= 1 + (1 - ease) * (this.roomy ? 0.28 : 0.03);
    if (!this.roomy) t *= 1 + (1 - ease) * 0.22;
    const swing = Math.sin(time * 0.19) * 0.12 + (1 - ease) * 0.3,
      across = right * d * t * aspect,
      down = bottom * d * t,
      eye = this.at(
        across * 0.55 + Math.sin(swing) * d,
        mid + 0.35 + down * 0.25 + Math.sin(time * 0.13) * 0.08,
        BACK + Math.cos(swing) * d,
      );
    camera.position.copy(eye);
    // Aim to the side of the winners, so that they stand beside the panel.
    camera.lookAt(this.at(across + Math.sin(swing) * 0.4, mid - down, BACK));
    camera.fov = (Math.atan(t) * 360) / Math.PI;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  async photo(renderer, scene, camera, { title, lines = [] }) {
    const w = 1080,
      h = 1350,
      strip = 250,
      size = renderer.getSize(new THREE.Vector2()),
      ratio = renderer.getPixelRatio(),
      target = renderer.getRenderTarget(),
      lens = camera.clone(),
      out = document.createElement("canvas"),
      x = out.getContext("2d");
    out.width = w;
    out.height = h;
    await Promise.all(
      [HEAD(90), '700 40px "DM Sans"'].map((f) =>
        document.fonts?.load(f).catch(() => null),
      ),
    );
    if (!this.group) throw new Error("no podium");
    this.frame(lens, w / (h - strip + 20), {}, 6);
    try {
      renderer.setRenderTarget(null);
      renderer.setPixelRatio(1);
      renderer.setSize(w, h - strip + 20, false);
      renderer.render(scene, lens);
      // In the same turn, or the browser may already have cleared it.
      x.drawImage(renderer.domElement, 0, 0);
    } finally {
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.x, size.y, false);
      renderer.render(scene, camera);
      renderer.setRenderTarget(target);
    }
    caption(x, w, h, strip, title, lines.slice(0, 3));
    let blob,
      quality = 0.88;
    do blob = await new Promise((ok) => out.toBlob(ok, "image/jpeg", quality));
    while (blob?.size > 36e4 && (quality -= 0.08) > 0.5);
    return blob;
  }
  dispose() {
    this.made++;
    if (this.held) {
      this.held.camera.fov = this.held.fov;
      this.held.camera.updateProjectionMatrix();
      this.held = null;
    }
    for (const [o, old] of this.swapped)
      if (o.material === this.warm.get(old)) o.material = old;
    // Whoever leaves early must not pull materials from under the compiler.
    const old = [...this.warm.values(), ...(this.group ? this.owned : [])];
    Promise.resolve(this.busy)
      .catch(() => {})
      .then(() => old.forEach((o) => o.dispose()));
    this.busy = null;
    this.warm.clear();
    this.swapped = [];
    if (!this.group) return;
    this.scene.remove(this.group);
    this.group = this.page = this.pen = null;
    this.rows = this.owned = [];
  }
}
function caption(x, w, h, strip, title, lines) {
  const y = h - strip;
  x.fillStyle = "#0d2426";
  x.fillRect(0, y, w, strip);
  x.fillStyle = "#e8902f";
  x.beginPath();
  x.moveTo(0, y - 26);
  x.lineTo(w, y - 4);
  x.lineTo(w, y + 8);
  x.lineTo(0, y + 8);
  x.fill();
  x.textBaseline = "alphabetic";
  x.textAlign = "right";
  x.fillStyle = "#f2c14a";
  x.font = HEAD(64);
  x.fillText("HEADLONG", w - 52, h - 52);
  x.textAlign = "left";
  x.fillStyle = "#fff";
  fit(x, title, 88, w - 104);
  x.fillText(title, 52, y + 94);
  x.font = '700 31px "DM Sans", sans-serif';
  lines.forEach((line, i) => {
    x.fillStyle = i ? "#c9d6d5" : "#fff";
    let s = line;
    while (s.length > 4 && x.measureText(s).width > 600)
      s = s.slice(0, -2).trimEnd() + "…";
    x.fillText(s, 52, y + 140 + i * 41);
  });
}
