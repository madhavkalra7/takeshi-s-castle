// Friends, races to beat, courses people build, and what brings them back.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FileStore } from "../server/store.js";
import { Profiles } from "../server/profiles.js";
import { Social, Stats, sameKey, statsPage } from "../server/social.js";
import { Room } from "../server/room.js";
import { buildCourse, courseInfo, register } from "../shared/courses.js";
import { MOST, PIECES, planId, tidyPlan } from "../shared/plans.js";
import { festivalOn } from "../shared/festival.js";
import {
  BOX,
  STEP,
  TRACK,
  UP,
  league,
  openBox,
  season,
  weekOf,
} from "../shared/season.js";
import { LINES } from "../src/lines.js";
import { startServer, client } from "./helpers.js";

const key = (n) => "ABCDEFGHJKLMNPQ" + "23456789"[n],
  DAY = 864e5,
  NOON = Date.parse("2027-02-10T12:00:00Z"); // a Wednesday
function make() {
  const clock = { t: NOON },
    store = new FileStore(),
    profiles = new Profiles(store, { now: () => clock.t }),
    told = [],
    social = new Social(store, profiles, {
      tell: (tag, event, d) => told.push([tag, event, d]),
    });
  return { clock, store, profiles, social, told };
}
const WIN = { points: 15, won: true, rivals: 11 };

test("playing fills the season track, and each step is collected once", async () => {
  const { profiles, clock } = make(),
    who = await profiles.open(key(0));
  assert.match(profiles.claim(who, "season", 0).error, /Play a little more/);
  while (profiles.view(who).season.xp < STEP * 3) profiles.round(who, WIN);
  const before = profiles.view(who),
    r = profiles.claim(who, "season", 0);
  assert.equal(r.gain.coins, TRACK[0].coins);
  assert.equal(profiles.view(who).coins, before.coins + TRACK[0].coins);
  assert.equal(
    profiles.view(who).season.xp,
    before.season.xp,
    "a reward is no progress",
  );
  assert.match(profiles.claim(who, "season", 0).error, /already/);
  assert.match(profiles.claim(who, "season", 9).error, /Play/);
  for (const bad of [-1, 99, "0", null, 1.5])
    assert.ok(profiles.claim(who, "season", bad).error);
  // The third step is something to wear, and cannot be bought.
  const { kind, id } = TRACK[2];
  assert.match(profiles.buy(who, kind, id).error, /season/);
  assert.deepEqual(profiles.claim(who, "season", 2).item, TRACK[2]);
  assert.ok(profiles.view(who).owned[kind].includes(id));
  // The next month: what was left behind is paid out, and it starts again.
  clock.t += 25 * DAY;
  assert.equal(profiles.view(who).season.xp, 0);
  assert.ok(profiles.view(who).owed >= TRACK[1].coins);
  assert.ok(profiles.claim(who, "owed").gain.coins >= TRACK[1].coins);
  assert.ok(profiles.claim(who, "owed").error);
});
test("a week of playing takes people up a league, a lazy one down", () => {
  const w = (score, tier) => ({ week: "2027-02-08", score, tier });
  assert.equal(weekOf("2027-02-10"), "2027-02-08");
  assert.equal(weekOf("2027-02-14"), "2027-02-08");
  assert.equal(weekOf("2027-02-15"), "2027-02-15");
  assert.equal(league(w(UP[0], 0), "2027-02-16").tier, 1);
  assert.ok(league(w(UP[0], 0), "2027-02-16").late > 0);
  assert.equal(league(w(UP[0] - 1, 0), "2027-02-16").tier, 0);
  assert.equal(league(w(0, 3), "2027-02-16").tier, 2);
  assert.equal(league(w(0, 3), "2027-06-16").tier, 2, "a holiday costs one");
  assert.equal(league(w(9999, 4), "2027-02-16").tier, 4);
  assert.equal(league(w(5, 2), "2027-02-12").score, 5);
  assert.equal(league(null, "2027-02-12").tier, 0);
  assert.equal(season(null, "2027-02-12").id, "2027-02");
});
test("one box a day, a big one on the seventh in a row", async () => {
  const { profiles, clock } = make(),
    who = await profiles.open(key(1));
  for (let day = 1; day <= 8; day++) {
    const r = profiles.claim(who, "box");
    assert.equal(r.big, day === 7);
    if (day === 7) assert.equal(r.gain.coins, BOX.seventh);
    assert.ok(profiles.claim(who, "box").error);
    clock.t += DAY;
  }
  clock.t += 2 * DAY;
  profiles.claim(who, "box");
  assert.equal(profiles.view(who).box.days, 1, "a missed day starts over");
  // A clock that runs backwards opens nothing.
  assert.equal(openBox({ last: "2027-03-01", days: 3 }, "2027-02-01"), null);
});

test("friends ask, accept, invite and part", async () => {
  const { profiles, social, told } = make(),
    [a, b, c] = await Promise.all(
      [0, 1, 2].map((n) =>
        profiles.open(key(n), { name: ["Ann", "Bob", "Cy"][n] }),
      ),
    ),
    [A, B] = [await social.arrive(a, "s1"), await social.arrive(b, "s2")];
  await social.arrive(c, "s3");
  assert.match(A, /^[A-Z2-9]{8}$/);
  assert.ok((await social.befriend(a, A)).error);
  assert.ok((await social.befriend(a, "ZZZZZZZZ")).error);
  assert.ok((await social.befriend(a, { $ne: 1 })).error);
  // Asking twice is asking once, and typing is forgiving.
  await social.befriend(a, B);
  await social.befriend(a, ` ${B.slice(0, 4)} ${B.slice(4).toLowerCase()}`);
  assert.deepEqual(
    (await social.list(b)).asks.map((x) => x.name),
    ["Ann"],
  );
  assert.equal((await social.list(a)).friends.length, 0, "not without a yes");
  assert.ok((await social.invite(a, B, "ROOM1")).error);
  assert.deepEqual(await social.befriend(b, A), { ok: true, friends: true });
  for (const who of [a, b]) {
    const { friends } = await social.list(who);
    assert.equal(friends.length, 1);
    assert.equal(friends[0].online, true);
    assert.doesNotMatch(JSON.stringify(friends), new RegExp(`${a}|${b}`));
  }
  assert.ok((await social.invite(a, B, "ROOM1")).ok);
  assert.deepEqual(told.at(-1), [B, "invited", { name: "Ann", code: "ROOM1" }]);
  social.gone(B, "s2");
  assert.equal((await social.list(a)).friends[0].online, false);
  assert.ok((await social.invite(a, B, "ROOM1")).error);
  await social.unfriend(b, A);
  assert.equal((await social.list(a)).friends.length, 0);
  assert.equal((await social.list(b)).friends.length, 0);
});
test("deleting an account takes along what it has shared", async () => {
  const { profiles, social, store } = make(),
    a = await profiles.open(key(0), { name: "Ann" }),
    b = await profiles.open(key(1), { name: "Bob" }),
    A = await social.arrive(a, "s1"),
    B = await social.arrive(b, "s2");
  await social.befriend(a, B);
  await social.befriend(b, A);
  const { code } = await social.build(a, { name: "Fun", list: [["logs", 0]] }),
    { tag, made } = profiles.get(a).data;
  assert.ok((await social.course(code)).ok);
  await social.forget({ tag, made });
  assert.ok((await social.course(code)).error);
  assert.equal((await social.list(b)).friends.length, 0);
  assert.equal(await store.load("friend:" + A), null);
});
test("a dare keeps the time of the room and a sound ghost", async () => {
  const { profiles, social } = make(),
    a = await profiles.open(key(0), { name: "Ann" }),
    ghost = Buffer.from(
      Int16Array.from({ length: 500 }, (_, i) => i - 200).buffer,
    ),
    r = await social.dare(a, {
      course: "gully",
      time: 23.4,
      ghost,
      splits: [5, "x"],
    }),
    seen = await social.race(r.code.toLowerCase());
  assert.equal(seen.time, 23.4);
  assert.equal(seen.name, "Ann");
  assert.equal(seen.at.length, 500);
  assert.equal(seen.at[0], -200);
  assert.deepEqual(seen.splits, [5, 0]);
  for (const bad of [null, "x", Buffer.alloc(7), Buffer.alloc(40000), [1, 2]])
    assert.ok(
      (await social.dare(a, { course: "gully", time: 9, ghost: bad })).error,
    );
  assert.ok(
    (await social.dare(a, { course: "nowhere", time: 9, ghost })).error,
  );
  assert.ok((await social.race("../../x")).error);
  assert.ok((await social.race(undefined)).error);
});

test("every stretch builds in every strength, always the same way", () => {
  for (const id of Object.keys(PIECES))
    for (const k of [0, 1, 2]) {
      const info = register({ name: "T", seed: 7, list: [[id, k]] }),
        [a, b] = [1, 2].map(() => buildCourse(info.id, 7));
      assert.ok(a.finishZ < -15, id);
      assert.deepEqual(JSON.stringify(a.parts), JSON.stringify(b.parts));
      assert.equal(courseInfo(info.id).plan.list[0][0], id);
    }
});
test("a plan from outside is made safe", () => {
  assert.equal(tidyPlan(null), null);
  assert.equal(tidyPlan({ list: [["nope", 1], ["logs", 5], "x"] }), null);
  const p = tidyPlan({
    name: "<img src=x onerror=alert(1)>",
    by: "x".repeat(99),
    sky: "__proto__",
    seed: 1e99,
    list: Array(50).fill(["logs", 1]),
  });
  assert.doesNotMatch(p.name, /[<>=()]/);
  assert.equal(p.list.length, MOST);
  assert.equal(p.sky, "lakeside");
  assert.equal(p.by.length, 16);
  assert.notEqual(planId(p), planId({ ...p, seed: 2 }));
});
test("bots get to the end of a course that somebody built", () => {
  const info = register({
      name: "Mix",
      seed: 5,
      list: [
        ["slick", 1],
        ["lilies", 0],
        ["gully", 0],
        ["barrels", 0],
      ],
    }),
    room = new Room("LAB", {}, () => {});
  room.join("A", 0, "s");
  assert.ok(room.configure({ map: info.id, bots: 11, weather: "clear" }));
  room.start();
  assert.equal(room.roundInfo().plan.name, "Mix");
  while (room.phase === "play") room.advance();
  assert.ok(room.last.table.filter((m) => m.done).length >= 6);
});

test("counters take what they know, and nobody reads them without the key", async () => {
  const store = new FileStore(),
    stats = new Stats(store, () => NOON);
  for (const k of ["visit", "start:gully", "start:gully", "finish:gully"])
    assert.ok(stats.add(k));
  for (const bad of ["x", "start:<b>", "visit:1", "start:" + "a".repeat(40)])
    assert.equal(stats.add(bad), false);
  const [today] = await stats.read(2);
  assert.deepEqual(today.count, {
    visit: 1,
    "start:gully": 2,
    "finish:gully": 1,
  });
  stats.add("visit");
  assert.equal((await stats.read(1))[0].count.visit, 2, "added, not replaced");
  assert.match(statsPage([today]), /Boulder Gully<\/td><td>2/);
  assert.ok(sameKey("abc", "abc"));
  for (const [a, b] of [
    ["", ""],
    ["x", undefined],
    ["", undefined],
    ["a", "b"],
  ])
    assert.equal(sameKey(a, b), false);
});
test("festivals come and go", () => {
  assert.equal(festivalOn("2026-12-25").id, "newyear");
  assert.equal(festivalOn("2027-03-22").id, "holi");
  assert.equal(festivalOn("2027-10-29").id, "diwali");
  assert.equal(festivalOn("2027-07-01"), null);
  assert.ok(register(festivalOn("2027-01-01").plan));
});
test("the commentator has a recording of every line, or of none", () => {
  const voice = fileURLToPath(
      new URL("../public/game/audio/voice/", import.meta.url),
    ),
    files = new Set(existsSync(voice) ? readdirSync(voice) : []),
    some = files.size > 0;
  for (const [id, list] of Object.entries(LINES))
    list.forEach(([shown, spoken], i) => {
      assert.ok(shown.length < 60, shown);
      assert.match(spoken, /^\[[a-z]+\] .*[\u0900-\u097f]/, id);
      assert.equal(files.delete(`${id}${i + 1}.mp3`), some, id + (i + 1));
    });
  assert.deepEqual([...files], [], "no recording without a line");
});

test("over the wire: a course is published, opened and raced", async () => {
  const s = await startServer(3431);
  try {
    const [a, b] = [await client(s.url), await client(s.url)];
    assert.ok((await a.ask("hello", { key: key(3), name: "Ann" })).ok);
    assert.ok((await b.ask("hello", { key: key(4), name: "Bob" })).ok);
    assert.ok((await a.ask("dare", { ghost: null })).error);
    const { code } = await a.ask("publish", {
        plan: { name: "Hop", list: [["logs", 0]] },
      }),
      seen = await b.ask("course", { code });
    assert.equal(seen.plan.by, "Ann");
    const r = await b.ask("enter", {
      mode: "create",
      name: "Bob",
      plan: seen.plan,
      settings: { mode: "single", bots: 3 },
    });
    assert.equal(r.lobby.settings.map, seen.id);
    assert.equal(r.lobby.plan.name, "Hop");
    const round = b.next("round");
    b.ask("start");
    assert.equal((await round).plan.name, "Hop");
    assert.ok((await b.ask("claim", { what: "box" })).gain.coins > 0);
    assert.equal((await fetch(s.url + "/stats?key=")).status, 404);
    a.close();
    b.close();
  } finally {
    s.stop();
  }
});
