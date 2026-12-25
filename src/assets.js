import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { file, half } from "./files.js";
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
  images = new THREE.TextureLoader(),
  hdr = new HDRLoader();
const cache = new Map();
export const progress = { total: 0, done: 0, on: null };
// Phones lose the network for a second all the time.
async function stubborn(make) {
  for (const pause of [400, 1500])
    try {
      return await make();
    } catch {
      await new Promise((ok) => setTimeout(ok, pause));
    }
  return make();
}
function once(key, make) {
  if (!cache.has(key)) {
    progress.total++;
    const p = stubborn(make).finally(() => {
      progress.done++;
      progress.on?.(progress.done / progress.total);
    });
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return cache.get(key);
}
export const model = (path) => once(path, () => gltf.loadAsync(file(path)));
export const json = (path) =>
  once(path, async () => {
    const r = await fetch(file(path));
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  });
export const environment = (path) =>
  once(path, () => hdr.loadAsync(file(path)));
export function texture(
  path,
  { srgb = true, repeat = true, max = 1024, anisotropy = 4 } = {},
) {
  return once(path + max, async () => {
    let t = await images.loadAsync(file(max < 1024 ? half(path) : path));
    if (max < t.image.width) {
      const c = document.createElement("canvas");
      c.width = max;
      c.height = Math.round((t.image.height * max) / t.image.width);
      c.getContext("2d").drawImage(t.image, 0, 0, c.width, c.height);
      t = new THREE.CanvasTexture(c);
    }
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
    return t;
  });
}
