import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { environment, texture } from "./assets.js";
import { rng } from "../shared/courses.js";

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
let ripple;
function rippleNormals() {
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
      value: new THREE.Color(color).lerp(new THREE.Color(0x35502f), 0.45),
    };
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vW;")
      .replace(
        "#include <fog_vertex>",
        "#include <fog_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vW;uniform float uTime;uniform sampler2D uRip;uniform vec3 uBank;",
      )
      .replace(
        "#include <normal_fragment_maps>",
        `float dist=length(vW-cameraPosition);
        vec2 a=texture2D(uRip,vW.xz*.11+vec2(uTime*.018,uTime*.026)).xy*2.-1.;
        vec2 b=texture2D(uRip,vW.zx*.31+vec2(-uTime*.05,uTime*.035)).xy*2.-1.;
        vec2 c=texture2D(uRip,vW.xz*.021-vec2(uTime*.006,uTime*.002)).xy*2.-1.;
        vec2 nn=(a*.4+b*.42+c*.22)*mix(.34,.1,smoothstep(8.,150.,dist));
        normal=normalize((viewMatrix*vec4(normalize(vec3(nn.x,1.,nn.y)),0.)).xyz);
        float crest=smoothstep(.55,1.1,length(a+b));
        diffuseColor.rgb+=vec3(.02,.05,.05)*crest;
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
        #include <opaque_fragment>`,
      );
  };
  return m;
}
function billboard(
  map,
  { frames = 0, rows = 1, cols = 4, tint = 0xffffff } = {},
) {
  const m = new THREE.MeshBasicMaterial({
    map,
    alphaTest: 0.42,
    color: tint,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.uniforms.uHype = uHype;
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 aInst;uniform float uTime;uniform float uHype;",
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
        vec4 mvPosition=viewMatrix*vec4(wp,1.);gl_Position=projectionMatrix*mvPosition;`,
      );
    s.fragmentShader = s.fragmentShader.replace(
      "#include <map_fragment>",
      `#include <map_fragment>\n diffuseColor.rgb*=${frames ? "1.3" : "vec3(2.5,2.35,1.7)"};`,
    );
  };
  m.customProgramCacheKey = () => `bb${frames}-${rows}-${cols}`;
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

export class Environment {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.group = null;
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.fill = new THREE.HemisphereLight(0xffffff, 0x8a7a62, 0);
    scene.add(this.sun, this.sun.target, this.fill);
    this.dir = new THREE.Vector3(0.5, 0.7, 0.5);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envs = new Map();
  }
  async sky(name, tier, az) {
    const cfg = { ...SKY[name] };
    if (az !== undefined) cfg.az = az;
    let e = this.envs.get(name);
    if (!e) {
      const [h, bg] = await Promise.all([
        environment(`sky/${name}.hdr`),
        texture(`sky/${name}.webp`, {
          repeat: false,
          max: tier.tex < 1024 ? 2048 : 4096,
          anisotropy: 1,
        }),
      ]);
      const { data, width: w, height: ht } = h.image;
      let best = 0,
        bi = 0;
      const cap = THREE.DataUtils.toHalfFloat(24);
      for (let i = 0; i < data.length; i += 4) {
        const v = data[i] + data[i + 1];
        if (v > best && i / 4 < (w * ht) / 2) ((best = v), (bi = i / 4));
      }
      // The real sun is a directional light; keep it out of the ambient term.
      if (!h.userData.capped)
        for (let i = 0; i < data.length; i++)
          if (i % 4 !== 3 && data[i] > cap) data[i] = cap;
      h.userData.capped = true;
      const u = ((bi % w) + 0.5) / w,
        v = 1 - (Math.floor(bi / w) + 0.5) / ht;
      const th = (u - 0.5) * 2 * Math.PI,
        ph = (v - 0.5) * Math.PI;
      h.mapping = bg.mapping = THREE.EquirectangularReflectionMapping;
      h.needsUpdate = true;
      const env = this.pmrem.fromEquirectangular(h).texture;
      h.dispose();
      e = { env, bg, th, ph };
      this.envs.set(name, e);
    }
    // Turn the panorama so the sun sits where the course wants it.
    const el = Math.max(0.42, e.ph),
      rot = Math.atan2(Math.cos(e.th), Math.sin(e.th)),
      turn = cfg.az - rot;
    this.scene.background = e.bg;
    this.scene.environment = e.env;
    this.scene.environmentIntensity = cfg.env;
    this.scene.backgroundRotation.set(0, turn, 0);
    this.scene.environmentRotation.set(0, turn, 0);
    this.scene.fog = new THREE.Fog(cfg.fog, 70, 620);
    this.dir.set(
      Math.sin(cfg.az) * Math.cos(el),
      Math.sin(el),
      Math.cos(cfg.az) * Math.cos(el),
    );
    this.sun.color.set(cfg.sun);
    this.sun.intensity = cfg.power;
    // Matte materials ignore the environment map, so give them sky light.
    this.fill.color.set(cfg.fog).lerp(new THREE.Color(0x9fc4ee), 0.45);
    this.fill.intensity = tier.pbr ? 0 : cfg.env * 2.6;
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
    const cfg = await this.sky(course.sky, tier, course.az);
    this.dispose();
    const g = (this.group = new THREE.Group()),
      T = { max: tier.tex };
    this.scene.add(g);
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
    const z0 = course.survival ? 110 : 90,
      z1 = course.survival ? -110 : course.endZ - 130,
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
        ez = course.survival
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
      });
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
          "#include <common>\nvarying vec3 vW;varying vec3 vWN;uniform sampler2D tRock,tSand,tN;uniform float uTime;",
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
        vec2 cw=vW.xz*.009+vec2(uTime*.012,uTime*.005);
        float cloud=sin(cw.x*1.7+sin(cw.y*2.3))*sin(cw.y*1.9+sin(cw.x*1.3+1.));
        c*=1.-.42*smoothstep(-.05,.55,cloud);
        diffuseColor.rgb=c;`,
        );
    };
    const terrain = new THREE.Mesh(tg, tm);
    terrain.receiveShadow = false;
    g.add(terrain);
    // Forest ---------------------------------------------------------------
    const kinds = [[], [], []],
      count = Math.round(1500 * tier.trees);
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
      const k = y > 12 || r() < 0.55 ? 0 : r() < 0.5 ? 1 : 2,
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
      (t, i) => kinds[i].length && g.add(sprites(t, kinds[i], { cols: 4 })),
    );
    // Grandstands ----------------------------------------------------------
    const stands = [];
    if (course.survival)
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
    const geos = [],
      fans = [],
      deckY = (z) => {
        let y = course.checkpoints[0].p[1];
        for (const c of course.checkpoints) if (c.p[2] > z - 8) y = c.p[1];
        return z < course.endZ + 16 && !course.survival ? course.topY : y;
      };
    for (const [x, z, ry, w] of stands) {
      const m = new THREE.Matrix4().makeRotationY(ry),
        base = course.survival
          ? course.id === "fallthrough"
            ? 9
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
    const sm = new THREE.Mesh(
      mergeGeometries(geos),
      matte(tier, {
        map: steel,
        color: 0xc8d2da,
        roughness: 0.6,
        metalness: 0.35,
      }),
    );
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
