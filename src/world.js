import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { environment, texture } from "./assets.js";
import { rng } from "../shared/courses.js";
import { bunting } from "./bunting.js";
import { Air, HAZE, foggy, shine } from "./air.js";

const SKY = {
  lakeside: {
    water: 0x123c40,
    fog: 0xb9cfdd,
    sun: 0xfff0d8,
    power: 4.4,
    env: 1.25,
    exposure: 1.28,
    az: 0.75,
  },
  lakeside_sunrise: {
    water: 0x1b3436,
    fog: 0xe0c39a,
    sun: 0xffc98a,
    power: 4.6,
    env: 1.6,
    exposure: 1.55,
    az: 2.5,
  },
  shudu_lake: {
    water: 0x223437,
    fog: 0xc3cbd0,
    sun: 0xeaf0f7,
    power: 2.4,
    env: 1.45,
    exposure: 1.3,
    az: 0.9,
  },
  montorfano: {
    water: 0x12363d,
    fog: 0xc6d3dd,
    sun: 0xffe9c8,
    power: 3.7,
    env: 1.15,
    exposure: 1,
    az: 0.6,
  },
};
// The same four skies in other light: what makes one lake feel like many. Only
// in clear weather.
const MOOD = {
  logdrive: { sun: 0xffe2b0, fog: 0xc9d8cf },
  barrels: { water: 0x0d6670, fog: 0xc4e4e6, sun: 0xfff3d6, power: 4.8 },
  broadside: { fog: 0xb9c4cc, sun: 0xfff0dc, power: 3.2 },
  wrecking: { sun: 0xffdca6, fog: 0xd9c7a6, power: 3.6, near: 28, far: 360 },
  slick: { sun: 0xffc089, fog: 0xe6bc98, power: 4.2, exposure: 1.12 },
  springs: { water: 0x14607c, fog: 0xc2dcef, power: 4.8 },
  punch: { sun: 0xf3ecff, fog: 0xc9c6dc, power: 3.2 },
  fallthrough: { sun: 0xffe3dc, fog: 0xdfc9d9, near: 30, far: 380 },
  crossfire: { sun: 0xffd9a8, fog: 0xcdbfac, power: 3.4, near: 22, far: 300 },
  eggrun: { sun: 0xffedc0, fog: 0xd6e2c2, water: 0x1a5a58 },
  hightide: { water: 0x0f5663, fog: 0xb4d6e2, power: 4.2, exposure: 1.1 },
  lilypads: { water: 0x14605a, fog: 0xc2dfd4, power: 4.4 },
  hedgerow: { sun: 0xfff2cf, fog: 0xcfe0c0, power: 4.6 },
  topshelf: { sun: 0xffd9b0, fog: 0xe6d3bd, power: 4.2 },
  tubrun: { sun: 0xffc48a, fog: 0xe9bf9a, water: 0x1a5870, power: 4.4 },
  bigblow: { fog: 0xc3d3dc, power: 4.2, exposure: 1.08 },
  crown: { sun: 0xffd9a0, fog: 0xe2cfb2, power: 4.2, exposure: 1.1 },
  bombtag: { sun: 0xfff0d0, fog: 0xc6dbe2, power: 4.5 },
  tug: { sun: 0xffe4c4, fog: 0xc8ccd0, power: 3.2 },
  fair: {},
  snow: {
    water: 0x2a5f74,
    fog: 0xd7e4ee,
    sun: 0xfff1dc,
    power: 3.9,
    near: 30,
    far: 300,
    exposure: 0.98,
  },
  desert: {
    water: 0x1c7f86,
    fog: 0xf0cfa0,
    sun: 0xffdca6,
    power: 4.9,
    near: 34,
    far: 340,
    exposure: 1.32,
  },
  statue: { sun: 0xffe0b0, fog: 0xe6d6b8, water: 0x1a5a58, power: 4.5 },
  pakdam: { sun: 0xffedc8, fog: 0xc9dde2, power: 4.6 },
  kabaddi: { sun: 0xffd39a, fog: 0xe6cda4, power: 4.4, exposure: 1.12 },
  rumble: { sun: 0xffd08a, fog: 0xe8cfa6, power: 4.4, exposure: 1.1 },
  gallery: { sun: 0xfff0d2, fog: 0xc8dfe6, power: 4.4 },
  memory: { sun: 0xf3ecff, fog: 0xc3d0e6, power: 4.0 },
  lattu: { sun: 0xffdca8, fog: 0xe2cfb2, power: 4.3, exposure: 1.08 },
  kursi: { sun: 0xfff0d0, fog: 0xd2dce0, power: 4.4 },
  riot: { sun: 0xffe6c0, fog: 0xe9d6c6, power: 4.4, exposure: 1.08 },
  longhaul: { sun: 0xffd49c, fog: 0xe4cda8, power: 4.4, exposure: 1.1 },
};
// Rain, night and storm bring their own sky and light to any course. `bank` is
// the shore mirrored in the lake; `trees` and `crowd` tint what is unlit.
const V = new THREE.Vector3();
const WEATHER = {
  rain: {
    pano: "overcast_soil_puresky",
    level: 0.85,
    tint: 0xeef3f6,
    haze: 0.95,
    fog: 0x9da8ac,
    near: 12,
    far: 250,
    water: 0x27332f,
    bank: 0x3b4844,
    sun: 0xe8eef2,
    power: 1.9,
    high: 1.05,
    shade: 0.6,
    fill: 4.6,
    env: 0.62,
    soft: 0.42,
    exposure: 1.18,
    trees: 0xa9b6b0,
    crowd: 0xc6ced3,
  },
  night: {
    pano: "qwantani_moonrise_puresky",
    level: 0.05,
    tint: 0x8fb0e6,
    haze: 0.6,
    fog: 0x18273e,
    near: 24,
    far: 280,
    water: 0x03070b,
    bank: 0x04070a,
    sun: 0xe3edff,
    power: 5.2,
    high: 0.95,
    shade: 0.85,
    fill: 2,
    sky: 0x7f9fd6,
    ground: 0x2a3038,
    env: 0.16,
    exposure: 1.2,
    moon: 2.75,
    stars: 1,
    trees: 0x33445a,
    crowd: 0x2a3342,
  },
  storm: {
    pano: "overcast_soil_puresky",
    level: 0.03,
    tint: 0x9db8d8,
    haze: 0.9,
    fog: 0x18212a,
    near: 30,
    far: 260,
    water: 0x060b0f,
    bank: 0x070b0d,
    sun: 0xdde8f6,
    power: 5.7,
    high: 0.95,
    shade: 0.8,
    fill: 2.2,
    sky: 0x8fa6bf,
    ground: 0x2a2f34,
    env: 0.13,
    exposure: 1.17,
    trees: 0x35424d,
    crowd: 0x323b43,
  },
};
// The weather of the course that is being built, for materials made meanwhile.
const now = { kind: "clear", wet: false, night: false };
// Night light seen from above: rgb is how strongly the floodlights reach a
// spot, alpha marks the lamps themselves so wet decks can mirror them. One
// lookup lights any number of lamps.
export const uLamps = { value: null },
  uLampBox = { value: new THREE.Vector4(0, 0, 1, 1) },
  // Distant lightning: direction, and how bright it is right now.
  uFlash = { value: new THREE.Vector4(0, 0.3, -1, 0) };
export const LAMPS = `uniform sampler2D uLamps;uniform vec4 uLampBox;
vec3 lamps(vec3 w){return texture2D(uLamps,(w.xz-uLampBox.xy)*uLampBox.zw).rgb*2.;}`;
// value noise ---------------------------------------------------------------
function noise2(seed) {
  const h = (x, y) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const f = (x, y) => {
    const X = Math.floor(x),
      Y = Math.floor(y);
    let u = x - X,
      v = y - Y;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    return (
      (h(X, Y) * (1 - u) + h(X + 1, Y) * u) * (1 - v) +
      (h(X, Y + 1) * (1 - u) + h(X + 1, Y + 1) * u) * v
    );
  };
  return (x, y, oct = 4) => {
    let s = 0,
      a = 0.5,
      t = 0;
    for (let i = 0; i < oct; i++) {
      s += f(x, y) * a;
      t += a;
      a *= 0.5;
      x = x * 2.03 + 17;
      y = y * 2.03 + 9;
    }
    return s / t;
  };
}
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
let ripple, rings;
// Rings of falling drops: r says how deep inside its ring a texel is, gb point
// outward and a is the moment that drop falls.
export function ringMap() {
  if (rings) return rings;
  const N = 256,
    r = rng(11),
    d = new Uint8Array(N * N * 4),
    drops = [];
  for (let i = 0; i < 6000 && drops.length < 60; i++) {
    const o = [r() * N, r() * N, 8 + r() * r() * 17, r() * 255];
    if (
      drops.every(
        (q) =>
          Math.hypot(...[0, 1].map((k) => wrapped(o[k] - q[k], N))) >
          o[2] + q[2] + 1,
      )
    )
      drops.push(o);
  }
  for (const [x, y, s, at] of drops)
    for (let j = -Math.ceil(s); j <= s; j++)
      for (let i = -Math.ceil(s); i <= s; i++) {
        const l = Math.hypot(i, j);
        if (l > s) continue;
        const q =
          (((Math.round(y) + j + N) % N) * N + ((Math.round(x) + i + N) % N)) *
          4;
        d[q] = (1 - l / s) * 255;
        d[q + 1] = (i / (l || 1)) * 127 + 128;
        d[q + 2] = (j / (l || 1)) * 127 + 128;
        d[q + 3] = at;
      }
  rings = new THREE.DataTexture(d, N, N);
  rings.wrapS = rings.wrapT = THREE.RepeatWrapping;
  rings.generateMipmaps = true;
  rings.minFilter = THREE.LinearMipmapLinearFilter;
  rings.magFilter = THREE.LinearFilter;
  rings.needsUpdate = true;
  return rings;
}
const wrapped = (d, n) => d - Math.round(d / n) * n;
export const RINGS = `uniform sampler2D uRing;
vec3 ring(vec2 p,float t){vec4 q=texture2D(uRing,p);float f=fract(q.w+t);
float a=q.x*(1.-q.x)*4.*(1.-f)*sin(clamp((f-1.+q.x)*6.5,0.,2.)*3.14159);return vec3((q.yz*2.-1.)*a,a);}`;
export function rippleNormals() {
  if (ripple) return ripple;
  const N = 256,
    r = rng(5),
    waves = [],
    d = new Uint8Array(N * N * 4);
  for (let i = 0; i < 34; i++) {
    const k = 1 + Math.floor(r() * r() * 13),
      a = r() * 6.283;
    waves.push([
      Math.round(Math.cos(a) * k),
      Math.round(Math.sin(a) * k),
      r() * 6.283,
      1 / (k + 1.5),
    ]);
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let dx = 0,
        dy = 0;
      for (const [kx, ky, ph, amp] of waves) {
        const c = Math.cos(((kx * x + ky * y) / N) * 6.283 + ph) * amp;
        dx += c * kx;
        dy += c * ky;
      }
      const nx = -dx * 0.13,
        ny = -dy * 0.13,
        l = Math.hypot(nx, ny, 1),
        i = (y * N + x) * 4;
      d[i] = (nx / l) * 127 + 128;
      d[i + 1] = (ny / l) * 127 + 128;
      d[i + 2] = (1 / l) * 127 + 128;
      d[i + 3] = 255;
    }
  ripple = new THREE.DataTexture(d, N, N);
  ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping;
  ripple.generateMipmaps = true;
  ripple.minFilter = THREE.LinearMipmapLinearFilter;
  ripple.magFilter = THREE.LinearFilter;
  ripple.anisotropy = 8;
  ripple.needsUpdate = true;
  return ripple;
}
export const uTime = { value: 0 },
  uHype = { value: 0.3 };

// Diffuse-only shading for the light tiers: the image-based lighting lookup
// is the costliest part of a full-screen pixel on integrated GPUs.
const matte = (tier, p) => {
  if (tier.pbr) return new THREE.MeshStandardMaterial(p);
  const { roughness, metalness, ...rest } = p;
  return new THREE.MeshLambertMaterial(rest);
};
export function waterMaterial(color) {
  const { wet, night, kind } = now,
    { bank } = WEATHER[kind] || {};
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.13,
    metalness: 0.02,
    envMapIntensity: 0.8,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.uniforms.uRip = { value: rippleNormals() };
    s.uniforms.uBank = {
      value:
        bank !== undefined
          ? new THREE.Color(bank)
          : new THREE.Color(color).lerp(new THREE.Color(0x35502f), 0.45),
    };
    if (wet) s.uniforms.uRing = { value: ringMap() };
    shine(s.uniforms);
    if (night) Object.assign(s.uniforms, { uLamps, uLampBox });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW;")
      .replace(
        "#include <fog_vertex>",
        "#include <fog_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vW;uniform float uTime;uniform sampler2D uRip;uniform vec3 uBank;
        ${HAZE}
        ${wet ? RINGS : ""}${night ? LAMPS : ""}`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `float dist=length(vW-cameraPosition);
        vec2 a=texture2D(uRip,vW.xz*.11+vec2(uTime*.018,uTime*.026)).xy*2.-1.;
        vec2 b=texture2D(uRip,vW.zx*.31+vec2(-uTime*.05,uTime*.035)).xy*2.-1.;
        vec2 c=texture2D(uRip,vW.xz*.021-vec2(uTime*.006,uTime*.002)).xy*2.-1.;
        vec2 nn=(a*.4+b*.42+c*.22)*mix(.34,.1,smoothstep(8.,150.,dist));
        ${
          wet
            ? `vec3 r1=ring(vW.xz*.23,uTime*1.1),r2=ring(vW.zx*.33+.37,uTime*1.27+.5);
        float close=1.-smoothstep(7.,30.,dist);
        nn=nn*.66+(r1.xy+r2.xy)*close*close*.55;`
            : ""
        }
        normal=normalize((viewMatrix*vec4(normalize(vec3(nn.x,1.,nn.y)),0.)).xyz);
        float crest=smoothstep(.55,1.1,length(a+b));
        diffuseColor.rgb+=vec3(.02,.05,.05)*crest${night ? "*.06" : wet ? "*.3" : ""};
        vec3 toCam=normalize(cameraPosition-vW);
        vec3 wN=normalize(vec3(nn.x,1.,nn.y));
        float up=reflect(-toCam,wN).y;
        // The lake sits in a valley: low rays meet forest, not bright sky.
        float bank=1.-smoothstep(.1,.34,up+(texture2D(uRip,vW.xz*.004).x-.5)*.16);
        float fres=.04+.96*pow(1.-clamp(dot(toCam,wN),0.,1.),5.);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `outgoingLight=mix(outgoingLight,uBank*(.55+.9*a.x*a.x)+totalEmissiveRadiance+reflectedLight.directSpecular,bank*clamp(fres*1.5+.35,0.,.93));
        ${wet && !night ? "outgoingLight+=vec3(.05,.058,.06)*(r1.z+r2.z)*close;" : ""}
        ${night ? `outgoingLight+=lamps(vW)*vec3(.006,.017,.021)*(.5+.5*smoothstep(-.7,.9,a.x+b.y)${wet ? "+3.*(r1.z+r2.z)*close" : ""});` : ""}
        #include <opaque_fragment>`,
      )
      .replace("#include <fog_fragment>", foggy("vW-cameraPosition"));
    // One lamp as bright as a sun would glitter like one: the lamps' own
    // reflections are drawn by weather.js instead.
    if (night)
      s.fragmentShader = s.fragmentShader.replace(
        "#include <aomap_fragment>",
        "#include <aomap_fragment>\nreflectedLight.directSpecular=vec3(0.);reflectedLight.directDiffuse*=lamps(vW);",
      );
  };
  // Others may wrap the shader hook for a pool of their own.
  m.customProgramCacheKey = () => kind + m.onBeforeCompile;
  m.userData.weather = kind;
  return m;
}
// Where a fragment of any built-in lit material is in the world.
export const PLACE =
  "vec3 at=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;";
function lampLit(m) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uLamps, uLampBox });
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\n" + LAMPS)
      .replace(
        "#include <aomap_fragment>",
        `#include <aomap_fragment>
        ${PLACE}vec3 lamp=lamps(at);reflectedLight.directDiffuse*=lamp;reflectedLight.directSpecular*=lamp;reflectedLight.indirectDiffuse*=.25+.6*lamp;`,
      );
  };
  m.customProgramCacheKey = () => "lamplit";
}
// Low cloud: in the rain the hilltops fade into the sky.
function mist(s, y, declare = "") {
  s.fragmentShader = s.fragmentShader
    .replace("#include <common>", "#include <common>\n" + declare)
    .replace(
      "#include <fog_fragment>",
      `#include <fog_fragment>
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(14.,62.,${y})*.9);`,
    );
}
function billboard(map, { frames = 0, rows = 1, cols = 4, snow = false } = {}) {
  const { wet, night, kind } = now,
    tint = WEATHER[kind]?.[frames ? "crowd" : "trees"] ?? 0xffffff;
  const m = new THREE.MeshBasicMaterial({
    map,
    alphaTest: 0.42,
    color: tint,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.uniforms.uHype = uHype;
    if (!wet) shine(s.uniforms);
    if (night) Object.assign(s.uniforms, { uLamps, uLampBox });
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec4 aInst;uniform float uTime;uniform float uHype;
        ${night ? LAMPS + "varying vec3 vLit;" : ""}${wet ? "varying float vMist;" : ""}`,
      )
      .replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>
        ${frames ? `float fr=floor(mod(uTime*(5.+aInst.y*3.)+aInst.z*8.,${(frames * 2 - 2).toFixed(1)}));fr=fr>${(frames - 1).toFixed(1)}?${(frames * 2 - 2).toFixed(1)}-fr:fr;vec2 cell=vec2(fr,aInst.x);` : "vec2 cell=vec2(aInst.x,0.);"}
        vMapUv=(cell+vec2(uv.x,uv.y))/vec2(${cols.toFixed(1)},${rows.toFixed(1)});`,
      )
      .replace(
        "#include <project_vertex>",
        `vec3 base=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        float sx=length(instanceMatrix[0].xyz),sy=length(instanceMatrix[1].xyz);
        vec3 f=cameraPosition-base;f.y=0.;f=normalize(f+vec3(1e-4));vec3 r=vec3(f.z,0.,-f.x);
        vec3 wp=base+r*position.x*sx+vec3(0.,position.y*sy,0.);
        ${frames ? "wp.y+=abs(sin(uTime*(6.+aInst.y*4.)+aInst.z*20.))*.16*uHype*aInst.w;" : "wp.x+=sin(uTime*.9+base.x)*position.y*position.y*sy*.012;"}
        ${night ? `vLit=lamps(base)*${frames ? "(.55+.45*uv.y)*vec3(.62,.66,.72)" : "vec3(.5,.54,.5)*(1.35-uv.y)"};` : ""}
        ${wet ? "vMist=wp.y;" : ""}
        vec4 mvPosition=viewMatrix*vec4(wp,1.);gl_Position=projectionMatrix*mvPosition;`,
      );
    s.fragmentShader = s.fragmentShader.replace(
      "#include <map_fragment>",
      `#include <map_fragment>\n diffuseColor.rgb*=${frames ? "1.3" : "vec3(2.5,2.35,1.7)"};
      ${snow ? "diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.7,.85,1.),vec3(.62,.72,.84),smoothstep(.05,.24,sampledDiffuseColor.g)*.8);" : ""}
      ${night ? "diffuseColor.rgb+=sampledDiffuseColor.rgb*vLit;" : ""}`,
    );
    if (night)
      s.fragmentShader = s.fragmentShader.replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vLit;",
      );
    if (wet) mist(s, "vMist", "varying float vMist;");
    else {
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWay;")
        .replace(
          "vec4 mvPosition=viewMatrix",
          "vWay=wp-cameraPosition;vec4 mvPosition=viewMatrix",
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vWay;" + HAZE,
        )
        .replace("#include <fog_fragment>", foggy("vWay"));
    }
  };
  m.customProgramCacheKey = () => `bb${frames}-${rows}-${cols}${kind}${snow}`;
  return m;
}
const quad = () => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
function sprites(map, list, opts) {
  const g = quad(),
    data = new Float32Array(list.length * 4),
    mesh = new THREE.InstancedMesh(g, billboard(map, opts), list.length),
    M = new THREE.Matrix4();
  list.forEach((o, i) => {
    M.makeScale(o.w, o.h, 1).setPosition(o.x, o.y, o.z);
    mesh.setMatrixAt(i, M);
    data.set(o.a, i * 4);
  });
  g.setAttribute("aInst", new THREE.InstancedBufferAttribute(data, 4));
  mesh.frustumCulled = false;
  mesh.renderOrder = opts.frames ? 1 : 4;
  return mesh;
}

// The panorama on a box at the far plane, drawn after hills and trees: only
// pixels that really show sky are shaded, and no cube map has to be kept.
function skyDome() {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      map: { value: null },
      uTint: { value: new THREE.Color() },
      uTurn: { value: 0 },
      uHaze: { value: 0 },
      uStars: { value: 0 },
      uFlash,
    },
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    fog: true,
    vertexShader:
      "varying vec3 d;void main(){d=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}",
    fragmentShader: `varying vec3 d;uniform sampler2D map;uniform vec3 uTint,fogColor;uniform float uTurn,uHaze,uStars;uniform vec4 uFlash;
    void main(){
      vec3 n=normalize(d);
      vec3 c=texture2D(map,vec2(atan(n.z,n.x)*.15915494+.5+uTurn,asin(clamp(n.y,-1.,1.))*.31830989+.5)).rgb;
      // Lightning far away lights the clouds around it from inside.
      float g=uFlash.w*pow(max(dot(n,uFlash.xyz),0.),5.);
      vec3 q=n*64.,i=floor(q);
      float h=fract(sin(dot(i,vec3(127.1,311.7,74.7)))*43758.5453);
      float star=uStars*smoothstep(.972,1.,h)*smoothstep(.17,.03,length(fract(q)-.5))*smoothstep(.1,.3,n.y);
      gl_FragColor=vec4(c*uTint+c*c*g*vec3(.5,.6,.85)+star*vec3(.4,.45,.55),1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,uHaze*smoothstep(.62,.2,n.y));
      gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
    }`,
  });
  const o = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m);
  o.frustumCulled = false;
  o.renderOrder = 6;
  return o;
}

// Grandstands as [x, z, turn, width]; the front row faces the course.
export function standPlan(course) {
  const stands = [];
  if (course.type === "football")
    // One long side stays open: that is where the camera is.
    stands.push(
      [-11.6, -16.4, 0, 22],
      [11.6, -16.4, 0, 22],
      [-26.6, -1, Math.PI / 2, 19],
      [26.6, -1, -Math.PI / 2, 19],
    );
  else if (course.arena)
    for (const a of course.id === "crossfire"
      ? [0.785, 2.356, 3.927, 5.498]
      : [0.4, 1.25, 2.1, 3.14, 4.18, 5.03, 5.88])
      stands.push([Math.sin(a) * 23, Math.cos(a) * 23, a + Math.PI, 13]);
  else {
    stands.push(
      [-15, -5, Math.PI / 2, 18],
      [15, -5, -Math.PI / 2, 18],
      [-16, course.endZ + 8, Math.PI / 2, 18],
      [16, course.endZ + 8, -Math.PI / 2, 18],
      [0, course.endZ - 11, 0, 20],
    );
    const free = (z) =>
      !course.props.some(
        (p) => p.model === "cannon" && Math.abs(p.p[2] - z) < 11,
      );
    for (const c of course.checkpoints.slice(1))
      if (free(c.p[2]))
        stands.push(
          [-15, c.p[2], Math.PI / 2, 11],
          [15, c.p[2], -Math.PI / 2, 11],
        );
  }
  return stands;
}

// Where the sun or moon stands in each panorama, measured on the originals.
// tools/smaller.py takes it out of the lighting files: the game has a light of
// its own for that.
const SUNS = {
  lakeside: [0.6289, 0.5553],
  lakeside_sunrise: [0.6289, 0.0951],
  montorfano: [0.6228, 0.316],
  overcast_soil_puresky: [-0.2025, 0.6075],
  qwantani_moonrise_puresky: [0.632, 0.2393],
  shudu_lake: [0.6412, 0.181],
};
export class Environment {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.group = null;
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.fill = new THREE.HemisphereLight(0xffffff, 0x8a7a62, 0);
    this.dome = skyDome();
    scene.add(this.sun, this.sun.target, this.fill, this.dome);
    this.air = new Air(scene, uTime);
    this.dir = new THREE.Vector3(0.5, 0.7, 0.5);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envs = new Map();
  }
  async sky(base, tier, az, kind = "clear", id = "") {
    const cfg = {
        ...SKY[base],
        ...(kind === "clear" ? MOOD[id] : WEATHER[kind]),
      },
      name = cfg.pano || base;
    if (az !== undefined) cfg.az = az;
    let e = this.envs.get(name);
    if (!e) {
      const [h, bg] = await Promise.all([
        environment(`sky/${name}${tier.pbr ? "" : ".small"}.hdr`),
        texture(`sky/${name}${tier.tex < 1024 ? ".small" : ""}.webp`, {
          repeat: false,
          max: tier.tex < 1024 ? 2048 : 4096,
          anisotropy: 1,
        }),
      ]);
      const [th, ph] = SUNS[name];
      h.mapping = THREE.EquirectangularReflectionMapping;
      h.needsUpdate = true;
      // It is always magnified, so mip levels would only waste memory.
      bg.wrapS = THREE.RepeatWrapping;
      bg.generateMipmaps = false;
      bg.minFilter = THREE.LinearFilter;
      const env = this.pmrem.fromEquirectangular(h).texture;
      h.dispose();
      e = { env, bg, th, ph };
      this.envs.set(name, e);
    }
    // Turn the panorama so the sun sits where the course wants it. Floodlights
    // shine from there too, but the moon then stands behind the hills ahead.
    const el = cfg.high || Math.max(0.42, e.ph),
      rot = Math.atan2(Math.cos(e.th), Math.sin(e.th)),
      turn = (cfg.moon ?? cfg.az) - rot,
      sky = this.dome.material.uniforms;
    // Skies of earlier rounds stay in main memory, not on the graphics chip.
    for (const q of this.envs.values()) if (q !== e) q.bg.dispose();
    sky.map.value = e.bg;
    sky.uTurn.value = turn / (2 * Math.PI);
    sky.uTint.value.set(cfg.tint ?? 0xffffff).multiplyScalar(cfg.level ?? 1);
    sky.uHaze.value = cfg.haze || 0;
    sky.uStars.value = cfg.stars || 0;
    this.scene.environment = e.env;
    this.scene.environmentIntensity = tier.pbr
      ? cfg.env
      : (cfg.soft ?? cfg.env);
    this.scene.environmentRotation.set(0, turn, 0);
    this.scene.fog = new THREE.Fog(cfg.fog, cfg.near || 42, cfg.far || 440);
    this.dir.set(
      Math.sin(cfg.az) * Math.cos(el),
      Math.sin(el),
      Math.cos(cfg.az) * Math.cos(el),
    );
    this.air.set(
      V.set(
        Math.sin(cfg.az) * Math.cos(e.ph),
        Math.sin(e.ph),
        Math.cos(cfg.az) * Math.cos(e.ph),
      ),
      cfg.sun,
      kind === "clear" && !cfg.moon,
      0,
    );
    this.sun.color.set(cfg.sun);
    this.sun.intensity = cfg.power;
    this.sun.shadow.intensity = cfg.shade ?? 0.86;
    // Matte materials ignore the environment map, so give them sky light.
    if (cfg.sky) this.fill.color.set(cfg.sky);
    else this.fill.color.set(cfg.fog).lerp(new THREE.Color(0x9fc4ee), 0.45);
    this.fill.groundColor.set(cfg.ground ?? 0x8a7a62);
    this.fill.intensity = cfg.sky
      ? cfg.fill
      : tier.pbr
        ? // A little light from the open sky, so that no shadow is a black hole.
          kind === "clear"
          ? 1
          : 0
        : (cfg.fill ?? cfg.env * 2.6);
    this.renderer.toneMappingExposure = cfg.exposure;
    return cfg;
  }
  shadows(size) {
    this.sun.castShadow = size > 0;
    if (!size) return;
    const c = this.sun.shadow.camera,
      R = 24;
    c.left = c.bottom = -R;
    c.right = c.top = R;
    c.near = 1;
    c.far = 130;
    c.updateProjectionMatrix();
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.texel = (R * 2) / size;
  }
  follow(p) {
    // Snap to shadow texels so edges do not crawl while running.
    const t = (this.texel || 0.05) * 8,
      x = Math.round(p.x / t) * t,
      y = Math.round(p.y / t) * t,
      z = Math.round(p.z / t) * t;
    this.sun.target.position.set(x, y, z - 6);
    this.sun.position
      .copy(this.sun.target.position)
      .addScaledVector(this.dir, 60);
  }
  async build(course, tier) {
    Object.assign(now, {
      kind: WEATHER[course.weather] ? course.weather : "clear",
      wet: !!course.wet,
      night: !!course.night,
    });
    const { kind, wet, night } = now;
    const cfg = await this.sky(course.sky, tier, course.az, kind, course.id);
    this.dispose();
    const g = (this.group = new THREE.Group()),
      T = { max: tier.tex };
    this.scene.add(g);
    this.air.birds.material.uniforms.uAt.value = course.arena
      ? 0
      : course.endZ * 0.45;
    const [grass, rock, sand, grassN, fir, oak, broad, crowd, steel] =
      await Promise.all([
        texture("tex/rocky_terrain_02_diff.webp", T),
        texture("tex/rock_face_diff.webp", T),
        texture("tex/forest_ground_04_diff.webp", T),
        texture("tex/rocky_terrain_02_nor.webp", { ...T, srgb: false }),
        texture("sprites/fir_sapling_medium.webp", { repeat: false }),
        texture("sprites/island_tree_02.webp", { repeat: false }),
        texture("sprites/jacaranda_tree.webp", { repeat: false }),
        texture("sprites/crowd.webp", { repeat: false }),
        texture("tex/blue_metal_plate_diff.webp", T),
      ]);
    const z0 = course.arena ? 110 : 90,
      z1 = course.arena ? -110 : course.endZ - 130,
      mid = (z0 + z1) / 2,
      r = rng(course.seed + 99);
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(1800, 1800).rotateX(-Math.PI / 2),
      waterMaterial(cfg.water),
    );
    water.position.z = mid;
    water.receiveShadow = true;
    g.add(water);
    // Shoreline ------------------------------------------------------------
    const n = noise2(course.seed & 0xffff);
    const inner = 34;
    const height = (x, z) => {
      // Signed distance to the shoreline: the whole course corridor stays wet.
      const sx = Math.abs(x) - inner,
        ez = course.arena
          ? Math.abs(z) - 45
          : Math.max(z - 28, course.endZ - 36 - z);
      const d =
        (sx > 0 && ez > 0 ? Math.hypot(sx, ez) : Math.max(sx, ez)) +
        (n(x * 0.035, z * 0.035, 3) - 0.5) * 20;
      const hill = smooth(2, 120, d);
      return (
        -2.5 +
        smooth(-4, 9, d) * 3.6 +
        hill * (18 + n(x * 0.012 + 40, z * 0.012, 5) * 62) +
        smooth(6, 30, d) * (n(x * 0.09, z * 0.09, 3) - 0.5) * 5
      );
    };
    const W = 460,
      D = z0 - z1 + 260,
      nx = Math.round(150 * tier.terrain),
      nz = Math.round((D / W) * 150 * tier.terrain);
    const tg = new THREE.PlaneGeometry(W, D, nx, nz)
        .rotateX(-Math.PI / 2)
        .translate(0, 0, mid),
      P = tg.attributes.position;
    for (let i = 0; i < P.count; i++) P.setY(i, height(P.getX(i), P.getZ(i)));
    tg.computeVertexNormals();
    const ix = tg.index.array,
      keep = [];
    for (let i = 0; i < ix.length; i += 3)
      if (Math.max(P.getY(ix[i]), P.getY(ix[i + 1]), P.getY(ix[i + 2])) > -1)
        keep.push(ix[i], ix[i + 1], ix[i + 2]);
    tg.setIndex(keep);
    const tm = matte(tier, { map: grass, roughness: 0.95 });
    tm.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, {
        tRock: { value: rock },
        tSand: { value: sand },
        tN: { value: grassN },
        uTime,
        ...(night && { uLamps, uLampBox }),
      });
      shine(s.uniforms);
      s.vertexShader = s.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vW;varying vec3 vWN;",
        )
        .replace(
          "#include <fog_vertex>",
          "#include <fog_vertex>\nvW=transformed;vWN=normal;",
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vW;varying vec3 vWN;uniform sampler2D tRock,tSand,tN;uniform float uTime;${HAZE}${night ? LAMPS : ""}`,
        )
        .replace(
          "#include <map_fragment>",
          `vec3 wn=normalize(vWN);
        vec3 gr=texture2D(map,vW.xz*.11).rgb*(.55+.9*texture2D(map,vW.xz*.017).g/.2*.5);
        vec3 rk=mix(texture2D(tRock,vW.zy*.07).rgb,texture2D(tRock,vW.xy*.07).rgb,step(abs(wn.x),abs(wn.z)))*vec3(.82,.95,1.12);
        vec3 sd=texture2D(tSand,vW.xz*.16).rgb*1.15;
        float steep=smoothstep(.84,.68,wn.y+(gr.g-.2)*.25);
        float shore=smoothstep(2.4,.7,vW.y+(gr.r-.2)*3.);
        vec3 c=mix(mix(gr,sd,shore),rk,steep);
        c*=mix(.45,1.,smoothstep(-.1,.55,vW.y));
        float macro=texture2D(map,vW.xz*.0045+.3).g/.2;
        c*=mix(vec3(.82,.98,.72),vec3(1.18,1.06,.84),clamp(macro*.6,0.,1.));
        ${
          kind === "clear"
            ? `vec2 cw=vW.xz*.009+vec2(uTime*.012,uTime*.005);
        float cloud=sin(cw.x*1.7+sin(cw.y*2.3))*sin(cw.y*1.9+sin(cw.x*1.3+1.));
        c*=1.-.3*smoothstep(-.05,.55,cloud);
        // Summer, not autumn.
        c*=mix(vec3(1.12,1.27,.97),vec3(1.16),max(steep,shore));`
            : ""
        }${wet ? "c*=.7;" : ""}
        ${
          course.scene === "snow"
            ? `float lay=smoothstep(.55,.86,wn.y+(gr.g-.2)*.5)*smoothstep(-.2,1.1,vW.y);
        c=mix(c*vec3(.72,.8,.92),vec3(.3,.37,.46)*(.85+1.1*gr.g),lay);`
            : course.scene === "desert"
              ? `float wave=sin((vW.x*.6+vW.z*.9+sin(vW.x*.13)*4.)*1.7)*.5+.5;
        vec3 dune=vec3(.62,.37,.18)*(.82+.5*gr.r+.07*wave);
        vec3 crag=vec3(.72,.4,.22)*(.6+rk.g*2.2)*(.85+.15*sin(vW.y*2.6));
        c=mix(dune,crag,steep)*mix(.6,1.,smoothstep(-.1,.7,vW.y));`
              : ""
        }
        // The lake licks the shore.
        float lick=.05+.07*sin(uTime*.9+vW.x*.35+sin(vW.z*.4)*2.);
        float froth=smoothstep(.2,.02,abs(vW.y-lick))*smoothstep(.12,.3,texture2D(tSand,vW.xz*.3+uTime*.01).g+.1);
        c=mix(c,vec3(${night ? ".12" : ".62"}),froth*.75);
        diffuseColor.rgb=c;`,
        );
      if (!wet)
        s.fragmentShader = s.fragmentShader.replace(
          "#include <fog_fragment>",
          foggy("vW-cameraPosition"),
        );
      if (night)
        s.fragmentShader = s.fragmentShader.replace(
          "#include <aomap_fragment>",
          "#include <aomap_fragment>\nvec3 lamp=lamps(vW);reflectedLight.directDiffuse*=lamp;reflectedLight.indirectDiffuse*=.2+lamp;reflectedLight.directSpecular*=lamp;reflectedLight.indirectSpecular*=.15;",
        );
      if (wet) mist(s, "vW.y");
    };
    tm.customProgramCacheKey = () => "terrain" + kind + course.scene;
    const terrain = new THREE.Mesh(tg, tm);
    terrain.receiveShadow = false;
    g.add(terrain);
    // Forest ---------------------------------------------------------------
    const kinds = [[], [], []],
      count = course.scene === "desert" ? 0 : Math.round(1500 * tier.trees);
    this.ground = height;
    for (
      let i = 0;
      i < count * 5 &&
      kinds[0].length + kinds[1].length + kinds[2].length < count;
      i++
    ) {
      const x = (r() - 0.5) * 380,
        z = z0 + 60 - r() * (D - 60),
        y = height(x, z);
      if (y < 1.3 || n(x * 0.03 + 7, z * 0.03, 2) < 0.38) continue;
      const slope =
        Math.abs(height(x + 1.5, z) - y) + Math.abs(height(x, z + 1.5) - y);
      if (slope > 2.6) continue;
      const k =
          y > 12 || r() < 0.55 || course.scene === "snow"
            ? 0
            : r() < 0.5
              ? 1
              : 2,
        h = k === 0 ? 9 + r() * 10 : k === 1 ? 6 + r() * 4 : 8 + r() * 6;
      kinds[k].push({
        x,
        y: y - 0.3,
        z,
        w: h * (r() < 0.5 ? -1 : 1) * 1.05,
        h,
        a: [Math.floor(r() * 4), 0, 0, 0],
      });
    }
    [fir, oak, broad].forEach(
      (t, i) =>
        kinds[i].length &&
        g.add(sprites(t, kinds[i], { cols: 4, snow: course.scene === "snow" })),
    );
    // Grandstands ----------------------------------------------------------
    const stands = standPlan(course);
    const geos = [],
      fans = [],
      deckY = (z) => {
        let y = course.checkpoints[0].p[1];
        for (const c of course.checkpoints) if (c.p[2] > z - 8) y = c.p[1];
        return z < course.endZ + 16 && !course.arena ? course.topY : y;
      };
    for (const [x, z, ry, w] of stands) {
      const m = new THREE.Matrix4().makeRotationY(ry),
        base = course.arena
          ? course.id === "fallthrough"
            ? 9
            : course.type === "football"
              ? 3
              : 1.6
          : deckY(z) - 0.8;
      m.setPosition(x, base, z);
      const add = (geo, px, py, pz) =>
        geos.push(geo.translate(px, py, pz).applyMatrix4(m));
      for (let row = 0; row < 5; row++) {
        add(new THREE.BoxGeometry(w, 0.12, 0.95), 0, row * 0.55, -row * 0.95);
        add(
          new THREE.BoxGeometry(w, 0.44, 0.05),
          0,
          row * 0.55 - 0.27,
          -row * 0.95 + 0.47,
        );
        for (let s = 0; s < w / 0.62; s++) {
          if (r() > 0.88 * tier.crowd + 0.05) continue;
          const v = new THREE.Vector3(
              -w / 2 + 0.35 + s * 0.62 + r() * 0.15,
              row * 0.55 + 0.06,
              -row * 0.95 + 0.05,
            ).applyMatrix4(m),
            hh = 2.32 * (0.94 + r() * 0.12);
          fans.push({
            x: v.x,
            y: v.y - 0.12,
            z: v.z,
            w: hh * 0.8,
            h: hh,
            a: [Math.floor(r() * 12), r(), r(), r() < 0.6 ? 1 : 0.2],
          });
        }
      }
      for (let i = 0; i <= 4; i++)
        for (const pz of [0.3, -2, -4.2])
          add(
            new THREE.CylinderGeometry(0.06, 0.06, base + 3 - pz * 0.55, 6),
            -w / 2 + (i / 4) * w,
            -(base + 3 + pz * 0.55) / 2,
            pz,
          );
      for (const py of [0.5, 0.95])
        add(
          new THREE.CylinderGeometry(0.035, 0.035, w, 6).rotateZ(Math.PI / 2),
          0,
          py,
          0.62,
        );
      for (let i = 0; i <= 6; i++)
        add(
          new THREE.CylinderGeometry(0.03, 0.03, 1, 6),
          -w / 2 + (i / 6) * w,
          0.45,
          0.62,
        );
    }
    const flags = (this.flags = bunting(course));
    if (flags) g.add(flags);
    // The weather puts its masts beside the stands and umbrellas into them.
    this.stands = stands;
    this.fans = fans;
    const stand = matte(tier, {
      map: steel,
      color: 0xc8d2da,
      roughness: wet ? 0.3 : 0.6,
      metalness: 0.35,
    });
    if (night) lampLit(stand);
    const sm = new THREE.Mesh(mergeGeometries(geos), stand);
    g.add(sm);
    // Near-to-far order lets the depth test reject hidden pixels early.
    sm.renderOrder = 1;
    water.renderOrder = 2;
    terrain.renderOrder = 3;
    if (fans.length)
      g.add(sprites(crowd, fans, { frames: 8, cols: 8, rows: 12 }));
  }
  dispose() {
    if (!this.group) return;
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    this.group = null;
  }
}
