// The football pitch: turf with its lines, printed boards, nets, two goals and
// the pontoon that carries it all. Part of the course mesh, so rain and night
// reach it like everything else. src/footballview.js does what moves.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { flat, planar, rod, tint, truss } from "./coursemesh.js";
import { texture } from "./assets.js";
import { BOX, CUT, GOAL, LONG, POST, WIDE } from "../shared/football.js";
import { TEAMS } from "../shared/catalog.js";

export const BOARD = 1.05,
  NET = 4;
const { PI, SQRT2 } = Math;
// The ball in a net: where, and how far it bulges. One goal at a time.
export const uBulge = { value: new THREE.Vector4(0, 0, 0, 0) };

// The boards, seen from the pitch, as straight pieces: [x, z, length, turn].
const RUNS = [-1, 1].flatMap((s) => [
  [0, s * WIDE, 2 * (LONG - CUT), s > 0 ? PI : 0],
  ...[-1, 1].flatMap((q) => {
    const w = WIDE - CUT - GOAL.half;
    return [
      [s * LONG, q * (GOAL.half + w / 2), w, s > 0 ? -PI / 2 : PI / 2],
      [
        s * (LONG - CUT / 2),
        q * (WIDE - CUT / 2),
        CUT * SQRT2,
        Math.atan2(-s, -q),
      ],
    ];
  }),
]);

const ADS = [
  ["HEADLONG", "#0e2a2e", "#f4efe4"],
  ["LAKE FOOTBALL", "#e8622a", "#fff6e4"],
  ["COLD WATER, WARM HEARTS", "#f4efe4", "#0e2a2e"],
  ["HEAD FIRST", "#17a398", "#fff6e4"],
  ["NO REFEREE", "#ffc93a", "#0e2a2e"],
];
function printed(k) {
  const c = document.createElement("canvas"),
    x = c.getContext("2d"),
    h = 128 * k,
    draw = () => {
      ADS.forEach(([text, bg, ink], i) => {
        const y = i * h;
        x.fillStyle = bg;
        x.fillRect(0, y, c.width, h);
        x.fillStyle = "rgba(0,0,0,.14)";
        x.fillRect(0, y + h * 0.9, c.width, h * 0.1);
        x.fillStyle = ink;
        x.font = `italic 900 ${h * 0.68}px "Barlow Condensed"`;
        x.textAlign = "center";
        x.textBaseline = "middle";
        x.fillText(text, c.width / 2, y + h * 0.49, c.width * 0.9);
      });
    };
  c.width = 1024 * k;
  c.height = 128 * k * ADS.length;
  draw();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  // The first round of a visit may get here before the lettering.
  document.fonts?.load('italic 900 40px "Barlow Condensed"').then(
    () => (draw(), (t.needsUpdate = true)),
    () => {},
  );
  return t;
}
// Square mesh, drawn once and repeated: 8 x 8 holes per tile.
function mesh(ink, wide) {
  const c = document.createElement("canvas"),
    x = c.getContext("2d");
  c.width = c.height = 256;
  x.strokeStyle = ink;
  x.lineWidth = wide;
  for (let i = 0; i <= 8; i++) {
    x.beginPath();
    x.moveTo(i * 32, 0);
    x.lineTo(i * 32, 256);
    x.moveTo(0, i * 32);
    x.lineTo(256, i * 32);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const n = (v) => v.toFixed(3);
function turf(map, normal, tier) {
  const p = { map, vertexColors: false },
    m = tier.pbr
      ? new THREE.MeshStandardMaterial({ ...p, roughness: 0.92 })
      : new THREE.MeshLambertMaterial(p);
  if (normal && tier.pbr)
    ((m.normalMap = normal), m.normalScale.set(0.55, 0.55));
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vP;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvP=position.xz;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec2 vP;
        float edge(float d,float w){float f=fwidth(d)*.8+.004;return 1.-smoothstep(w-f,w+f,d);}
        float rect(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          vec2 q=abs(vP);
          float big=texture2D(map,vP*.031).g,mid=texture2D(map,vP*.13+.37).g;
          // Mown to and fro, in bands across the pitch.
          float band=smoothstep(-.12,.12,sin(vP.x*${n((PI * 7) / LONG)}));
          vec3 c=mix(diffuseColor.rgb,vec3(diffuseColor.g),.2)*vec3(.66,.66,.6);
          c*=mix(.8,1.12,band)*(.72+.75*mid)*(.8+.5*big);
          // Worn where everybody stands: in both goals and on the spot.
          float worn=exp(-dot((q-vec2(${n(LONG - 0.6)},0.))/vec2(1.7,2.3),(q-vec2(${n(LONG - 0.6)},0.))/vec2(1.7,2.3)))
            +.55*exp(-dot(vP,vP)*.6);
          worn=smoothstep(.35,1.05,worn+mid*.55-.12);
          c=mix(c,vec3(.2,.145,.085)*(.6+mid),worn*.62);
          float d=min(q.x,abs(length(vP)-3.2));
          d=min(d,abs(q.x-${n(LONG - 0.06)}));
          vec2 g=vec2(q.x-${n(LONG)},vP.y);
          d=min(d,abs(rect(g,vec2(${n(BOX.deep)},${n(BOX.half)}))));
          d=min(d,abs(rect(g,vec2(1.9,${n(GOAL.half + 1)}))));
          if(q.x<${n(LONG - BOX.deep)})d=min(d,abs(length(g+vec2(3.6,0.))-2.4));
          d=min(d,abs(q.y-${n(WIDE - 0.35)}));
          float line=edge(d,.042);
          line=max(line,edge(min(length(vP),length(g+vec2(3.6,0.))),.13));
          if(q.x>${n(LONG)})line=0.;
          c=mix(c,vec3(.82,.84,.8),line*(.62+.55*mid)*.88);
          diffuseColor.rgb=c;
        }`,
      );
  };
  m.customProgramCacheKey = () => "turf";
  return m;
}
// A net that hangs in a frame and gives where the ball hits it.
function netting(map, opacity, bulges) {
  const m = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  if (bulges)
    m.onBeforeCompile = (s) => {
      s.uniforms.uBulge = uBulge;
      s.vertexShader = s.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec4 uBulge;attribute float slack;",
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec3 far=position-uBulge.xyz;
          transformed+=normalize(vec3(sign(uBulge.x)*1.,.12,far.z*.2+.001))*uBulge.w*exp(-dot(far,far)*.9)*slack;`,
        );
    };
  return m;
}
function sheet(corners, u, v, nu = 14, nv = 8) {
  // corners: top left, top right, bottom left, bottom right
  const g = new THREE.PlaneGeometry(1, 1, nu, nv),
    P = g.attributes.position,
    uv = g.attributes.uv,
    slack = new Float32Array(P.count),
    [a, b, c, d] = corners.map((q) => new THREE.Vector3(...q)),
    e = new THREE.Vector3(),
    f = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    const s = uv.getX(i),
      t = 1 - uv.getY(i);
    e.lerpVectors(a, b, s);
    f.lerpVectors(c, d, s);
    e.lerp(f, t);
    P.setXYZ(i, e.x, e.y, e.z);
    uv.setXY(i, s * u, t * v);
    slack[i] =
      Math.sin(PI * s) *
      (0.35 + 0.65 * Math.sin(PI * Math.min(1, t * 0.8 + 0.2)));
  }
  g.setAttribute("slack", new THREE.BufferAttribute(slack, 1));
  g.computeVertexNormals();
  return g;
}

// Adds the pitch to `group`; `put` files painted and wooden parts with the rest
// of the course. Everything it makes itself goes into `owned`.
export async function layPitch(course, tier, { group, put, owned }) {
  const o = { max: tier.tex, anisotropy: tier.shadow ? 16 : 6 },
    [lawn, lawnN] = await Promise.all([
      texture("tex/lawn_diff.webp", o),
      tier.pbr && tier.normals
        ? texture("tex/lawn_nor.webp", { ...o, srgb: false })
        : null,
    ]),
    y = course.topY,
    add = (g, m, order = 0) => {
      const q = new THREE.Mesh(g, m);
      q.position.y = y;
      q.renderOrder = order;
      q.receiveShadow = true;
      group.add(q);
      owned.push(g, m);
      return q;
    },
    up = (g) => g.translate(0, y, 0),
    paint = (g, c, k = 0) => put("paint", up(tint(g, c, k))),
    X = LONG + GOAL.deep + 0.9,
    Z = WIDE + 0.8;
  const ground = new THREE.PlaneGeometry(2 * X, 2 * Z).rotateX(-PI / 2),
    P = ground.attributes.position,
    uv = ground.attributes.uv;
  for (let i = 0; i < P.count; i++)
    uv.setXY(i, P.getX(i) * 0.42, P.getZ(i) * 0.42);
  add(ground, turf(lawn, lawnN, tier));

  // The pontoon: a steel deck on floats.
  put(
    "board",
    up(
      planar(tint(new THREE.BoxGeometry(2 * X, 0.4, 2 * Z), 0xd8c8ae), 0.4),
    ).translate(0, -0.215, 0),
  );
  for (const s of [-1, 1]) {
    paint(
      new THREE.BoxGeometry(2 * X + 0.1, 0.5, 0.08).translate(0, -0.24, s * Z),
      0x2f3a40,
    );
    paint(
      new THREE.BoxGeometry(0.08, 0.5, 2 * Z).translate(s * X, -0.24, 0),
      0x2f3a40,
    );
    for (const g of truss(
      [-X, y - 0.9, s * (Z - 0.5)],
      [X, y - 0.9, s * (Z - 0.5)],
      0.6,
      0.045,
    ))
      put("paint", tint(g, 0x9aa4aa));
    for (let i = 0; i < 9; i++)
      put(
        "paint",
        tint(
          new THREE.CylinderGeometry(0.62, 0.62, 3.4, 14)
            .rotateX(PI / 2)
            .translate((i / 8 - 0.5) * (2 * X - 2), 0.42, s * (Z - 2)),
          i % 2 ? TEAMS[1].hex : TEAMS[0].hex,
          0.1,
        ),
      );
  }

  // Boards ------------------------------------------------------------------
  const ads = printed(tier.tex > 512 ? 1 : 0.5),
    faces = [],
    nets = [];
  owned.push(ads);
  let turnOf = 0;
  for (const [x, z, long, turn] of RUNS) {
    const m = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z),
      at = (g) => g.applyMatrix4(m),
      parts = Math.max(1, Math.round(long / 7.2)),
      near = z === WIDE;
    for (let i = 0; i < parts; i++) {
      const w = long / parts,
        g = new THREE.PlaneGeometry(w, BOARD - 0.06),
        U = g.attributes.uv,
        row = turnOf++ % ADS.length,
        // Short pieces show the middle of the print.
        part = Math.min(1, w / 7.2);
      for (let k = 0; k < U.count; k++)
        U.setXY(
          k,
          0.5 + (U.getX(k) - 0.5) * part,
          1 - (row + 1 - U.getY(k)) / ADS.length,
        );
      g.translate((i + 0.5) * w - long / 2, BOARD / 2, 0);
      // The camera looks at the back of the nearest board.
      if (near) faces.push(at(g.clone().rotateY(PI).translate(0, 0, -0.114)));
      faces.push(at(g.translate(0, 0, 0.004)));
    }
    paint(
      at(
        new THREE.BoxGeometry(long + 0.06, BOARD, 0.1).translate(
          0,
          BOARD / 2,
          -0.055,
        ),
      ),
      0x39444a,
    );
    paint(
      at(
        new THREE.BoxGeometry(long + 0.1, 0.07, 0.16).translate(
          0,
          BOARD,
          -0.05,
        ),
      ),
      0xf1ede4,
    );
    // The net above them. On the side of the camera only its posts are left.
    const posts = Math.max(1, Math.round(long / 5.6));
    if (!near) {
      for (let i = 0; i <= posts; i++) {
        const px = (i / posts - 0.5) * long;
        paint(at(rod([px, 0, -0.12], [px, NET, -0.12], 0.035)), 0xc9d0d3);
      }
      paint(
        at(rod([-long / 2, NET, -0.12], [long / 2, NET, -0.12], 0.022)),
        0xc9d0d3,
      );
      nets.push(
        at(
          sheet(
            [
              [-long / 2, NET, -0.12],
              [long / 2, NET, -0.12],
              [-long / 2, BOARD, -0.12],
              [long / 2, BOARD, -0.12],
            ],
            long / 1.6,
            (NET - BOARD) / 1.6,
            1,
            1,
          ),
        ),
      );
    }
  }
  const skin = { map: ads },
    face = add(
      flat(faces),
      tier.pbr
        ? new THREE.MeshStandardMaterial({ ...skin, roughness: 0.55 })
        : new THREE.MeshLambertMaterial(skin),
    );
  face.castShadow = false;

  // Goals -------------------------------------------------------------------
  const hang = [],
    { half, high, deep } = GOAL,
    r = POST;
  for (const s of [-1, 1]) {
    const L = s * LONG,
      B = s * (LONG + deep),
      T = s * (LONG + 0.75),
      white = (a, b, q = r) => paint(rod(a, b, q, 12), 0xf6f6f2);
    for (const q of [-1, 1]) {
      white([L, 0, q * half], [L, high, q * half]);
      white([L, high, q * half], [T, high, q * half], 0.03);
      white([T, high, q * half], [B, 0.04, q * half], 0.03);
      white([L, 0.04, q * half], [B, 0.04, q * half], 0.03);
      paint(
        new THREE.SphereGeometry(r, 10, 8).translate(L, high, q * half),
        0xf6f6f2,
      );
    }
    white([L, high, -half], [L, high, half]);
    white([B, 0.04, -half], [B, 0.04, half], 0.03);
    white([T, high, -half], [T, high, half], 0.022);
    const k = 1 / 1.0;
    hang.push(
      sheet(
        [
          [T, high, -half],
          [T, high, half],
          [B, 0, -half],
          [B, 0, half],
        ],
        2 * half * k,
        2.45 * k,
        20,
        10,
      ),
      sheet(
        [
          [L, high, -half],
          [L, high, half],
          [T, high, -half],
          [T, high, half],
        ],
        2 * half * k,
        0.75 * k,
        12,
        2,
      ),
      ...[-1, 1].map((q) =>
        sheet(
          [
            [L, high, q * half],
            [T, high, q * half],
            [L, 0, q * half],
            [B, 0, q * half],
          ],
          1.25 * k,
          high * k,
          6,
          6,
        ),
      ),
    );
    // Behind the net the frame of boards goes on, in the colour of the side
    // that defends this goal.
    const c = TEAMS[s > 0 ? 1 : 0].hex;
    paint(
      new THREE.BoxGeometry(0.1, BOARD, 2 * half + 0.5).translate(
        B + s * 0.2,
        BOARD / 2,
        0,
      ),
      c,
    );
    for (const q of [-1, 1])
      paint(
        new THREE.BoxGeometry(deep + 0.2, BOARD, 0.1).translate(
          s * (LONG + deep / 2 + 0.1),
          BOARD / 2,
          q * (half + 0.2),
        ),
        c,
      );
    for (const q of [-1, 1])
      paint(
        rod(
          [B + s * 0.2, 0, q * (half + 0.2)],
          [B + s * 0.2, NET, q * (half + 0.2)],
          0.035,
        ),
        0xc9d0d3,
      );
    // And over the goal, to keep a wild shot out of the lake.
    nets.push(
      sheet(
        [
          [L, NET, -half],
          [L, NET, half],
          [L, high + 0.1, -half],
          [L, high + 0.1, half],
        ],
        (2 * half) / 1.6,
        (NET - high) / 1.6,
        1,
        1,
      ),
    );
    paint(rod([L, NET, -half], [L, NET, half], 0.022), 0xc9d0d3);
  }
  const fine = mesh("rgba(255,255,255,.95)", 4.5),
    wide = mesh("rgba(236,241,242,.9)", 2.2);
  owned.push(fine, wide);
  add(
    mergeGeometries(hang),
    netting(fine, course.night ? 0.8 : 0.72, true),
    6,
  ).receiveShadow = false;
  add(mergeGeometries(nets), netting(wide, 0.3), 5).receiveShadow = false;
}
