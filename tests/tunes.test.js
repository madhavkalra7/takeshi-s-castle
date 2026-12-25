// Which music plays where, and that it is all there.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LOOPS } from "../src/music.js";
import { GROOVES, tuneFor } from "../src/tunes.js";
const audio = fileURLToPath(new URL("../public/game/audio/", import.meta.url));

test("every tune has its file and its loop, and the other way round", () => {
  for (const n of Object.keys(LOOPS))
    assert.ok(existsSync(`${audio}music_${n}.mp3`), n);
  for (const f of readdirSync(audio))
    if (f.startsWith("music_")) assert.ok(LOOPS[f.slice(6, -4)], f);
  for (const n of GROOVES) assert.ok(LOOPS[n], n);
});
test("the menu never plays the same tune twice in a row", () => {
  const heard = Array.from({ length: 14 }, () => tuneFor("menu"));
  heard.forEach((n, i) => {
    assert.ok(LOOPS[n], n);
    assert.notEqual(n, heard[i + 1]);
  });
  assert.ok(new Set(heard).size >= 6);
});
test("a course takes turns between a groove and its own tune", () => {
  for (const id of ["gully", "lilypads"]) {
    assert.ok(GROOVES.includes(tuneFor(id)));
    assert.equal(tuneFor(id), id);
    assert.ok(GROOVES.includes(tuneFor(id)));
  }
  assert.equal(tuneFor("tug"), "tug");
});
