import * as THREE from "three";
import { item, TEAMS } from "../shared/catalog.js";
import { texture } from "./assets.js";
import { HATS, W, D, hatGeometry, hatSkin } from "./hats.js";

const { abs, atan, atan2, hypot, max, min } = Math;
const mix = (a, b, t) => a + (b - a) * t;

// Things several people share, counted. A few that nobody uses are kept, so trying on
// outfits does not build the same thing, or its shader, again and again.
class Shelf {
  constructor(spare, free) {
    this.items = new Map();
    this.spare = spare;
    this.free = free;
  }
  take(key, make) {
    const e = this.items.get(key) || { it: make(), users: 0 };
    this.items.delete(key);
    this.items.set(key, e);
    e.users++;
    return e.it;
  }
  drop(key) {
    const e = this.items.get(key);
    if (!e) return;
    e.users--;
    const idle = [...this.items].filter(([, q]) => !q.users);
    for (const [k, q] of idle.slice(0, max(0, idle.length - this.spare))) {
      this.items.delete(k);
      this.free(q.it);
    }
  }
}

// Dye ---------------------------------------------------------------------
// The dye map of a body says which texels are the upper garment (red minus green) and how
// light the cloth is there (blue, 0.6 = plain), so black, white and printed tops all take
// a colour equally well and keep their folds.
const CLOTH = /* glsl */ `{
  vec3 t = texture2D(dyeMap, vMapUv).rgb;
  float lit = t.b * t.b * 2.7778, top = max(dye.r, max(dye.g, dye.b));
  vec3 c = dye * lit * (1. - (1. - dye / top) * (1. - min(1., lit)) * .35);
  diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(.92), c), smoothstep(.1, .9, (t.r - t.g) * 3.013));
}`;
// At some hems the model's normals point into the body, and the sun would shine through it.
const HEM = THREE.ShaderChunk.normal_fragment_begin.replace(
  "vec3 normal = normalize( vNormal );",
  `vec3 normal = normalize( vNormal );
	vec3 face = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
	normal = normalize( mix( face, normal, smoothstep( .1, .6, dot( normal, face ) ) ) );`,
);
const maps = new Map(),
  dyed = new Shelf(8, (m) => m.dispose());
function dyeMap(file) {
  if (!maps.has(file)) {
    const map = { value: null };
    map.ready = texture(file, { srgb: false }).then(
      (t) => ((t.flipY = false), (map.value = t)),
      () => maps.delete(file),
    );
    maps.set(file, map);
  }
  return maps.get(file);
}
function dye(base, map, hex) {
  const m = base.clone();
  m.defines = { ...m.defines, RIM: "" };
  const colour = { value: new THREE.Color(hex) };
  m.onBeforeCompile = (s) => {
    s.uniforms.dyeMap = map;
    s.uniforms.dye = colour;
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform sampler2D dyeMap;\nuniform vec3 dye;",
      )
      .replace("#include <map_fragment>", "#include <map_fragment>\n" + CLOTH)
      .replace("#include <normal_fragment_begin>", HEM);
  };
  m.customProgramCacheKey = () => "dye";
  return m;
}

// Heads -------------------------------------------------------------------
// Measured on each body, in cm from the eyes: half width, front and back of the head where a
// low hat band sits, the same for a high band, then the height and place of the crown.
// Thick hair gives way under a hat, so there these are smaller than the hair itself.
const HEADS = [
  [8.7, 0.8, -20.4, 8.6, -0.1, -20.1, 11, -9.5],
  [9.1, 1.4, -20.1, 8.8, 0.7, -19.4, 10.9, -9],
  [9.4, 0.9, -20.5, 9, 0.1, -19.6, 11.9, -9.5],
  [8.7, 1.8, -18.9, 8.1, 1, -18, 10.5, -8.5],
  [9.3, 0.9, -21.3, 8.9, -0.1, -20.6, 11.7, -10],
  [9.1, 1.4, -20, 8.7, 1, -19.3, 11.1, -9],
  [9.9, 1.3, -20.2, 9.8, 0.6, -20, 15.3, -9.5],
  [8.3, 1, -19.9, 7.9, 0.1, -19.4, 10.7, -9],
  [8.5, 0.9, -18.3, 8.3, 0.3, -18.1, 11.2, -10.5],
  [9, 2, -18.9, 8.8, 1.3, -18.9, 11.8, -10.5],
  [8.5, 1.4, -18.3, 8.3, 0.9, -18, 11.3, -9],
  [8.8, 1.6, -19.4, 8.1, 1.3, -18.6, 11.3, -9],
  [8.3, 1.2, -19.4, 8, 0.2, -18.7, 10.9, -9.5],
  [9.7, 0.7, -21.4, 9.4, -0.1, -20.9, 12.2, -8.5],
  [8.2, 1.5, -19.3, 7.9, 0.3, -18.9, 11.4, -9],
];
const EYES = { m: [168.8, 11], f: [161.5, 4.3] };
const v = new THREE.Vector3(),
  q = new THREE.Quaternion(),
  s = new THREE.Vector3(),
  e = new THREE.Euler();
// Where a hat stands on a standing body: hat space (cm) to body space (m).
function seat(avatar, sex, at) {
  const [w0, f0, b0, w1, f1, b1, top, back] = HEADS[avatar],
    [y, z] = EYES[sex],
    m = new THREE.Matrix4();
  if (at === "crown")
    m.compose(
      v.set(0, y + top, z + back),
      q.setFromEuler(e.set(0, 0, 0)),
      s.setScalar(1),
    );
  else {
    const [front, rear] = at,
      slope = (front - rear) / 20,
      t = ((front + rear) / 2 - 2.3) / 3.3,
      f = mix(f0, f1, t),
      b = mix(b0, b1, t),
      wide = mix(w0, w1, t) / W,
      long = (((f - b) / 2) * hypot(1, slope)) / D,
      mid = (f + b) / 2;
    m.compose(
      v.set(0, y + front + slope * mid, z + mid),
      q.setFromEuler(e.set(-atan(slope), 0, 0)),
      s.set(wide, (wide + long) / 2, long),
    );
  }
  return m.premultiply(new THREE.Matrix4().makeScale(0.01, 0.01, 0.01));
}
// One man wears a cap that is part of his head. Under another hat its bill folds away, the
// rim is tucked in against his forehead and the cloth takes the look of his hair.
const CAPPED = 8;
function uncap(p, at) {
  const [u, t] = at;
  if (t < 0.215 && (u < 0.29 || u > 0.7) && p.y > 1.715) p.set(0, 1.74, 0.02);
  if (t < 0.725 || u < 0.195) return;
  at[0] = 0.02 + (u - 0.2) * 0.12;
  at[1] = 0.29 + (t - 0.73) * 0.42;
  const z = p.z - 0.012,
    turn = abs(atan2(p.x, z)),
    r = hypot(p.x, z),
    k =
      max(0, 1 - max(0, p.y - 1.759 + 0.034 * turn ** 2) / 0.028) *
      min(1, max(0, 1.3 - turn) * 4);
  p.set(
    p.x * (1 - (0.012 * k) / r),
    p.y - 0.009 * k,
    p.z - (z * 0.012 * k) / r,
  );
}
const pressed = new Shelf(6, (g) => {
  // Only the changed attributes belong to this copy.
  g.setIndex(null);
  for (const k of Object.keys(g.attributes))
    if (!g.userData.own.includes(k)) g.deleteAttribute(k);
  g.dispose();
});
// Hair that would poke through is pressed against the inside of the hat, and swells out
// again below the band.
function press(geometry, toBody, toHat, { hide, strap = 0.5 }, cap) {
  const g = new THREE.BufferGeometry().setIndex(geometry.index);
  for (const [k, a] of Object.entries(geometry.attributes))
    g.setAttribute(k, a);
  g.userData.own = cap ? ["position", "uv"] : ["position"];
  const p = geometry.attributes.position,
    uv = geometry.attributes.uv,
    pos = new Float32Array(p.count * 3),
    tex = cap && new Float32Array(p.count * 2),
    back = new THREE.Matrix4().multiplyMatrices(toHat, toBody).invert(),
    H = +hide || 1;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(toBody);
    if (cap) {
      const at = [uv.getX(i), uv.getY(i)];
      uncap(v, at);
      tex.set(at, i * 2);
    }
    v.applyMatrix4(toHat);
    const { x, y, z } = v,
      wide = hypot(x / (W - 1.14 * min(1, max(-1, z / D))), z / D);
    if (hide === "crown") {
      const roof = 0.3 - (x * x + z * z) / 42;
      if (y > roof) v.y = roof;
    } else if (y > 0 && hide !== "band") {
      const out = (wide ** 2.4 + (y / H) ** 2.4) ** (1 / 2.4);
      if (out > 1) v.divideScalar(out);
    } else {
      const held = hide === "band" ? 1.6 : z < -3 ? strap : 0.5,
        free = 1 + 0.03 * max(0, abs(y) - held) ** 2;
      if (wide > free) ((v.x *= free / wide), (v.z *= free / wide));
    }
    v.applyMatrix4(back).toArray(pos, i * 3);
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  if (cap) g.setAttribute("uv", new THREE.BufferAttribute(tex, 2));
  return g;
}

// What one person wears. It can be told before the body has loaded.
export class Outfit {
  constructor(avatar, name, root) {
    this.avatar = avatar;
    this.sex = /Female/.test(name) ? "f" : "m";
    this.file = `chars/${name}`;
    this.hat = this.colour = this.top = null;
    this.held = new Map();
    // The crown of the head; follows it once there is one.
    this.crown = new THREE.Object3D();
    this.crown.position.y = 1.78;
    root.add(this.crown);
  }
  dress(look, team) {
    const colour =
        (team === null ? item("colour", look?.colour) : TEAMS[team])?.hex ??
        null,
      hat = Object.hasOwn(HATS, look?.hat ?? "") ? look.hat : null;
    if (colour !== this.colour) {
      this.colour = colour;
      if (this.look) this.ready();
      this.paint();
    }
    if (hat !== this.hat) {
      this.hat = hat;
      if (this.look) this.ready();
      this.cover();
    }
  }
  topper(object) {
    if (object === this.top) return;
    this.top?.removeFromParent();
    this.top = object;
    if (object) this.crown.add(object);
    this.cover();
  }
  // How the body is going to be drawn; known before it arrives.
  plan(level, matte, shadows) {
    this.map = `${this.file}.${level}.dye.webp`;
    this.look = { matte, shadows };
  }
  // Fetches the dye map and paints the hat; settles when both can be shown.
  ready() {
    return Promise.all([
      this.colour !== null && dyeMap(this.map).ready,
      this.hat && hatSkin(this.hat, this.look.matte).ready,
    ]);
  }
  // body is a fresh copy of the original, still in its standing pose.
  wear(body, original) {
    this.strip();
    original.updateMatrixWorld(true);
    const bone = original.getObjectByName("Bip01_Head");
    this.rest = bone.matrixWorld.clone();
    this.unrest = this.rest.clone().invert();
    this.bone = body.getObjectByName("Bip01_Head");
    this.hair = [];
    this.body = this.helmet = null;
    body.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const part = o.material.name.split("_").pop();
      if (part === "body") this.body = { mesh: o, base: o.material };
      else if (part === "helmet") this.helmet = o;
      else
        this.hair.push({
          mesh: o,
          base: o.geometry,
          toBody: this.rest
            .clone()
            .multiply(
              o.skeleton.boneInverses[o.skeleton.bones.indexOf(this.bone)],
            ),
        });
    });
    this.bone.add(this.crown);
    seat(this.avatar, this.sex, "crown")
      .premultiply(this.unrest)
      .decompose(this.crown.position, this.crown.quaternion, v);
    this.paint();
    this.cover();
  }
  // Swaps something shared for something else on the same shelf.
  swap(slot, shelf, key, make) {
    const old = this.held.get(slot);
    const it = key === null ? null : shelf.take(key, make);
    if (old) old.shelf.drop(old.key);
    if (key === null) this.held.delete(slot);
    else this.held.set(slot, { shelf, key });
    return it;
  }
  paint() {
    if (!this.body) return;
    const { mesh, base } = this.body,
      { colour } = this;
    mesh.material =
      this.swap("dye", dyed, colour === null ? null : base.uuid + colour, () =>
        dye(base, dyeMap(this.map), colour),
      ) || base;
  }
  cover() {
    if (!this.body) return;
    const id = this.top ? null : this.hat,
      hat = HATS[id],
      { matte, shadows } = this.look,
      skin = hat && hatSkin(id, matte);
    // Until it is painted they keep what they have on.
    if (skin && !skin.material) return void skin.ready.then(() => this.cover());
    const at = this.top ? "crown" : hat?.seat,
      place = at && seat(this.avatar, this.sex, at),
      toHat = place?.clone().invert();
    this.hair.forEach(({ mesh, base, toBody }, i) => {
      mesh.geometry =
        this.swap(
          "hair" + i,
          pressed,
          at ? base.uuid + (id || "crown") : null,
          () =>
            press(
              base,
              toBody,
              toHat,
              at === "crown" ? { hide: at } : hat,
              this.avatar === CAPPED,
            ),
        ) || base;
    });
    if (this.helmet) this.helmet.visible = !at;
    this.worn?.removeFromParent();
    this.worn = null;
    if (!hat) return;
    const m = (this.worn = new THREE.Mesh(hatGeometry(id), skin.material));
    m.castShadow = m.receiveShadow = shadows;
    m.matrixAutoUpdate = false;
    m.matrix.multiplyMatrices(this.unrest, place);
    this.bone.add(m);
  }
  strip() {
    for (const { shelf, key } of this.held.values()) shelf.drop(key);
    this.held.clear();
    this.worn?.removeFromParent();
    this.worn = this.body = null;
  }
}
