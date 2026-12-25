// What the build does for the network. Every file under /game/ gets a short
// fingerprint of its content, which the page adds to the address: such a file
// may be kept for a year, and a changed one still arrives at once. Text and
// sky files are also stored compressed, so the server does no work per visit.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

export const SQUEEZED = /\.(js|css|json|html|svg|webmanifest|hdr|glb)$/;
const walk = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => join(d.parentPath, d.name));
const name = (dir, file) =>
  file
    .slice(dir.length + 1)
    .split("\\")
    .join("/");

export function fingerprints(dir) {
  const out = {};
  for (const f of walk(dir).sort())
    if (!/\.md$/.test(f))
      out[name(dir, f)] = createHash("sha256")
        .update(readFileSync(f))
        .digest("base64url")
        .slice(0, 7);
  return out;
}
// Only where it saves at least a twentieth: the rest is served as it is.
export function squeeze(dir) {
  for (const f of walk(dir)) {
    if (!SQUEEZED.test(f)) continue;
    const raw = readFileSync(f);
    for (const [end, data] of [
      [
        ".br",
        brotliCompressSync(raw, {
          params: { [constants.BROTLI_PARAM_SIZE_HINT]: raw.length },
        }),
      ],
      [".gz", gzipSync(raw, { level: 9 })],
    ])
      if (data.length < raw.length * 0.95) writeFileSync(f + end, data);
  }
}
