// Makes the light copies of the scanned rocks: a third of the triangles, half
// the texture size. Not part of the build; needs @gltf-transform/{core,
// extensions,functions}, meshoptimizer and sharp.
//   node tools/lite.mjs <folder with the originals> public/game/models
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  MeshoptDecoder,
  MeshoptEncoder,
  MeshoptSimplifier,
} from "meshoptimizer";
import {
  simplify,
  textureCompress,
  weld,
  meshopt,
  dequantize,
} from "@gltf-transform/functions";
import sharp from "sharp";
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });
const O = process.argv[3] + "/";
for (const [n, t] of [
  ["namaqualand_boulder_03", 700],
  ["rock_07", 600],
]) {
  const d = await io.read(`${process.argv[2]}/${n}.glb`);
  const c = () =>
    d.getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3;
  await d.transform(
    dequantize(),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: t / c(), error: 0.05 }),
    textureCompress({
      encoder: sharp,
      targetFormat: "webp",
      resize: [512, 512],
      quality: 82,
    }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  console.log(n, c());
  await io.write(O + n + ".lite.glb", d);
}
