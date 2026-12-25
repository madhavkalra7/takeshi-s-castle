// What the game costs on mobile data: compact snapshots, compressed files that
// are kept, light copies for light devices.
import test from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import express from "express";
import { BODY, pack, unpack } from "../shared/wire.js";
import { Room } from "../server/room.js";
import { serveGame } from "../server/static.js";
import { fingerprints, squeeze } from "../tools/files.js";

const race = (map) => {
  const room = new Room("LAB", {}, () => {}),
    me = room.join("A", 0, "s");
  room.configure({ map, bots: 11, weather: "clear" });
  room.start();
  return { room, me };
};
for (const map of ["gully", "football", "crown", "bombtag", "tug"])
  test(`a snapshot survives the trip as bytes: ${map}`, () => {
    const { room, me } = race(map);
    let long = 0,
      short = 0;
    for (let i = 0; i < 1200 && room.phase === "play"; i++) {
      room.advance();
      if (i % 30) continue;
      const { p } = room.snapshot(),
        bytes = pack(p, me.p),
        got = unpack(Buffer.from(bytes));
      assert.equal(got.p.length, p.length);
      p.forEach((row, n) =>
        row.forEach((v, k) => {
          const d = got.p[n][k] - v;
          assert.ok(
            k === 4 ? Math.cos(d) > 0.999999 : Math.abs(d) < 0.006,
            `${k}: ${v}`,
          );
        }),
      );
      for (const f of BODY)
        if (me.p[f] === undefined) assert.equal(got.me[f], undefined, f);
        else assert.ok(Math.abs(got.me[f] - me.p[f]) < 1e-4, f);
      long += JSON.stringify([p, me.p]).length;
      short += bytes.length;
    }
    assert.ok(short < long * 0.4, `${short} of ${long}`);
    // Every field of a body that the physics reads makes the trip.
    const local = ["ev", "got", "from"];
    for (const f of Object.keys(me.p))
      assert.ok(BODY.includes(f) || local.includes(f), f);
  });
test("someone who only watches gets no body, and a browser reads it too", () => {
  const { p } = race("gully").room.snapshot(),
    bytes = pack(p);
  assert.equal(unpack(bytes.buffer).me, undefined);
  assert.equal(unpack(bytes.buffer).p.length, p.length);
  assert.deepEqual(unpack(pack([])), { p: [] });
});

test("the built game is sent compressed and kept", async () => {
  const dist = mkdtempSync(tmpdir() + "/hl-dist-"),
    text = "hello ".repeat(400);
  mkdirSync(dist + "/game/anim", { recursive: true });
  mkdirSync(dist + "/assets");
  writeFileSync(
    dist + "/index.html",
    `<meta content="/share.jpg">${"x".repeat(500)}`,
  );
  writeFileSync(dist + "/sw.js", text);
  writeFileSync(dist + "/assets/a.js", text);
  writeFileSync(dist + "/game/anim/f.json", text);
  writeFileSync(dist + "/game/pic.webp", "picture");
  const marks = fingerprints(dist + "/game");
  writeFileSync(dist + "/files.json", JSON.stringify(marks));
  squeeze(dist);
  const app = express();
  serveGame(app, dist);
  const http = createServer(app);
  await new Promise((ok) => http.listen(0, "127.0.0.1", ok));
  const get = async (path, headers) => {
    const r = await fetch(`http://127.0.0.1:${http.address().port}${path}`, {
      headers,
    });
    return {
      status: r.status,
      text: await r.text(),
      how: r.headers.get("content-encoding"),
      keep: r.headers.get("cache-control"),
      type: r.headers.get("content-type"),
    };
  };
  try {
    for (const [accept, how] of [
      ["br, gzip", "br"],
      ["gzip", "gzip"],
      ["identity", null],
    ]) {
      const r = await get("/assets/a.js", { "accept-encoding": accept });
      assert.equal(r.how, how);
      assert.equal(r.text, text);
      assert.match(r.type, /javascript/);
      assert.match(r.keep, /immutable/);
    }
    const page = await get("/");
    assert.match(page.text, /content="http:\/\/127\.0\.0\.1:\d+\/share\.jpg"/);
    assert.equal(page.how, "gzip");
    assert.equal(page.keep, "no-cache");
    assert.equal((await get("/sw.js")).keep, "no-cache");
    const f = "/game/anim/f.json",
      v = marks["anim/f.json"];
    assert.match((await get(`${f}?v=${v}`)).keep, /immutable/);
    // The name of another release must never stick to this content.
    assert.equal((await get(`${f}?v=other`)).keep, "no-cache");
    assert.match((await get(f)).keep, /max-age=3600/);
    assert.match(
      (await get(`/game/pic.webp?v=${marks["pic.webp"]}`)).keep,
      /immutable/,
    );
    const part = await get(f, { range: "bytes=0-4" });
    assert.deepEqual([part.status, part.text, part.how], [206, "hello", null]);
    assert.equal((await get(f + ".gz")).status, 404);
    const none = await get("/game/none.webp?v=1");
    assert.deepEqual([none.status, none.keep], [404, null]);
  } finally {
    http.close();
    http.closeAllConnections();
    rmSync(dist, { recursive: true, force: true });
  }
});

test("every sky and scanned rock has its light copy", () => {
  const game = fileURLToPath(new URL("../public/game/", import.meta.url));
  for (const f of readdirSync(game + "sky"))
    if (!f.includes(".small."))
      assert.ok(existsSync(game + "sky/" + f.replace(".", ".small.")), f);
  for (const m of ["rock_07", "namaqualand_boulder_03"])
    assert.ok(existsSync(`${game}models/${m}.lite.glb`), m);
});
