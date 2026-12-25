import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { fingerprints, squeeze } from "./tools/files.js";
const root = fileURLToPath(new URL(".", import.meta.url)),
  files = fingerprints(root + "public/game");
let out = root + "dist";
export default defineConfig({
  define: { __FILES__: JSON.stringify(files) },
  plugins: [
    {
      name: "network",
      apply: "build",
      configResolved: (c) =>
        (out = c.build.outDir.startsWith("/")
          ? c.build.outDir
          : root + c.build.outDir),
      closeBundle() {
        writeFileSync(out + "/files.json", JSON.stringify(files));
        squeeze(out);
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: { three: ["three"], network: ["socket.io-client"] },
      },
    },
  },
});
