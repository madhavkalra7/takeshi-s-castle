// High Tide: the clear tank, the water in it and the machines that stand in it.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { tint, planar, truss, flat } from "./coursemesh.js";
import { texture } from "./assets.js";
import { waterMaterial } from "./world.js";
import { rng } from "../shared/courses.js";
import { tideAt, TICK } from "../shared/sim.js";

const FRAME = 0x27474d,
  PIPE = 0x2a5570,
  ZINC = 0x8c989d,
  SAFE = 0xdda51c,
  DARK = 0x262d31,
  WHITE = 0xe9e5da,
  RED = 0xb92c25,
  EDGE = 0xc4e2e2;
// Seconds since GO. All running water follows it, so replays wind it back too.
const uT = { value: 0 },
  uY = { value: 0 };
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---- materials --------------------------------------------------------------
let noise;
// Red: long streaks. Green: the lace of sea foam. Blue: soft clouds.
function noiseMap() {
  if (noise) return noise;
  const N = 256,
    C = 13,
    r = rng(11),
    d = new Uint8Array(N * N * 4),
    lattice = (w, h) => {
      const a = Array.from({ length: w * h }, r),
        at = (i, j) => a[(j % h) * w + (i % w)];
      return (u, v) => {
        const i = Math.floor(u * w),
          j = Math.floor(v * h),
          s = smooth(0, 1, u * w - i),
          t = smooth(0, 1, v * h - j);
        return (
          (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) +
          (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t
        );
      };
    },
    sum = (...f) => {
      const g = f.map(([w, h]) => lattice(w, h));
      return (u, v) => g[0](u, v) * 0.5 + g[1](u, v) * 0.32 + g[2](u, v) * 0.18;
    },
    streak = sum([20, 3], [44, 6], [90, 10]),
    cloud = sum([5, 5], [11, 11], [23, 23]),
    dots = Array.from({ length: C * C }, () => [r(), r()]);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N,
        v = y / N,
        i = Math.floor(u * C),
        j = Math.floor(v * C);
      let a = 9,
        b = 9;
      for (let p = -1; p < 2; p++)
        for (let q = -1; q < 2; q++) {
          const o = dots[((j + q + C) % C) * C + ((i + p + C) % C)],
            e = Math.hypot(i + p + o[0] - u * C, j + q + o[1] - v * C);
          if (e < a) ((b = a), (a = e));
          else if (e < b) b = e;
        }
      d.set(
        [
          (streak(u, v) - 0.5) * 340 + 128,
          255 * (1 - smooth(0, 0.34, b - a)),
          (cloud(u, v) - 0.5) * 340 + 128,
          255,
        ].map((n) => Math.max(0, Math.min(255, n))),
        (y * N + x) * 4,
      );
    }
  noise = new THREE.DataTexture(d, N, N);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.generateMipmaps = true;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.magFilter = THREE.LinearFilter;
  noise.anisotropy = 4;
  noise.needsUpdate = true;
  return noise;
}
// A stock material whose colour comes from a few lines of ours. Vertex colours
// are not a tint but dials: red adds foam, green fades, blue marks pumped water.
function brew(m, name, paint, uniforms = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT, uY }, uniforms);
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec3 aC;varying vec3 vAt,vN,vC;",
      )
      .replace(
        "#include <fog_vertex>",
        "#include <fog_vertex>\nvAt=(modelMatrix*vec4(transformed,1.)).xyz;vN=normal;vC=aC;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uT,uY;varying vec3 vAt,vN,vC;",
      )
      .replace("#include <map_fragment>", `{vec2 q=vMapUv;${paint}}`)
      .replace("#include <color_fragment>", "");
  };
  m.customProgramCacheKey = () => name;
  return m;
}
const lit = (tier, p) =>
  tier.pbr
    ? new THREE.MeshStandardMaterial({ roughness: 0.24, ...p })
    : new THREE.MeshLambertMaterial(p);
export async function tideMaterials(tier) {
  const o = { max: Math.min(512, tier.tex), anisotropy: tier.shadow ? 8 : 2 },
    [worn, bumps] = await Promise.all([
      texture("tex/concrete_floor_worn_001_diff.webp", o),
      tier.pbr
        ? texture("tex/concrete_floor_worn_001_nor.webp", { ...o, srgb: false })
        : null,
    ]),
    map = noiseMap(),
    clear = {
      map,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    };
  return {
    // Thick paint on steel, scratched here and there.
    hull: lit(tier, {
      map: worn,
      vertexColors: true,
      ...(tier.pbr && { normalMap: bumps, roughness: 0.5, metalness: 0.25 }),
    }),
    // Water running down a slope. q is in metres, y pointing downstream.
    flow: brew(
      lit(tier, { map, vertexColors: true }),
      "flow",
      `float a=texture2D(map,vec2(q.x*.19,q.y*.045-uT*.18)).r,
        b=texture2D(map,vec2(q.x*.47+.3,q.y*.1-uT*.42)).r,
        c=texture2D(map,vec2(q.x*1.1,q.y*.17-uT*.7)).r,
        l=texture2D(map,vec2(q.x*.31,q.y*.24-uT*.98)).g,
        n=a*.45+b*.33+c*.22,
        foam=smoothstep(.5,1.02,n*.92+l*.1+vColor.r*.72-.1),
        f=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),3.);
      vec3 w=mix(vec3(.01,.085,.1),vec3(.06,.27,.3),n*n*1.4);
      w=mix(w,vec3(.42,.55,.6),clamp(f*(.35+n*.8),0.,.75));
      diffuseColor.rgb=mix(w,vec3(.6,.7,.73)*(.6+.6*c),foam);`,
    ),
    // Water in the air: jets, columns and curtains.
    fall: brew(
      lit(tier, { ...clear, side: THREE.DoubleSide, emissive: 0x1c2b30 }),
      "fall",
      `if(vColor.b>.5&&q.y>max(uT,0.)*(3.+5.*max(uT,0.)))discard;
      float a=texture2D(map,vec2(q.x*.5,q.y*.08-uT*.66)).r,
        b=texture2D(map,vec2(q.x*1.3+.4,q.y*.17-uT*1.6)).r,
        n=a*.5+b*.5,
        // Thin at the silhouette, like anything round and clear.
        r=smoothstep(.02,.7,abs(dot(normalize(vNormal),normalize(vViewPosition))));
      diffuseColor.rgb=mix(vec3(.13,.31,.36),vec3(.8,.89,.92),smoothstep(.3,.95,n+vColor.r*.42));
      diffuseColor.a*=vColor.g*mix(.12,1.,r)*smoothstep(.2,.85,n+vColor.r*.3+r*.12);`,
    ),
    // Foam on the rising surface, spreading from vC.xy where vC.z is 1.
    foam: brew(
      lit(tier, { ...clear }),
      "foam",
      `float g=fract(uT*.42),h=fract(uT*.42+.5);
      vec2 d=(vAt.xz-vC.xy)*.3,
        l=mix(texture2D(map,d*(1.3-.6*g)).gb,texture2D(map,d*(1.3-.6*h)+.37).gb,abs(g*2.-1.)),
        e=texture2D(map,vAt.xz*.24+vec2(uT*.013,uT*.021)).gb;
      l=mix(e,l,vC.z);
      diffuseColor.rgb=vec3(.88,.95,.96);
      diffuseColor.a=.92*smoothstep(.34,.86,vColor.r*1.25+(l.x-.4)*.5*(1.2-vColor.r)+(l.y-.5)*.6-.05);`,
    ),
    // Clear walls: next to nothing face on, a sheen of sky at a flat angle.
    glass: brew(
      new THREE.MeshBasicMaterial({
        ...clear,
        vertexColors: false,
        side: THREE.DoubleSide,
      }),
      "glass",
      `float f=pow(1.-abs(dot(normalize(cameraPosition-vAt),vN)),3.);
      diffuseColor.rgb*=mix(vec3(.5,.8,.8),vec3(.86,.94,.97),f);
      diffuseColor.a=.035+.2*f${tier.pbr ? "+.06*smoothstep(.5,.8,texture2D(map,vec2(vAt.x+vAt.z,vAt.y*1.7)*.043).b)" : ""};`,
    ),
    // The body of water as the crowd sees it through those walls.
    body: brew(
      new THREE.MeshBasicMaterial({ ...clear, vertexColors: false }),
      "body",
      `float d=uY-vAt.y,u=dot(vAt.xz,abs(vN.zx)),
        // Shafts of light, and where two nets of ripples cross, a glint.
        s=texture2D(map,vec2(u*.045+vAt.y*.018+uT*.006,vAt.y*.008-uT*.003)).r,
        c=min(texture2D(map,vec2(u*.17+uT*.021,vAt.y*.2-uT*.03)).g,texture2D(map,vec2(u*.13-uT*.018,vAt.y*.16+.4+uT*.022)).g);
      vec3 w=mix(vec3(.008,.07,.095),vec3(.065,.3,.33),exp(-d*.17));
      w*=.7+.65*s;
      w+=vec3(.16,.3,.28)*c*c*exp(-d*.5);
      diffuseColor.rgb*=mix(w,vec3(.78,.93,.92),smoothstep(.17,.06,d));
      diffuseColor.a=mix(.97,.82,exp(-d*.3));`,
    ),
  };
}
// Everything printed or painted by hand shares one sheet: x, y, width, height.
const SHEET = {
  gauge: [0, 0, 150, 2048],
  stripe: [160, 8, 864, 56],
  title: [160, 80, 864, 176],
  over: [160, 272, 864, 112],
  dry: [160, 400, 250, 250],
  up: [430, 400, 250, 250],
  pump: [700, 400, 324, 120],
};
function printMaterial(tier, top) {
  const c = document.createElement("canvas"),
    k = tier.tex < 1024 ? 0.5 : 1;
  c.width = 1024 * k;
  c.height = 2048 * k;
  const x = c.getContext("2d");
  x.scale(k, k);
  const font = (n) =>
      (x.font = `italic 900 ${n}px "Barlow Condensed", Impact, sans-serif`),
    text = (s, a, b, n, fill) => {
      x.fillStyle = fill;
      font(n);
      x.fillText(s, a, b);
    },
    sheet = (name, fill) => {
      const [a, b, w, h] = SHEET[name];
      x.fillStyle = fill;
      x.fillRect(a, b, w, h);
      return [a, b, w, h, a + w / 2, b + h / 2];
    },
    wear = (a, b, w, h, n) => {
      for (let i = 0; i < n; i++) {
        x.fillStyle = `rgba(${Math.random() < 0.6 ? "30,38,40" : "255,255,255"},${0.05 + Math.random() * 0.1})`;
        const s = 1 + Math.random() * 3;
        x.fillRect(
          a + Math.random() * (w - s),
          b + Math.random() * (h - 26),
          s,
          s + Math.random() ** 4 * 24,
        );
      }
    };
  x.textAlign = "center";
  x.textBaseline = "middle";
  // The gauge: a hundred pixels to the metre, teeth for the tenths.
  sheet("gauge", "#eef0ea");
  for (let m = 0; m <= 20; m++) {
    const y = 2048 - m * 100,
      ink = m >= top - 3 ? "#b8241c" : "#191c1e";
    x.fillStyle = ink;
    x.fillRect(0, y - 3, 150, 6);
    for (let i = 1; i < 10; i++)
      x.fillRect(i % 5 ? 118 : 100, y - i * 10 - 2, 50, 4);
    text(String(m), 52, y - 50, 92, ink);
  }
  wear(0, 0, 150, 2048, 900);
  {
    const [a, b, w, h] = sheet("stripe", "#e8b21d");
    x.save();
    x.beginPath();
    x.rect(a, b, w, h);
    x.clip();
    x.fillStyle = "#1b1d1f";
    for (let i = -1; i < 17; i++) {
      x.beginPath();
      x.moveTo(a + i * 54, b + h);
      x.lineTo(a + i * 54 + 27, b + h);
      x.lineTo(a + i * 54 + 27 + h, b);
      x.lineTo(a + i * 54 + h, b);
      x.fill();
    }
    x.restore();
    wear(a, b, w, h, 260);
  }
  {
    const [a, b, w, h, mx, my] = sheet("title", "#14787a");
    x.fillStyle = "#0f5b60";
    x.beginPath();
    x.moveTo(a, b + h);
    for (let i = 0; i <= w; i += 6)
      x.lineTo(a + i, b + h * 0.74 + Math.sin(i / 22) * 9);
    x.lineTo(a + w, b + h);
    x.fill();
    text("HIGH TIDE", mx, my + 6, 168, "#f4f1e8");
    wear(a, b, w, h, 500);
  }
  {
    const [a, b, w, h, mx, my] = sheet("over", "#c8352a");
    text("OVER THE TOP", mx, my + 4, 104, "#f4f1e8");
    x.fillStyle = "#f4f1e8";
    for (const e of [60, 128, w - 128, w - 60]) {
      x.beginPath();
      x.moveTo(a + e - 26, b + h * 0.72);
      x.lineTo(a + e, b + h * 0.26);
      x.lineTo(a + e + 26, b + h * 0.72);
      x.lineTo(a + e, b + h * 0.54);
      x.fill();
    }
    wear(a, b, w, h, 400);
  }
  {
    const [a, b, w, h, mx, my] = sheet("pump", "#e8b21d");
    text("PUMP", mx, my + 4, 112, "#1b1d1f");
    wear(a, b, w, h, 300);
  }
  // Stencils have no ground of their own.
  const ink = "#20272a";
  {
    const [a, b] = SHEET.dry;
    x.fillStyle = x.strokeStyle = ink;
    x.beginPath();
    x.arc(a + 125, b + 100, 82, Math.PI, 0);
    x.arc(a + 180, b + 100, 27, 0, Math.PI, true);
    x.arc(a + 125, b + 100, 27, 0, Math.PI, true);
    x.arc(a + 70, b + 100, 27, 0, Math.PI, true);
    x.fill();
    x.lineWidth = 11;
    x.beginPath();
    x.moveTo(a + 125, b + 76);
    x.lineTo(a + 125, b + 158);
    x.arc(a + 143, b + 158, 18, Math.PI, 0, true);
    x.stroke();
    text("KEEP DRY", a + 125, b + 216, 62, ink);
  }
  {
    const [a, b] = SHEET.up;
    x.fillStyle = ink;
    for (const e of [75, 175]) {
      x.beginPath();
      x.moveTo(a + e, b + 14);
      x.lineTo(a + e + 44, b + 74);
      x.lineTo(a + e + 15, b + 74);
      x.lineTo(a + e + 15, b + 150);
      x.lineTo(a + e - 15, b + 150);
      x.lineTo(a + e - 15, b + 74);
      x.lineTo(a + e - 44, b + 74);
      x.fill();
    }
    x.fillRect(a + 18, b + 162, 214, 14);
    text("THIS WAY UP", a + 125, b + 216, 54, ink);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = tier.shadow ? 8 : 2;
  const m = lit(tier, { map, alphaTest: 0.45 });
  if (tier.pbr) m.roughness = 0.6;
  return m;
}
function decal(name, w, h, [x, y, cw, ch] = SHEET[name]) {
  const g = new THREE.PlaneGeometry(w, h),
    uv = g.attributes.uv;
  for (let i = 0; i < 4; i++)
    uv.setXY(
      i,
      (x + uv.getX(i) * cw) / 1024,
      1 - (y + (1 - uv.getY(i)) * ch) / 2048,
    );
  return g;
}

// ---- shapes -----------------------------------------------------------------
const box = (w, h, d, c, x = 0, y = 0, z = 0) =>
  tint(new THREE.BoxGeometry(w, h, d), c).translate(x, y, z);
// A rod without ends: there are hundreds of them.
const UP = new THREE.Vector3(0, 1, 0);
function bar(a, b, r, c, seg = 5) {
  const p = new THREE.Vector3(...a),
    d = new THREE.Vector3(...b).sub(p),
    l = d.length();
  return tint(new THREE.CylinderGeometry(r, r, l, seg, 1, true), c)
    .applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(l)),
    )
    .translate(...p.addScaledVector(d, l / 2).toArray());
}
// Planks for things there are many of.
function boards(w, h, d, r, c = 0xe6d3b4) {
  const n = Math.max(1, Math.round(d / 0.26));
  return Array.from({ length: n }, (_, i) =>
    planar(
      tint(new THREE.BoxGeometry(w, h, d / n - 0.02), c, (r() - 0.5) * 0.42),
      0.55,
      r() * 7,
      r() * 7,
    ).translate((r() - 0.5) * 0.04, 0, ((i + 0.5) / n - 0.5) * d),
  );
}
// Broad steel gets a scan of scratched paint. It is a dark neutral grey, so the
// colour on it has to be lifted.
function plate(put, g, m) {
  const a = g.attributes.color.array;
  for (let i = 0; i < a.length; i++) a[i] *= 6.6;
  put("hull", planar(g, 0.3), m);
}
const tube = (r, h, c, seg = 14, r2 = r) =>
  tint(new THREE.CylinderGeometry(r, r2, h, seg), c);
const along = (g, axis) =>
  axis === "x" ? g.rotateZ(Math.PI / 2) : g.rotateX(Math.PI / 2);
// Gives running water its dials (see brew) and its uv in metres.
function wet(g, dial, uv) {
  const p = g.attributes.position,
    c = new Float32Array(p.count * 3),
    t = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const at = [p.getX(i), p.getY(i), p.getZ(i), t.getX(i), t.getY(i)];
    c.set(dial(...at), i * 3);
    t.setXY(i, ...uv(...at));
  }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}
// A free fall of water from y down to the lake, a little ragged.
function stream(r, h, foam, pumped) {
  const g = new THREE.CylinderGeometry(r, r * 1.35, h, 12, 8, true),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + 0.12 * Math.sin(p.getY(i) * 2.1 + p.getX(i) * 9);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  return wet(
    g.translate(0, -h / 2, 0),
    (x, y) => [foam + smooth(0, h, -y) * 0.3, 0.95, pumped ? 1 : 0],
    (x, y, z, u) => [u * r * 6.28, -y],
  );
}
function curtain(w, h) {
  return wet(
    new THREE.PlaneGeometry(w, h, 14, 6).translate(0, -h / 2, 0),
    (x, y) => [
      0.12 + smooth(0, h, -y) * 0.3,
      0.94 * smooth(w / 2, w / 2 - 0.35, Math.abs(x)),
      0,
    ],
    (x, y) => [x, -y],
  );
}
// A galvanised scaffold tower under a deck whose beams end at y.
function tower(put, x0, x1, z0, z1, y, bay = 5) {
  const nx = Math.max(1, Math.round((x1 - x0) / bay)),
    nz = Math.max(1, Math.round((z1 - z0) / bay)),
    X = (i) => x0 + ((x1 - x0) * i) / nx,
    Z = (j) => z0 + ((z1 - z0) * j) / nz,
    line = (a, b, r) => put("paint", bar(a, b, r, ZINC));
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++)
      if (!i || !j || i === nx || j === nz)
        put("paint", bar([X(i), -3, Z(j)], [X(i), y, Z(j)], 0.1, ZINC, 8));
  for (let t = y - 0.3; t > 0.7; t -= 3.3) {
    const b = Math.max(-0.5, t - 3.3);
    for (const z of [z0, z1]) {
      line([x0, t, z], [x1, t, z], 0.055);
      for (let i = 0; i < nx; i++)
        for (const [p, q] of [
          [b, t],
          [t, b],
        ])
          line([X(i), p, z], [X(i + 1), q, z], 0.032);
    }
    for (const x of [x0, x1]) {
      line([x, t, z0], [x, t, z1], 0.055);
      for (let j = 0; j < nz; j++)
        for (const [p, q] of [
          [b, t],
          [t, b],
        ])
          line([x, p, Z(j)], [x, q, Z(j + 1)], 0.032);
    }
  }
}

// ---- the machines that stand still ------------------------------------------
const WOOD = [0xe8d6b8, 0xdcc39a, 0xcdb58e, 0x8fb0ae, 0xc98d6f];
const FIXED = {
  // One column of the cargo hill: crates on a pallet.
  cargo(p, s, m, put, r) {
    const n = Math.round((s[1] - 0.5) / 0.85),
      h = (s[1] - 0.5) / n,
      [w, , d] = s;
    for (const y of [0.06, 0.44])
      put(
        "wood",
        planar(box(w, 0.1, d, 0xb79f80), 0.5, r(), r()).translate(
          0,
          y - s[1] / 2,
          0,
        ),
        m,
      );
    for (const x of [-1, 0, 1])
      put(
        "wood",
        planar(box(0.22, 0.3, d - 0.04, 0x8d7658), 0.5, r(), r()).translate(
          x * (w / 2 - 0.13),
          0.25 - s[1] / 2,
          0,
        ),
        m,
      );
    for (let i = 0; i < n; i++) {
      const y = 0.5 - s[1] / 2 + (i + 0.5) * h,
        c = WOOD[Math.floor(r() * WOOD.length)],
        slat = (a, b, e, x, q, z) =>
          put(
            "board",
            planar(
              tint(new THREE.BoxGeometry(a, b, e), c, 2.9),
              0.6,
              r(),
              r(),
              b > a,
            ).translate(x, y + q, z),
            m,
          );
      put(
        "board",
        planar(
          tint(new THREE.BoxGeometry(w - 0.09, h - 0.02, d - 0.09), c, 2),
          0.42,
          r(),
          r(),
        ).translate(0, y, 0),
        m,
      );
      for (const e of [-1, 1]) {
        for (const q of [-1, 1]) {
          slat(w, 0.11, 0.05, 0, q * (h / 2 - 0.06), e * (d / 2 - 0.025));
          slat(0.05, 0.11, d, e * (w / 2 - 0.025), q * (h / 2 - 0.06), 0);
        }
        for (const q of [-1, 0, 1]) {
          slat(0.12, h, 0.05, q * (w / 2 - 0.06), 0, e * (d / 2 - 0.022));
          slat(0.05, h, 0.12, e * (w / 2 - 0.022), 0, q * (d / 2 - 0.06));
        }
      }
      if (i < n - 1 && r() < 0.8)
        put(
          "print",
          decal(r() < 0.5 ? "dry" : "up", 0.6, 0.6).translate(
            (r() < 0.5 ? -1 : 1) * 0.6,
            y,
            d / 2 + 0.006,
          ),
          m,
        );
    }
    // A bright nose shows where the next step is.
    put(
      "paint",
      box(w - 0.02, 0.05, 0.1, SAFE, 0, s[1] / 2 - 0.02, d / 2 - 0.03),
      m,
    );
  },
  // Running water in a steel channel. The boils sit where something is in its way.
  flume(p, s, m, put, r, course) {
    const [w, t, len] = s,
      steep = w > 8,
      back = m.clone().invert(),
      rocks = course.parts
        .filter((q) => q.mat === "cleat" && Math.abs(q.p[2] - p.p[2]) < len / 2)
        .map((q) => new THREE.Vector3(...q.p).applyMatrix4(back));
    put(
      "flow",
      wet(
        new THREE.PlaneGeometry(w, len, 26, 30)
          .rotateX(-Math.PI / 2)
          .translate(0, t / 2 + 0.03, 0),
        (x, y, z) => {
          let f =
            0.08 +
            0.4 * smooth(w / 2 - 0.55, w / 2, Math.abs(x)) +
            0.4 * smooth(len / 2 - 2.4, len / 2, z) +
            (steep ? 0.03 : 0);
          for (const o of rocks) {
            const dx = Math.abs(x - o.x),
              dz = z - o.z;
            if (dz > -1 && dz < 4)
              f +=
                dz < 0
                  ? 0.6 * Math.exp(-(((dz + 0.5) / 0.28) ** 2) - dx * dx)
                  : 0.55 *
                    Math.exp(-(((dx - 0.6 - dz * 0.2) / 0.24) ** 2) - dz * 0.4);
          }
          return [Math.min(1, f), 1, 0];
        },
        (x, y, z) => [x, z + len / 2],
      ),
      m,
    );
    plate(put, box(w, t, len, ZINC, 0, -0.01, 0), m);
    const X = w / 2 + (steep ? 0.13 : -0.12);
    for (const e of [-1, 1]) {
      if (steep) {
        plate(put, box(0.26, 1.15, len + 0.1, FRAME, e * X, 0.24, 0), m);
        put("paint", box(0.28, 0.06, len + 0.1, SAFE, e * X, 0.84, 0), m);
      }
      put(
        "paint",
        box(0.16, 0.34, len, ZINC, e * (w / 2 - 0.3), -t / 2 - 0.17, 0),
        m,
      );
    }
    const n = Math.round(len / 2.4);
    for (let i = 0; i <= n; i++)
      put(
        "paint",
        box(w, 0.2, 0.12, ZINC, 0, -t / 2 - 0.1, (i / n - 0.5) * (len - 0.3)),
        m,
      );
    // Legs, and under the foot of the slope a curtain down to the lake.
    const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m);
    for (const k of steep ? [-0.42, 0.4] : [-0.42, 0, 0.42]) {
      const a = at(-w / 2 + 0.3, -t / 2 - 0.3, k * len),
        b = at(w / 2 - 0.3, -t / 2 - 0.3, k * len);
      for (const q of [a, b])
        put("paint", bar([q.x, -3, q.z], [q.x, q.y, q.z], 0.12, ZINC, 8));
      for (let y = a.y - 0.4; y > 0.7; y -= 4)
        for (const [c, d] of [
          [y, y],
          [y, Math.max(-0.5, y - 4)],
          [Math.max(-0.5, y - 4), y],
        ])
          put(
            "paint",
            bar([a.x, c, a.z], [b.x, d, b.z], c === d ? 0.06 : 0.035, ZINC),
          );
    }
    const foot = at(0, 0, len / 2);
    put(
      "fall",
      curtain(w - 0.4, foot.y + 0.4).translate(0, foot.y - 0.05, foot.z + 0.42),
    );
  },
  grate(p, s, m, put) {
    const n = Math.round(s[0] / 0.17);
    for (let i = 0; i <= n; i++)
      put(
        "iron",
        box(0.045, 0.1, s[2], 0x8b969b, (i / n - 0.5) * (s[0] - 0.05), 0.05, 0),
        m,
      );
    for (const z of [-1, 0, 1])
      put(
        "paint",
        box(s[0], 0.12, 0.09, SAFE, 0, 0.035, z * (s[2] / 2 - 0.05)),
        m,
      );
  },
  // A gangway of ribbed planks beside the channel.
  catwalk(p, s, m, put) {
    const e = Math.sign(p.p[0]);
    plate(
      put,
      box(s[0] - 0.04, s[1] - 0.03, s[2] - 0.02, 0x98a4a9, 0, -0.015, 0),
      m,
    );
    for (let z = -s[2] / 2 + 0.16; z < s[2] / 2; z += 0.32)
      put(
        "paint",
        box(s[0] - 0.2, 0.03, 0.06, 0xb9c3c7, 0, s[1] / 2 - 0.012, z),
        m,
      );
    for (const x of [-1, 1])
      put(
        "paint",
        box(0.07, 0.07, s[2], SAFE, x * (s[0] / 2 - 0.03), s[1] / 2 - 0.01, 0),
        m,
      );
    // Brackets reach out from the channel.
    for (let z = -s[2] / 2 + 0.5; z < s[2] / 2; z += 2.4)
      put(
        "paint",
        bar(
          [e * (s[0] / 2 - 0.1), -s[1] / 2, z],
          [e * (-s[0] / 2 - 0.3), -s[1] / 2 - 0.75, z],
          0.045,
          ZINC,
        ),
        m,
      );
  },
  curb(p, s, m, put) {
    plate(put, box(s[0], s[1], s[2], 0x98a4a9), m);
    put("paint", box(s[0] + 0.05, 0.05, s[2], SAFE, 0, s[1] / 2, 0), m);
  },
  handrail(p, s, m, put) {
    const long = s[0] > s[2] ? 0 : 2,
      L = s[long],
      n = Math.max(1, Math.round(L / 1.7)),
      at = (k, y) => {
        const o = [0, y, 0];
        o[long] = k * (L - 0.1);
        return o;
      },
      low = -s[1] / 2 - 0.3;
    for (let i = 0; i <= n; i++)
      put(
        "paint",
        bar(at(i / n - 0.5, low), at(i / n - 0.5, s[1] / 2), 0.032, SAFE, 6),
        m,
      );
    for (const y of [0.04, 0.5])
      put(
        "paint",
        bar(at(-0.5, y), at(0.5, y), y > 0.1 ? 0.036 : 0.024, SAFE, 6),
        m,
      );
    put(
      "paint",
      box(long ? 0.03 : L, 0.16, long ? L : 0.03, DARK, 0, 0.09 - s[1] / 2, 0),
      m,
    );
  },
  // A pipe with a hand wheel lies across the catwalk.
  valve(p, s, m, put) {
    plate(put, along(tube(0.2, s[0] + 0.1, PIPE), "x"), m);
    for (const x of [-0.62, -0.26, 0.26, 0.62])
      put(
        "paint",
        along(tube(0.27, 0.07, 0x8b969b, 12), "x").translate(x, 0, 0),
        m,
      );
    for (const x of [-0.44, 0.44])
      put("paint", box(0.16, 0.3, 0.44, DARK, x, -0.17, 0), m);
    put("paint", tube(0.12, 0.22, 0x8b969b, 10).translate(0, 0.2, 0), m);
    put(
      "pad",
      tint(new THREE.TorusGeometry(0.21, 0.032, 6, 18), RED)
        .rotateX(Math.PI / 2)
        .translate(0, 0.3, 0),
      m,
    );
    for (const a of [0, 1.05, 2.1])
      put("pad", box(0.4, 0.03, 0.035, RED).rotateY(a).translate(0, 0.3, 0), m);
  },
  // A heavy rubber block with a bright nose and grip on top.
  cleat(p, s, m, put) {
    const [w, h, d] = s;
    put(
      "pad",
      planar(tint(new RoundedBoxGeometry(w, h, d, 1, 0.07), 0x27343a), 0.8),
      m,
    );
    put("pad", box(w - 0.2, 0.13, 0.02, SAFE, 0, h / 2 - 0.17, d / 2), m);
    for (const z of [0.25, 0.05, -0.15])
      put("pad", box(w * 0.78, 0.014, 0.09, SAFE, 0, h / 2, z), m);
  },
  // The end wall of the tank with the trampolines at its foot.
  brim(p, s, m, put) {
    plate(put, box(s[0], s[1], s[2] - 0.04, FRAME), m);
    for (let x = -8; x <= 8; x += 1.6)
      if (Math.abs(x) > 3.4)
        plate(put, box(0.12, s[1], 0.14, FRAME, x, 0, 0.12), m);
    put(
      "print",
      decal("over", 6.6, 0.86).translate(0, 0.42, s[2] / 2 + 0.05),
      m,
    );
    put("paint", box(6.8, 1, 0.05, DARK, 0, 0.42, s[2] / 2 + 0.01), m);
    for (const x of [-4.6, 4.6])
      put(
        "print",
        decal("stripe", 9.1, 0.36).translate(x, s[1] / 2 - 0.2, s[2] / 2 + 0.1),
        m,
      );
    put("paint", box(s[0], 0.42, 0.1, DARK, 0, s[1] / 2 - 0.2, s[2] / 2), m);
  },
};
export const tidePart = (p, ...rest) =>
  FIXED[p.mat === "rail" ? "handrail" : p.mat](p, ...rest);

// ---- the ones that move -----------------------------------------------------
const MOVING = {
  // A rolling crest with a tail of foam, front towards +Z.
  surge(p, s) {
    const line = [
        [-2.3, -0.2, 0.3],
        [-1.4, -0.17, 0.42],
        [-0.75, -0.06, 0.55],
        [-0.36, 0.14, 0.8],
        [-0.08, 0.27, 1],
        [0.16, 0.28, 1],
        [0.32, 0.17, 0.85],
        [0.38, 0, 0.55],
        [0.5, -0.2, 0.9],
      ],
      n = 26,
      g = new THREE.PlaneGeometry(s[0], 1, n, line.length - 1),
      a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const [z, y, f] = line[Math.floor(i / (n + 1))],
        x = a.getX(i),
        k = Math.sin(x * 2.3) * 0.5 + Math.sin(x * 5.9 + 2) * 0.3;
      a.setXYZ(i, x, y * (1 + (y > 0 ? k * 0.35 : 0)), z + k * 0.16);
      g.attributes.uv.setXY(i, f, 0);
    }
    g.computeVertexNormals();
    const o = wet(
      g,
      (x, y, z, f) => [f, 1, 0],
      (x, y, z) => [x, z * 1.4],
    );
    return { flow: [o] };
  },
  bucket(p, s, r) {
    const steel = [
      box(s[0], 0.1, 0.09, SAFE, 0, 0.09, s[2] / 2 + 0.01),
      box(s[0], 0.5, 0.09, FRAME, 0, 0.24, -s[2] / 2 + 0.06),
      box(s[0], 0.07, 0.12, SAFE, 0, 0.5, -s[2] / 2 + 0.06),
    ];
    for (const e of [-1, 1])
      steel.push(
        box(0.09, 0.22, s[2], FRAME, e * (s[0] / 2 - 0.03), -0.02, 0),
        along(tube(0.1, 0.5, DARK, 10), "x").translate(e * (s[0] / 2), 0, 0),
      );
    steel.push(box(s[0], 0.12, 0.1, DARK, 0, -0.06, 0));
    return {
      wood: boards(s[0] - 0.16, 0.1, s[2] - 0.12, r).map((g) =>
        g.translate(0, s[1] / 2 - 0.05, 0),
      ),
      paint: steel,
    };
  },
  // The bucket draws it.
  lip: () => ({}),
  // The barrel of the wheel with its spoked rims; its axle is the local Y.
  drum(p) {
    const R = p.r + 0.95,
      steel = [],
      ph = p.motion.ph;
    for (const e of [-1, 1]) {
      const y = e * (p.h / 2 + 0.16);
      steel.push(
        tint(new THREE.TorusGeometry(R, 0.075, 6, 48), FRAME)
          .rotateX(Math.PI / 2)
          .translate(0, y, 0),
        tint(new THREE.TorusGeometry(p.r + 0.02, 0.06, 6, 36), DARK)
          .rotateX(Math.PI / 2)
          .translate(0, e * (p.h / 2 - 0.1), 0),
        tube(0.34, 0.24, DARK).translate(0, y, 0),
      );
      for (let i = 0; i < 6; i++) {
        const a = ph + (i / 6) * Math.PI * 2,
          at = (q, b = 0) => [q * Math.sin(a + b), y, q * Math.cos(a + b)];
        steel.push(
          bar(at(0.2), at(R), 0.06, FRAME, 6),
          bar(at(R * 0.62), at(R, 0.5), 0.035, ZINC, 4),
          bar(at(R * 0.62), at(R, -0.5), 0.035, ZINC, 4),
        );
      }
    }
    steel.push(tube(0.16, p.h + 1.5, 0x8b969b));
    const slats = [],
      n = 22;
    for (let i = 0; i < n; i++)
      slats.push(
        planar(
          box((p.r * 6.28) / n - 0.03, p.h, 0.09, 0xd9c5a4),
          0.5,
          i * 0.37,
          i * 0.21,
          true,
        )
          .translate(0, 0, p.r - 0.05)
          .rotateY((i / n) * Math.PI * 2),
      );
    slats.push(tube(p.r - 0.12, p.h - 0.1, 0x4a4036, 22));
    return { board: slats, paint: steel };
  },
  // A padded disc that dances on a fountain.
  geyser(p) {
    const rim = new THREE.TorusGeometry(p.r - 0.16, 0.17, 8, 36),
      a = rim.attributes.position,
      c = new Float32Array(a.count * 3),
      col = [new THREE.Color(RED), new THREE.Color(WHITE)];
    for (let i = 0; i < a.count; i++) {
      const k = Math.floor(
        ((Math.atan2(a.getY(i), a.getX(i)) + 7) / 6.2832) * 12,
      );
      col[k % 2].toArray(c, i * 3);
    }
    rim.setAttribute("color", new THREE.BufferAttribute(c, 3));
    const top = [
        rim.rotateX(Math.PI / 2),
        tube(p.r - 0.2, 0.24, 0x2f4d57, 36).translate(0, 0.03, 0),
      ],
      ring = (q, w, tone) =>
        tint(
          new THREE.RingGeometry(q, q + w, 36).rotateX(-Math.PI / 2),
          tone,
        ).translate(0, 0.153, 0);
    top.push(ring(0.95, 0.07, WHITE), ring(0.36, 0.07, WHITE));
    const reach = p.motion.a[1] * 2 + 1.1,
      line = [
        [0.36, -reach],
        [0.34, -1.4],
        [0.4, -0.6],
        [0.62, -0.32],
        [1.15, -0.2],
        [1.72, -0.24],
        [2.02, -0.5],
        [2.2, -1.05],
      ],
      long = [0];
    for (let i = 1; i < line.length; i++)
      long[i] =
        long[i - 1] +
        Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
    const g = new THREE.LatheGeometry(
      line.map((q) => new THREE.Vector2(...q)),
      18,
    );
    for (let i = 0; i < g.attributes.uv.count; i++)
      g.attributes.uv.setY(i, i % line.length);
    return {
      pad: top,
      fall: [
        wet(
          g,
          (x, y, z, u, v) => [
            0.35,
            v < 5 ? 1 : v < 6 ? 0.8 : v < 7 ? 0.5 : 0,
            0,
          ],
          (x, y, z, u, v) => [u * (v < 4 ? 3 : 9), long[v]],
        ),
      ],
    };
  },
  // A pontoon that slides on two piles beside it.
  dock(p, s, r) {
    const e = Math.sign(p.p[0]),
      soft = [];
    for (const z of [-0.8, 0, 0.8])
      soft.push(
        tint(
          new THREE.CapsuleGeometry(0.24, s[0] - 0.62, 4, 12).rotateZ(
            Math.PI / 2,
          ),
          0x2b6c9c,
        ).translate(0, -0.12, z),
      );
    for (const x of [-1, 1])
      soft.push(
        tint(new RoundedBoxGeometry(0.14, 0.26, s[2], 2, 0.06), SAFE).translate(
          x * (s[0] / 2 - 0.05),
          s[1] / 2 - 0.15,
          0,
        ),
      );
    for (const z of [-0.85, 0.85])
      soft.push(
        tint(new THREE.TorusGeometry(0.2, 0.05, 6, 16), DARK)
          .rotateX(Math.PI / 2)
          .translate(e * (s[0] / 2 + 0.24), 0.1, z),
      );
    return {
      wood: boards(s[0] - 0.16, 0.14, s[2], r).map((g) =>
        g.translate(0, s[1] / 2 - 0.07, 0),
      ),
      pad: soft,
    };
  },
  // One metre of water; squirt() below gives it its length.
  jet(p) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 12, 10, true)
        .rotateZ(Math.PI / 2)
        .translate(0.5, 0, 0),
      a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i),
        k =
          p.r *
          (0.62 + x * 0.55 + smooth(0.86, 1, x) * 0.5) *
          (1 + 0.08 * Math.sin(x * 23 + a.getY(i) * 3));
      a.setY(i, a.getY(i) * k);
      a.setZ(i, a.getZ(i) * k);
    }
    const len = Math.abs(p.motion.a[0]);
    return {
      fall: [
        wet(
          g,
          (x) => [0.45 + x * 0.35, 1 - 0.75 * smooth(0.88, 1, x), 0],
          (x, y, z, u, v) => [v * 2.2, x * len],
        ),
        wet(
          new THREE.CircleGeometry(p.r * 1.05, 12)
            .rotateY(Math.PI / 2)
            .translate(0.94, 0, 0),
          () => [1, 0.8, 0],
          (x, y, z) => [z, y],
        ),
      ],
    };
  },
};
export const tideMover = (p, s, r) =>
  Object.entries(MOVING[p.mat](p, s, r)).map(([mat, gs]) => ({
    mat,
    g: flat(gs),
  }));
// Stretches a jet from its nozzle to where the physics has its tip.
export function squirt(p, m) {
  const a = p.motion.a[0],
    e = Math.max(0.03, (m.elements[12] - p.p[0]) / a),
    w = Math.min(1, 0.25 + e * 1.4);
  m.makeScale(a * e, w, a < 0 ? -w : w).setPosition(
    p.p[0] + a / 2,
    p.p[1],
    p.p[2],
  );
}
// What a moving part stands on, hangs from or comes out of.
export function tideStand(p, put, course) {
  const [x, y, z] = p.p,
    steel = (g) => put("paint", g);
  if (p.mat === "geyser") {
    const low = y - p.motion.a[1] - 0.62;
    plate(put, tube(0.62, 0.5, FRAME, 18, 0.78).translate(x, low - 0.25, z));
    steel(tube(0.68, 0.08, SAFE, 18).translate(x, low, z));
    plate(put, tube(0.3, low + 2.6, PIPE, 12).translate(x, low / 2 - 1.8, z));
    for (const a of [0.5, 2.6, 4.7])
      steel(
        bar(
          [x + Math.cos(a) * 0.6, low - 0.4, z + Math.sin(a) * 0.6],
          [x + Math.cos(a) * 1.3, -2, z + Math.sin(a) * 1.3],
          0.06,
          ZINC,
        ),
      );
  } else if (p.mat === "drum") {
    for (const e of [-1, 1]) {
      const q = x + e * (p.h / 2 + 0.62);
      for (const d of [-1, 1])
        steel(bar([q, y, z], [q, -2.6, z + d * 2.3], 0.13, ZINC, 6));
      for (let t = y - 1.6; t > 0.5; t -= 2.6) {
        const w = ((y - t) / (y + 2.6)) * 2.3;
        steel(bar([q, t, z - w], [q, t, z + w], 0.06, ZINC));
      }
      steel(along(tube(0.3, 0.3, DARK), "x").translate(q, y, z));
      steel(box(0.5, 0.5, 0.7, SAFE, q, y - 0.25, z));
    }
  } else if (p.mat === "dock") {
    const e = Math.sign(x),
      q = x + e * (p.s[0] + 0.24),
      top = p.motion.stop + 0.75;
    for (const d of [-0.85, 0.85]) {
      steel(tube(0.13, top + 3, ZINC, 10).translate(q, (top - 3) / 2, z + d));
      steel(tube(0.17, 0.14, SAFE, 10).translate(q, top, z + d));
      // The cradle it rests on until the water comes.
      steel(
        box(p.s[0] * 2 + 0.3, 0.16, 0.14, DARK, x + e * 0.15, y - 0.46, z + d),
      );
      steel(
        bar([q, y - 2.1, z + d], [x - e * 0.9, y - 0.5, z + d], 0.05, DARK),
      );
    }
    for (let t = y - 1; t > 0.8; t -= 3.4)
      steel(bar([q, t, z - 0.85], [q, t - 1.6, z + 0.85], 0.04, ZINC));
  } else if (p.mat === "jet") {
    const e = Math.sign(x),
      mouth = x + p.motion.a[0] / 2,
      wall = e * course.tide.x,
      mid = (mouth + wall) / 2;
    plate(
      put,
      along(tube(0.4, Math.abs(wall - mouth), PIPE, 16), "x").translate(
        mid,
        y,
        z,
      ),
    );
    for (const q of [mouth + e * 0.1, mid, wall - e * 0.1])
      steel(
        along(tube(0.5, 0.13, q === mid ? 0x8b969b : SAFE, 16), "x").translate(
          q,
          y,
          z,
        ),
      );
    for (const d of [-1, 1])
      steel(
        bar([mid, y - 0.2, z], [wall - e * 0.1, y - 2.2, z + d], 0.06, ZINC),
      );
    put(
      "print",
      decal("stripe", 1.1, 0.3, [160, 8, 120, 56]).translate(mid, y, z + 0.52),
    );
    steel(box(1.2, 0.4, 0.06, DARK, mid, y, z + 0.47));
  }
}

// ---- the tank ---------------------------------------------------------------
export class Tank {
  constructor(course, tier, put, mats) {
    const { x: X, z0, z1, top } = (this.tide = course.tide),
      H = (this.rim = top + 0.9),
      L = z0 - z1,
      mid = (z0 + z1) / 2,
      low = !tier.shadow,
      steel = (g) => put("paint", g),
      group = (this.group = new THREE.Group()),
      add = (g, m, order = 0) => {
        const o = new THREE.Mesh(g, m);
        o.renderOrder = order;
        this.owned.push(g);
        group.add(o);
        return o;
      };
    this.owned = [];
    this.print = mats.print = printMaterial(tier, top);
    this.owned.push(mats.print, mats.print.map);
    const n = Math.round(L / 7.7),
      Z = (i) => z0 - (i / n) * L,
      floor = (z) => {
        let y = 2.4;
        for (const c of course.checkpoints) if (c.p[2] > z - 5) y = c.p[1];
        return y;
      };
    this.frame(steel, put, { X, H, L, mid, n, Z, z0, z1, low });
    // Decks stand on towers in here, not on piles.
    for (const p of course.parts)
      if (p.mat === "deck" && !p.motion) {
        const [a, , b] = p.s;
        tower(
          put,
          p.p[0] - a + 0.35,
          p.p[0] + a - 0.35,
          p.p[2] - b + 0.35,
          p.p[2] + b - 0.35,
          p.p[1] - 0.2,
        );
      }
    // The stands float on barges, on something sturdier than the thin legs that
    // world.js gives them.
    const E = course.endZ;
    for (const [x, z, a, b, y] of [
      [16.9, -5, 2, 8.8, 1.4],
      ...course.checkpoints
        .slice(1)
        .map((c) => [16.9, c.p[2], 2, 5.3, c.p[1] - 1]),
      [17.9, E + 8, 2, 8.8, course.topY - 1],
      [0, E - 12.9, 9.8, 2, course.topY - 1],
    ])
      for (const s of x ? [-1, 1] : [1]) {
        const o = x * s,
          w = a * 2 + 1.8,
          d = b * 2 + 1.8;
        plate(put, box(w, 0.7, d, 0x5d6b72, o, 0.2, z));
        steel(box(w + 0.04, 0.12, d + 0.04, SAFE, o, 0.42, z));
        for (const u of [-a, a])
          for (const v of [-b, b]) {
            plate(put, box(0.24, y, 0.24, FRAME, o + u, y / 2, z + v));
            // Braces along the long side.
            const mid = a > b ? [o, y, z + v] : [o + u, y, z];
            steel(bar([o + u, 0.5, z + v], mid, 0.06, FRAME));
          }
      }
    const hill = course.parts.filter((p) => p.mat === "cargo"),
      lo = Math.min(...hill.map((p) => p.p[2] - p.s[2])),
      hi = Math.max(...hill.map((p) => p.p[2] + p.s[2])),
      wide = Math.max(...hill.map((p) => p.p[0] + p.s[0])),
      foot = 2.4 - 0.5;
    plate(
      put,
      box(
        wide * 2 + 0.3,
        0.16,
        hi - lo + 0.1,
        ZINC,
        0,
        foot - 0.08,
        (lo + hi) / 2,
      ),
    );
    tower(put, -wide + 0.2, wide - 0.2, lo + 0.2, hi - 0.2, foot - 0.12);

    // Pumps, their pipes, and what comes out of them.
    const busy = course.parts.filter((p) => p.mat === "jet").map((p) => p.p),
      inlets = [
        [-4.4, z0 - 0.95, 7.6, 0.4],
        [4.4, z0 - 0.95, 7.6, 0.4],
      ],
      gauges = [];
    let side = course.seed % 2 ? 1 : -1;
    for (let i = 1; i < n - 1; i += 2) {
      const z = (Z(i) + Z(i + 1)) / 2;
      for (const s of [side, -side])
        if (!busy.some((q) => q[0] * s > 0 && Math.abs(q[2] - z) < 2)) {
          const y = Math.min(H - 1.6, floor(z) + 4.6);
          pump(put, s, z, y, X);
          inlets.push([s * (X - 1.1), z, y - 0.95, 0.4]);
          break;
        }
      gauges.push([-side, Z(i + 1)]);
      side = -side;
    }
    for (const s of [-1, 1]) backPump(put, s * 4.4, z0, 8);
    for (const [x, z, y, r] of inlets)
      put("fall", stream(r, y + 0.6, 0.2, true).translate(x, y, z));

    // Everything that rides on the surface.
    const ride = (this.ride = new THREE.Group());
    group.add(ride);
    this.sea = add(
      new THREE.PlaneGeometry(X * 2, L)
        .rotateX(-Math.PI / 2)
        .translate(0, 0, mid),
      (this.water = waterMaterial(0x17575f)),
      1.5,
    );
    this.owned.push(this.water);
    ride.add(this.sea);
    const foam = add(foamShape(inlets, X, z0, z1), mats.foam, 6);
    foam.position.y = 0.03;
    ride.add(foam);
    const marks = [];
    for (const [s, z] of gauges) {
      const x = s * (X - 0.85);
      for (const e of [0, 1])
        put(
          "print",
          decal("gauge", 1.5, H, [0, 2048 - H * 100, 150, H * 100])
            .rotateY(e * Math.PI)
            .translate(x, H / 2, z + 0.42 - e * 0.1),
        );
      steel(box(1.62, H + 0.1, 0.08, DARK, x, H / 2, z + 0.37));
      for (const e of [-1, 1])
        steel(box(0.08, H + 0.1, 0.16, SAFE, x + e * 0.8, H / 2, z + 0.42));
      const o = x - s * 0.55;
      steel(bar([o, -1, z + 0.8], [o, H, z + 0.8], 0.02, ZINC, 4));
      marks.push(
        tube(0.3, 0.34, RED, 18).translate(o, 0.1, z + 0.8),
        tube(0.31, 0.1, WHITE, 18).translate(o, 0.1, z + 0.8),
        tube(0.05, 0.5, DARK, 8).translate(o, 0.45, z + 0.8),
      );
    }
    ride.add(add(flat(marks), mats.pad));

    // The body of water, seen from outside, and the panes in front of it.
    this.body = add(shell(X, z0, z1, 1), mats.body, 7);
    if (!low) add(shell(X + 0.02, z0 + 0.02, z1 - 0.02, H), mats.glass, 8);
    const drops = new THREE.Points(
      sprayShape(inlets, course, low ? 26 : 60),
      sprayMaterial(course.night ? 0.42 : 1),
    );
    drops.renderOrder = 9;
    drops.onBeforeRender = (renderer) =>
      (drops.material.uniforms.uH.value =
        renderer.getDrawingBufferSize(SIZE).y / 2);
    this.owned.push(drops.geometry, drops.material);
    group.add(drops);
    this.lamps(n, Z, X, H, add);
    group.traverse((o) => (o.frustumCulled = false));
  }
  frame(steel, put, { X, H, L, mid, n, Z, z0, z1, low }) {
    const tall = H + 2.6,
      level = tall / 2 - 2.6,
      big = (g) => plate(put, g);
    for (let i = 0; i <= n; i++)
      for (const s of [-1, 1]) {
        const x = s * (X + 0.36);
        for (const e of [-1, 1])
          big(box(0.07, tall, 0.4, FRAME, x + e * 0.22, level, Z(i)));
        big(box(0.4, tall, 0.07, FRAME, x, level, Z(i)));
        big(box(0.9, 0.16, 0.8, DARK, x, 0.32, Z(i)));
        // The walkway along the brim rests on brackets.
        steel(
          bar(
            [x + s * 0.2, H - 1.3, Z(i)],
            [x + s * 1.25, H - 0.05, Z(i)],
            0.06,
            FRAME,
          ),
        );
        if (i < n) {
          const z = (Z(i) + Z(i + 1)) / 2;
          steel(box(0.03, H, 0.06, EDGE, s * X, H / 2, z));
          if (i % 3 === 1)
            for (const [a, b] of [
              [0.5, H * 0.52],
              [H * 0.52, H - 0.5],
            ])
              for (const [c, d] of [
                [a, b],
                [b, a],
              ])
                steel(bar([x, c, Z(i)], [x, d, Z(i + 1)], 0.05, FRAME));
        }
      }
    // Water presses hardest at the bottom, so the ribs are closer down there.
    for (const s of [-1, 1]) {
      for (const y of [1.3, 3.7, 7, 11.2, 15.4])
        big(box(0.15, 0.22, L, FRAME, s * (X + 0.12), y, mid));
      big(box(0.42, 0.34, L + 0.9, FRAME, s * (X + 0.2), H - 0.17, mid));
      steel(box(0.14, 0.07, L, EDGE, s * X, H + 0.03, mid));
      big(box(0.9, 3.2, L + 0.9, DARK, s * (X + 0.36), -1.35, mid));
      big(box(1.15, 0.06, L, ZINC, s * (X + 1), H + 0.03, mid));
      for (const y of [0.55, 1.08])
        steel(box(0.05, 0.05, L, SAFE, s * (X + 1.52), H + y, mid));
      for (let i = 0; i <= n * 2; i++)
        steel(
          box(
            0.05,
            1.08,
            0.05,
            SAFE,
            s * (X + 1.52),
            H + 0.54,
            z0 - (i / n / 2) * L,
          ),
        );
      for (let i = 0; i < n; i++)
        put(
          "print",
          decal("stripe", L / n, 0.32)
            .rotateY((-s * Math.PI) / 2)
            .translate(s * (X - 0.02), H - 0.19, (Z(i) + Z(i + 1)) / 2),
        );
    }
    // The two short walls. The far one ends below the finish deck, and the near
    // one stays open in the middle for the camera that flies in.
    for (const [z, s, h, xs, ys] of [
      [z0, 1, H, [-6.3, 6.3], [1.3, 3.7, 13.4]],
      [z1, -1, H - 1.4, [-4.6, 0, 4.6], [1.3, 3.7, 7, 11.2, 15.4]],
    ]) {
      for (const x of xs) {
        for (const e of [-1, 1])
          big(
            box(
              0.4,
              h + 2.6,
              0.07,
              FRAME,
              x,
              h / 2 - 1.3,
              z + s * (0.36 + e * 0.22),
            ),
          );
        big(box(0.07, h + 2.6, 0.4, FRAME, x, h / 2 - 1.3, z + s * 0.36));
      }
      for (const y of ys)
        big(box(X * 2, 0.22, 0.15, FRAME, 0, y, z + s * 0.12));
      big(box(X * 2 + 1.1, 3.2, 0.9, DARK, 0, -1.35, z + s * 0.36));
    }
    big(box(X * 2 + 0.6, 0.34, 0.42, FRAME, 0, H - 0.17, z0 + 0.2));
    steel(box(X * 2, 0.07, 0.14, EDGE, 0, H + 0.03, z0));
    // Rigging over the first half, high above everyone's head.
    for (const i of [3, 6]) {
      const y = H + 0.62,
        z = Z(i);
      for (const g of truss([-X - 0.4, y, z], [X + 0.4, y, z], 0.62, 0.05))
        steel(tint(g, WHITE));
      for (const x of [-6.2, -2.1, 2.1, 6.2]) {
        steel(tube(0.24, 0.5, DARK, 12, 0.34).translate(x, y - 0.72, z));
        steel(box(0.08, 0.3, 0.08, DARK, x, y - 0.4, z));
      }
    }
    put("print", decal("title", 9, 1.83).translate(0, H - 1.5, Z(3) + 0.1));
    steel(box(9.2, 2, 0.1, DARK, 0, H - 1.5, Z(3) + 0.03));
    for (const x of [-4, 4])
      steel(box(0.06, 0.9, 0.06, ZINC, x, H - 0.1, Z(3)));
  }
  // Amber beacons along the brim: one flash runs down the tank, faster and
  // faster as the water comes up.
  lamps(n, Z, X, H, add) {
    const at = [];
    for (let i = 0; i <= n; i++)
      for (const s of [-1, 1]) at.push([s * (X + 0.36), H + 0.02, Z(i), i]);
    const g = new THREE.SphereGeometry(0.17, 8, 3, 0, 6.2832, 0, 1.5708),
      m = new THREE.MeshBasicMaterial(),
      o = (this.beacon = new THREE.InstancedMesh(g, m, at.length)),
      M = new THREE.Matrix4();
    this.at = at;
    this.owned.push(g, m, o);
    at.forEach((q, i) =>
      o.setMatrixAt(i, M.makeScale(1, 1.5, 1).setPosition(q[0], q[1], q[2])),
    );
    this.group.add(o);
  }
  update(tick) {
    const t = tick / TICK,
      y = tideAt(this.tide, t),
      k = y / this.tide.top;
    uT.value = t;
    uY.value = y;
    this.ride.position.y = y;
    this.sea.visible = this.body.visible = y > 0.02;
    this.body.scale.y = Math.max(0.01, y);
    this.at.forEach((q, i) => {
      const f = t > 0 ? (t * (0.9 + (k > 0.7 ? 0.9 : 0)) + q[3] * 0.13) % 1 : 1;
      GLOW.setRGB(...(f < 0.3 ? [3.4, 1.5, 0.16] : [0.34, 0.13, 0.02]));
      this.beacon.setColorAt(i, GLOW);
    });
    this.beacon.instanceColor.needsUpdate = true;
  }
}
const GLOW = new THREE.Color(),
  SIZE = new THREE.Vector2();
// The pump outside, its riser, and the spout that reaches in over the water.
function pump(put, s, z, y, X) {
  const steel = (g) => put("paint", g),
    big = (g) => plate(put, g),
    P = PIPE,
    out = X + 1.15,
    elbow = (cx, cy, a) =>
      big(
        tint(new THREE.TorusGeometry(0.55, 0.36, 10, 7, Math.PI / 2), P)
          .rotateZ(a)
          .rotateY(s < 0 ? Math.PI : 0)
          .translate(s * cx, cy, z),
      );
  big(tube(0.36, y - 1.35, P, 14).translate(s * out, (y - 0.55 + 0.8) / 2, z));
  elbow(out - 0.55, y - 0.55, 0);
  const a = out - 0.55,
    b = X - 0.55;
  big(along(tube(0.36, a - b, P, 14), "x").translate((s * (a + b)) / 2, y, z));
  elbow(b, y - 0.55, Math.PI / 2);
  big(tube(0.36, 0.3, P, 14).translate(s * (b - 0.55), y - 0.7, z));
  steel(tube(0.45, 0.1, SAFE, 16).translate(s * (b - 0.55), y - 0.86, z));
  for (const x of [X - 0.08, X + 0.62])
    steel(along(tube(0.48, 0.09, 0x8b969b, 16), "x").translate(s * x, y, z));
  // The machine itself floats beside the tank.
  big(
    tint(new RoundedBoxGeometry(2.1, 1.5, 2.3, 2, 0.1), 0x3d6474).translate(
      s * (X + 2.7),
      1.3,
      z,
    ),
  );
  steel(
    along(tube(0.44, 1.2, DARK, 16), "z").translate(
      s * (X + 2.7),
      1.3,
      z + 1.6,
    ),
  );
  big(box(3.4, 0.4, 4.6, SAFE, s * (X + 2.7), 0.3, z + 0.3));
  big(along(tube(0.36, 0.9, P, 14), "x").translate(s * (X + 1.4), 0.95, z));
  put(
    "print",
    decal("pump", 1.5, 0.56).translate(s * (X + 2.7), 1.62, z + 1.17),
  );
}
// Two more hang over the wall behind the start.
function backPump(put, x, z0, y) {
  const steel = (g) => put("paint", g),
    big = (g) => plate(put, g),
    P = PIPE;
  big(tube(0.46, y + 1.4, P, 16).translate(x, (y - 1.4) / 2 - 0.3, z0 + 1.25));
  for (const [z, a] of [
    [z0 + 0.62, 0],
    [z0 - 0.32, Math.PI / 2],
  ])
    big(
      tint(new THREE.TorusGeometry(0.63, 0.46, 10, 7, Math.PI / 2), P)
        .rotateZ(a)
        .rotateY(-Math.PI / 2)
        .translate(x, y - 0.3, z),
    );
  big(along(tube(0.46, 1, P, 16), "z").translate(x, y + 0.33, z0 + 0.15));
  steel(tube(0.56, 0.12, SAFE, 18).translate(x, y - 0.4, z0 - 0.95));
}
// Four walls without floor or lid, normals outwards.
function shell(X, z0, z1, h) {
  const L = z0 - z1,
    mid = (z0 + z1) / 2,
    wall = (w, a, x, z) =>
      new THREE.PlaneGeometry(w, h).rotateY(a).translate(x, h / 2, z);
  return flat([
    wall(L, Math.PI / 2, X, mid),
    wall(L, -Math.PI / 2, -X, mid),
    wall(X * 2, 0, 0, z0),
    wall(X * 2, Math.PI, 0, z1),
  ]);
}
// Discs of foam where the pipes pour in, and a white line along the walls.
function foamShape(inlets, X, z0, z1) {
  const pos = [],
    col = [],
    mid = [],
    ix = [],
    vertex = (x, z, k, c) => {
      pos.push(x, 0, z);
      col.push(k, 1, 0);
      mid.push(...c);
      return pos.length / 3 - 1;
    };
  for (const [x, z, , r] of inlets) {
    const o = [x, z, 1],
      c = vertex(x, z, 1, o);
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * 6.2832,
        ring = (q, k) =>
          vertex(
            Math.max(-X, Math.min(X, x + Math.cos(a) * q)),
            Math.max(z1, Math.min(z0, z + Math.sin(a) * q)),
            k,
            o,
          ),
        e = ring(r * 3, 0.72),
        f = ring(r * 8.5, 0);
      if (i) ix.push(c, e, e - 2, e - 2, e, f, e - 2, f, f - 2);
    }
  }
  const strip = (x0, za, x1, zb, dx, dz) => {
    const o = [0, 0, 0],
      a = vertex(x0, za, 0.62, o);
    vertex(x1, zb, 0.62, o);
    vertex(x0 + dx, za + dz, 0, o);
    vertex(x1 + dx, zb + dz, 0, o);
    ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  };
  strip(-X, z1, -X, z0, 0.9, 0);
  strip(X, z0, X, z1, -0.9, 0);
  strip(-X, z0, X, z0, 0, -0.9);
  strip(X, z1, -X, z1, 0, 0.9);
  const g = new THREE.BufferGeometry(),
    set = (k, a, n) =>
      g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  set("position", pos, 3);
  set(
    "normal",
    pos.map((v, i) => (i % 3 === 1 ? 1 : 0)),
    3,
  );
  set("uv", new Array((pos.length / 3) * 2).fill(0), 2);
  set("color", col, 3);
  set("aC", mid, 3);
  g.setIndex(ix);
  return g;
}
// Drops thrown up wherever water lands: x, height, z, spread.
function sprayShape(inlets, course, n) {
  const at = inlets.map(([x, z, , r]) => [x, -9, z, r * 2]);
  for (const p of course.parts)
    if (p.mat === "grate")
      for (const x of [-0.36, -0.12, 0.12, 0.36])
        at.push([x * p.s[0] * 2, p.p[1] + 0.1, p.p[2], p.s[0] * 0.22]);
  const r = rng(3),
    a = [],
    b = [];
  for (const q of at)
    for (let i = 0; i < n; i++) {
      a.push(...q);
      b.push(r(), r(), r());
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      a.filter((v, i) => i % 4 < 3),
      3,
    ),
  );
  g.setAttribute("aR", new THREE.Float32BufferAttribute(b, 3));
  g.setAttribute(
    "aW",
    new THREE.Float32BufferAttribute(
      a.filter((v, i) => i % 4 === 3),
      1,
    ),
  );
  return g;
}
function sprayMaterial(dim) {
  return new THREE.ShaderMaterial({
    uniforms: { uT, uY, uH: { value: 400 }, uDim: { value: dim } },
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec3 aR;attribute float aW;uniform float uT,uY,uH;varying float vA;
      void main(){
        float life=.5+.45*aR.x,k=fract(uT/life+aR.y),t=k*life,a=aR.z*6.2832+floor(uT/life+aR.y)*2.4;
        vec3 p=vec3(position.x,max(position.y,uY),position.z);
        p.xz+=vec2(cos(a),sin(a))*aW*(.35+aR.x*.6+t*(.6+aR.y));
        p.y+=(1.6+3.2*aR.y*aR.x)*t-6.5*t*t+.05;
        vA=smoothstep(0.,.12,k)*(1.-k)*step(0.,uT);
        vec4 m=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*m;
        gl_PointSize=min(90.,(.1+.42*aR.z*k)*projectionMatrix[1][1]*uH/max(.3,-m.z));
      }`,
    fragmentShader: `uniform float uDim;varying float vA;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(vec3(.88,.95,.97)*uDim,vA*.55*smoothstep(1.,.2,d));
        if(gl_FragColor.a<.01)discard;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
