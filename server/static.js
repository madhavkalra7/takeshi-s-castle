// The built game: compressed copies where the build made them, and how long a
// browser may keep each file.
import express from "express";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";

const TYPES = {
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  html: "text/html; charset=utf-8",
  svg: "image/svg+xml",
  webmanifest: "application/manifest+json",
  hdr: "image/vnd.radiance",
  glb: "model/gltf-binary",
};
const YEAR = "public, max-age=31536000, immutable";
export function serveGame(app, dist, { preview } = {}) {
  const marks = existsSync(dist + "/files.json")
      ? JSON.parse(readFileSync(dist + "/files.json", "utf8"))
      : {},
    page = existsSync(dist + "/index.html")
      ? readFileSync(dist + "/index.html", "utf8")
      : null,
    // Which files have a compressed copy: a fixed list, so that no address
    // ever reaches the disk through this.
    squeezed = new Map();
  if (existsSync(dist))
    for (const d of readdirSync(dist, { recursive: true })) {
      const m = /^(.+)\.(br|gz)$/.exec(d.split("\\").join("/"));
      if (m) squeezed.set("/" + m[1], (squeezed.get("/" + m[1]) || "") + m[2]);
    }
  // Chat apps show a picture under a shared link, but only want full addresses.
  app.get("/", async (req, res, next) => {
    const host = /^[\w.-]+(:\d+)?$/.exec(req.get("host") ?? ""),
      https = req.secure || /^https\b/.test(req.get("x-forwarded-proto") ?? "");
    if (!page || !host) return next();
    // Never worth waiting long for, and names in it come from players.
    const about = await Promise.race([
        Promise.resolve(preview?.(req.query)).catch(() => null),
        new Promise((ok) => setTimeout(ok, 1500, null)),
      ]),
      text = about?.replace(/[&<>"'$]/g, (c) => `&#${c.charCodeAt(0)};`);
    let html = page.replace(
      'content="/share.jpg"',
      `content="http${https ? "s" : ""}://${host[0]}/share.jpg"`,
    );
    if (text)
      html = html.replace(
        /(property="og:description"\s+content=")[^"]*/,
        (_, start) => start + text,
      );
    res.set("Cache-Control", "no-cache").type("html").vary("Accept-Encoding");
    if (req.acceptsEncodings("gzip") !== "gzip") return res.send(html);
    res.set("Content-Encoding", "gzip").send(gzipSync(html));
  });
  const keep = (res, path, mark) =>
    res.set(
      "Cache-Control",
      path.startsWith("/assets/") ||
        (mark && marks[path.replace(/^\/game\//, "")] === mark)
        ? YEAR
        : // An address from another release: never keep what it gets.
          mark || /(\.html|\/sw\.js|\.webmanifest)$/.test(path)
          ? "no-cache"
          : "public, max-age=3600",
    );
  const plain = express.static(dist, { cacheControl: false });
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const path = req.path,
      has = squeezed.get(path);
    if (/\.(br|gz)$/.test(path)) return next();
    if (!has) {
      const send = res.writeHead;
      // Only what exists is worth keeping.
      res.writeHead = function (...a) {
        if (res.statusCode < 400 && !res.hasHeader("Cache-Control"))
          keep(res, path, req.query.v);
        return send.apply(this, a);
      };
      return plain(req, res, next);
    }
    res.vary("Accept-Encoding");
    keep(res, path, req.query.v);
    const how = req.headers.range
        ? false
        : req.acceptsEncodings(
            ...(has.includes("br") ? ["br"] : []),
            ...(has.includes("gz") ? ["gzip"] : []),
          ),
      end = { br: ".br", gzip: ".gz" }[how] ?? "";
    if (end) res.set("Content-Encoding", how);
    res.set("Content-Type", TYPES[path.split(".").pop()]);
    res.sendFile(path + end, { root: dist, cacheControl: false });
  });
}
