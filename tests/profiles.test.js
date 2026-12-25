import test, { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { Profiles } from "../server/profiles.js";
import { FileStore } from "../server/store.js";
import {
  BONUS,
  CATALOG,
  FREE_EMOTES,
  KINDS,
  PLAIN,
  POINTS,
  item,
  levelOf,
  roundCoins,
  xpFor,
} from "../shared/catalog.js";
import { dayOf } from "../shared/daily.js";

// The store saves on a timer that does not keep a process alive. A server has
// its port for that; these tests have only this.
const awake = setInterval(() => {}, 1000);
after(() => clearInterval(awake));

const DAY = 864e5,
  MINUTE = 60e3,
  TODAY = "2026-12-22",
  YESTERDAY = "2026-12-21",
  WON = { points: 15, won: true, difficulty: "normal", rivals: 11 };
// The n-th player code.
const code = (n) =>
  n
    .toString(8)
    .padStart(16, "0")
    .replace(/./g, (c) => "ABCDEFGH"[c]);
// A store that can be slow or broken, and tells what was asked of it.
class Moody extends FileStore {
  slow = {}; // name -> milliseconds, or a promise to wait for
  down = false;
  calls = [];
  running = 0;
  peak = 0; // the most calls under way at the same time
}
for (const name of [
  "load",
  "save",
  "remove",
  "addDaily",
  "daily",
  "dailyCount",
  "dailyRank",
])
  Moody.prototype[name] = async function (...args) {
    this.calls.push(name);
    // As over a wire: later changes do not reach it any more.
    args = structuredClone(args);
    this.peak = Math.max(this.peak, ++this.running);
    const wait = this.slow[name];
    await (wait > 0 ? sleep(wait) : wait);
    this.running--;
    if (this.down) throw Error("down");
    return FileStore.prototype[name].apply(this, args);
  };
// Profiles whose clock only moves when it is told to.
function make({ store = new Moody(), durable = false, ...options } = {}) {
  store.durable = durable;
  const clock = { t: Date.parse(TODAY + "T12:00:00Z") },
    profiles = new Profiles(store, { now: () => clock.t, ...options });
  return { profiles, store, clock };
}
const give = (profiles, who, more) =>
  Object.assign(profiles.get(who).data, more);

// The month and the week have tests of their own (social.test.js).
const plain = ({ season, league, ranked, ...rest }) => rest;

test("a player is the hash of a code, however the code is typed", async () => {
  const { profiles, store } = make(),
    who = await profiles.open("ABCD-EFGH-JKLM-NPQ9");
  assert.match(who, /^[0-9a-f]{64}$/);
  for (const same of ["abcdefghjklmnpq9", " Abcd efgh  JKLM-npq9 "])
    assert.equal(await profiles.open(same), who);
  assert.notEqual(await profiles.open("ABCD-EFGH-JKLM-NPQ8"), who);
  assert.equal(profiles.live.size, 2);
  for (const bad of [
    undefined,
    null,
    "",
    7,
    {},
    ["ABCD-EFGH-JKLM-NPQ9"],
    "ABCD-EFGH-JKLM",
    "ABCD-EFGH-JKLM-NPQ9-A",
    "ABCD-EFGH-JKLM-NPQ0",
    "ABCD-EFGH-JKLM-NPQ1",
    "ABCD-EFGH-JKLM-NPQO",
    "ABCD_EFGH_JKLM_NPQ9",
    "__proto__",
  ])
    assert.equal(await profiles.open(bad), null);
  for (const odd of [null, 5, "x", { copy: 7, name: {}, avatar: "1" }])
    assert.match(await profiles.open(code(9), odd), /^[0-9a-f]{64}$/);
  profiles.round(who, WON);
  await profiles.flush();
  assert.deepEqual([...store.people.keys()], [who]);
  assert.doesNotMatch([...store.lines()].join(), /ABCD|NPQ9/i);
});

test("a first visit starts with nothing, and is not worth storing", async () => {
  const { profiles, store } = make(),
    who = await profiles.open(code(1), { name: " Zoë ", avatar: 3 });
  assert.deepEqual(plain(profiles.view(who)), {
    name: "Zoë",
    avatar: 3,
    coins: 0,
    xp: 0,
    level: 1,
    owned: { colour: [], hat: [], dance: [] },
    look: PLAIN,
    practiced: false,
    quests: { date: null, done: {} },
    daily: { last: null, streak: 0, best: null },
    stats: { rounds: 0, wins: 0, shows: 0 },
  });
  assert.deepEqual(profiles.badge(who), { level: 1, look: PLAIN });
  // What is handed out is a copy.
  profiles.view(who).owned.hat.push("crown");
  profiles.badge(who).look.hat = "crown";
  assert.deepEqual(profiles.view(who).owned.hat, []);
  assert.equal(profiles.view(who).look.hat, "none");
  await profiles.flush();
  assert.equal(store.people.size, 0);
});

test("a mistyped code never starts an account", async () => {
  const { profiles, store } = make(),
    only = { only: true, name: "Ann", copy: { xp: 500, coins: 500 } };
  assert.equal(await profiles.open(code(1), only), null);
  assert.equal(await profiles.open("ABCD", only), null);
  assert.equal(profiles.live.size, 0);
  // Known because someone plays on it right now, ...
  const who = await profiles.open(code(1));
  assert.equal(await profiles.open(code(1), only), who);
  // ... or because it was stored once.
  profiles.round(who, WON);
  await profiles.flush();
  const later = make({ store }).profiles;
  store.calls.length = 0;
  assert.equal(await later.open(code(1), only), who);
  assert.equal(later.view(who).coins, roundCoins(WON));
  assert.deepEqual(store.calls, ["load"], "asked once");
  // Nobody can tell while the database is away.
  store.down = true;
  assert.equal(await later.open(code(2), only), false);
  store.down = false;
  store.slow.load = 60;
  const hasty = make({ store, patience: 20 }).profiles;
  assert.equal(await hasty.open(code(2), only), false);
  assert.equal(hasty.live.size, 0);
});
test("a new device and a typed code may arrive at the same moment", async () => {
  const { profiles, store } = make();
  store.slow.load = 10;
  const [typed, own] = await Promise.all([
    profiles.open(code(1), { only: true }),
    profiles.open(code(1), { name: "Ann" }),
  ]);
  assert.equal(typed, own);
  assert.equal(profiles.get(own).refs, 2);
});

test("rounds pay what the catalog says, in lines that add up", async () => {
  const { profiles } = make(),
    who = await profiles.open(code(1));
  let coins = 0;
  for (const r of [
    WON,
    { ...WON, show: true },
    { ...WON, difficulty: "hard" },
    { ...WON, difficulty: "easy", points: 1, won: false },
    { ...WON, points: 0, won: false },
    { points: 0, won: false, rivals: 0, difficulty: "hard" },
  ]) {
    const gain = profiles.round(who, r),
      due = roundCoins(r) + (r.show ? BONUS.show : 0);
    assert.equal(gain.coins, due);
    assert.equal(gain.xp, due);
    assert.equal(
      gain.lines.reduce((s, l) => s + l.coins, 0),
      due,
    );
    assert.ok(gain.lines.every((l) => l.text && l.coins > 0));
    coins += due;
  }
  const v = profiles.view(who);
  assert.equal(v.coins, coins);
  assert.equal(v.xp, coins);
  assert.equal(v.level, levelOf(coins));
  assert.deepEqual(v.stats, { rounds: 6, wins: 3, shows: 1 });
});
test("no result, however odd, breaks the purse", async () => {
  const { profiles } = make(),
    who = await profiles.open(code(1)),
    most = roundCoins({ ...WON, difficulty: "hard" }) + BONUS.show;
  for (const r of [
    undefined,
    null,
    5,
    "x",
    {},
    { points: NaN, rivals: 4 },
    { points: Infinity, rivals: Infinity, won: 1, show: 1 },
    { points: -50, rivals: -3, won: true, show: true },
    { points: 1e9, rivals: 11, won: "yes" },
    { points: 2.7, rivals: 3.5, difficulty: "constructor" },
    { points: "15", rivals: "11", difficulty: "__proto__" },
  ]) {
    const { coins } = profiles.round(who, r);
    assert.ok(Number.isInteger(coins) && coins > 0 && coins <= most, `${r}`);
  }
  const { stats } = profiles.view(who);
  assert.equal(stats.rounds, 11);
  assert.deepEqual([stats.wins, stats.shows], [1, 0], "only against rivals");
  assert.equal(profiles.round(who, { ...WON, points: 99 }).coins, 50);
  assert.equal(POINTS[0], 15);
});
test("levels open the shop's better items", async () => {
  const { profiles } = make(),
    who = await profiles.open(code(1)),
    opened = [];
  let level = 1;
  while (level < 12) {
    const gain = profiles.round(who, WON);
    assert.equal(gain.levelUp, gain.level > level);
    assert.equal(profiles.badge(who).level, gain.level);
    if (!gain.levelUp) assert.deepEqual(gain.unlocked, []);
    opened.push(...gain.unlocked);
    level = gain.level;
  }
  const locked = KINDS.flatMap((kind) =>
    CATALOG[kind]
      .filter((i) => i.level)
      .map(({ id, name }) => ({ kind, id, name })),
  );
  const order = (list) => list.map((i) => i.kind + i.id).sort();
  assert.deepEqual(order(opened), order(locked));
  assert.ok(opened[0].name);
});
test("the warm-up pays once", async () => {
  const { profiles } = make(),
    who = await profiles.open(code(1));
  assert.equal(profiles.practice(who).coins, BONUS.practice);
  assert.ok(profiles.view(who).practiced);
  assert.equal(profiles.practice(who), null);
  assert.equal(profiles.view(who).coins, BONUS.practice);
});

test("buying takes the coins, puts the item on, and works only once", async () => {
  const { profiles } = make(),
    who = await profiles.open(code(1)),
    { price } = item("hat", "cap");
  give(profiles, who, { coins: price + 5, xp: price + 5 });
  assert.deepEqual(profiles.buy(who, "hat", "cap"), { ok: true });
  const v = profiles.view(who);
  assert.equal(v.coins, 5);
  assert.equal(v.xp, price + 5, "levels are never spent");
  assert.deepEqual(v.owned, { colour: [], hat: ["cap"], dance: [] });
  assert.deepEqual(v.look, { ...PLAIN, hat: "cap" });

  const refuse = (kind, id, why) => {
    const { coins, owned, look } = profiles.view(who),
      r = profiles.buy(who, kind, id);
    assert.deepEqual(Object.keys(r), ["error"]);
    assert.match(r.error, why);
    const after = profiles.view(who);
    assert.deepEqual(
      [after.coins, after.owned, after.look],
      [coins, owned, look],
    );
  };
  give(profiles, who, { coins: 1e6 });
  refuse("hat", "cap", /already have/);
  refuse("hat", "none", /free/);
  refuse("hat", "crown", /^Reach level 12 first\.$/);
  for (const [kind, id] of [
    ["hat", "nothing"],
    ["hat", "__proto__"],
    ["hat", "constructor"],
    ["hat", ["cap"]],
    ["hat", null],
    ["shoes", "cap"],
    ["__proto__", "cap"],
    ["constructor", "name"],
    [["hat"], "beanie"],
    [undefined, undefined],
  ])
    refuse(kind, id, /not in the shop/);
  const dear = item("hat", "beanie").price;
  give(profiles, who, { coins: dear - 1 });
  refuse("hat", "beanie", /^You need 1 more coin\.$/);
  give(profiles, who, { coins: 0 });
  refuse("hat", "beanie", new RegExp(`^You need ${dear} more coins\\.$`));
});
test("only free and owned things can be worn", async () => {
  const { profiles } = make(),
    who = await profiles.open(code(1));
  give(profiles, who, { coins: 1000, xp: 1000 });
  profiles.buy(who, "hat", "cap");
  profiles.buy(who, "colour", "royal");
  assert.deepEqual(profiles.wear(who, { hat: "none", dance: "clap" }), {
    ok: true,
  });
  const worn = { colour: "royal", hat: "none", dance: "clap" };
  assert.deepEqual(profiles.view(who).look, worn);
  assert.deepEqual(profiles.wear(who, {}), { ok: true });
  for (const [look, why] of [
    [{ colour: "own", hat: "crown" }, /^Buy “Winner's crown” first\.$/],
    [{ hat: "wig" }, /does not exist/],
    [{ hat: null }, /does not exist/],
    [{ hat: "__proto__" }, /does not exist/],
    [{ colour: ["own"] }, /does not exist/],
    [null, /does not exist/],
    ["hat", /does not exist/],
  ]) {
    assert.match(profiles.wear(who, look).error, why);
    assert.deepEqual(profiles.view(who).look, worn, "all or nothing");
  }
  assert.deepEqual(profiles.wear(who, { hat: "cap", shoes: "x" }), {
    ok: true,
  });
  assert.deepEqual(profiles.badge(who).look, { ...worn, hat: "cap" });
});
test("everyone can wave, dances have to be bought", async () => {
  const { profiles } = make(),
    who = await profiles.open(code(1));
  for (const e of [...FREE_EMOTES, "cheer"]) {
    assert.ok(profiles.canPlay(who, e));
    assert.ok(profiles.canPlay(null, e));
  }
  for (const e of [
    "groove",
    "none",
    "x",
    "__proto__",
    null,
    undefined,
    ["wave"],
  ])
    assert.equal(profiles.canPlay(who, e), false);
  give(profiles, who, { coins: 500 });
  profiles.buy(who, "dance", "groove");
  assert.ok(profiles.canPlay(who, "groove"));
  assert.equal(profiles.canPlay("nobody", "groove"), false);
});

test("the daily challenge pays once a day, more for every day in a row", async () => {
  const { profiles, clock } = make(),
    who = await profiles.open(code(1));
  for (let day = 1; day <= 7; day++) {
    const date = profiles.today,
      gain = await profiles.daily(who, date, 60.126);
    assert.equal(gain.coins, BONUS.daily + BONUS.streak * Math.min(5, day));
    assert.equal(gain.lines.length, 2);
    assert.deepEqual(profiles.view(who).daily, {
      last: date,
      streak: day,
      best: 60.13,
    });
    // As often as they like; only the best time counts.
    assert.equal(await profiles.daily(who, date, 70), null);
    assert.equal(profiles.view(who).daily.best, 60.13);
    assert.equal(await profiles.daily(who, date, 50 - day), null);
    assert.equal(profiles.view(who).daily.best, 50 - day);
    clock.t += DAY;
  }
  assert.equal(profiles.view(who).daily.streak, 7, "still alive");
  assert.equal(profiles.view(who).daily.best, null, "nothing yet today");
  clock.t += DAY;
  assert.equal(profiles.view(who).daily.streak, 0, "a day was missed");
  const gain = await profiles.daily(who, profiles.today, 61);
  assert.equal(gain.coins, BONUS.daily + BONUS.streak);
  assert.equal(profiles.view(who).daily.streak, 1);
});
test("a run that ends after midnight counts for the day it began", async () => {
  const { profiles, clock } = make(),
    [a, b] = [await profiles.open(code(1)), await profiles.open(code(2))];
  clock.t = Date.parse(TODAY + "T00:01:00Z");
  assert.ok(await profiles.daily(a, YESTERDAY, 55));
  assert.equal(profiles.view(a).daily.last, YESTERDAY);
  assert.equal((await profiles.board(YESTERDAY, a)).me.time, 55);
  assert.equal((await profiles.board(TODAY, a)).me, null);
  const next = await profiles.daily(a, TODAY, 50);
  assert.equal(next.coins, BONUS.daily + 2 * BONUS.streak, "two in a row");
  // Today's was already done on another device when yesterday's came in.
  await profiles.daily(b, TODAY, 44);
  assert.ok(await profiles.daily(b, YESTERDAY, 66));
  assert.deepEqual(profiles.view(b).daily, {
    last: TODAY,
    streak: 2,
    best: 44,
  });
  assert.equal(await profiles.daily(b, YESTERDAY, 65), null, "paid already");
  assert.equal((await profiles.board(YESTERDAY, b)).me.time, 65);
  // Any other day is out of the question.
  for (const date of ["2026-12-20", "2026-12-23", "today", null, NaN, {}])
    assert.equal(await profiles.daily(a, date, 50), null);
  for (const time of [NaN, 0, -3, Infinity, "42", null, undefined, 3601])
    assert.equal(await profiles.daily(a, TODAY, time), null);
  assert.equal(profiles.view(a).daily.best, 50);
});

test("the board: fastest first, your own place, nothing private", async () => {
  const { profiles } = make(),
    all = [];
  for (let i = 0; i < 130; i++) {
    all.push(await profiles.open(code(i), { name: "Runner " + i }));
    await profiles.daily(all[i], TODAY, 200 - i);
  }
  const top = await profiles.board(TODAY, all[129], 3);
  assert.deepEqual(top.rows[0], {
    place: 1,
    name: "Runner 129",
    level: 1,
    look: PLAIN,
    time: 71,
    me: true,
  });
  assert.deepEqual(
    top.rows.map((r) => [r.place, r.time, r.me]),
    [
      [1, 71, true],
      [2, 72, false],
      [3, 73, false],
    ],
  );
  assert.deepEqual([top.date, top.count], [TODAY, 130]);
  assert.deepEqual(top.me, { place: 1, time: 71 });
  // Below the rows that are shown, and below those that are kept at hand.
  for (const i of [100, 0])
    assert.deepEqual((await profiles.board(TODAY, all[i])).me, {
      place: 130 - i,
      time: 200 - i,
    });
  assert.equal((await profiles.board(TODAY, null)).me, null);
  assert.equal((await profiles.board(TODAY)).rows.length, 20);
  for (const limit of [0, -1, NaN, "5", null])
    assert.equal((await profiles.board(TODAY, null, limit)).rows.length, 20);
  assert.equal((await profiles.board(TODAY, null, 1e9)).rows.length, 100);
  assert.doesNotMatch(JSON.stringify(top), /[0-9a-f]{64}/);
  // Days that are not kept, or do not exist.
  for (const date of ["2026-12-23", "2026-13-40", "x", null, {}])
    assert.equal((await profiles.board(date, null)).date, TODAY);
  assert.deepEqual(await profiles.board("2025-01-01", all[0]), {
    date: "2025-01-01",
    rows: [],
    me: null,
    count: 0,
  });
});
test("a new name, outfit or level shows on the board at once", async () => {
  const { profiles } = make(),
    who = await profiles.open(code(1), { name: "Ann" });
  give(profiles, who, { coins: 500, xp: xpFor(2) - 20 });
  await profiles.daily(who, TODAY, 50);
  profiles.rename(who, "Ann <b>Lee</b>");
  profiles.buy(who, "hat", "cap");
  const [row] = (await profiles.board(TODAY, who)).rows;
  assert.equal(row.name, "Ann bLee/b");
  assert.equal(row.look.hat, "cap");
  assert.equal(row.level, 2);
  profiles.rename(who, Buffer.from("YXNzaG9sZQ==", "base64").toString());
  assert.equal((await profiles.board(TODAY, who)).rows[0].name, "Player");
  assert.notEqual(profiles.view(who).name, "Player");
  profiles.rename(who, undefined);
  assert.equal(profiles.view(who).name, "Player");
});
test("the board right after a run has the new time, however slow the store", async () => {
  const { profiles, store } = make({ patience: 50 }),
    who = await profiles.open(code(1)),
    rival = await profiles.open(code(2));
  await profiles.daily(rival, TODAY, 60);
  await profiles.board(TODAY, rival);
  for (const [time, place] of [
    [70, 2],
    [50, 1],
  ]) {
    const { promise, resolve } = Promise.withResolvers();
    store.slow.addDaily = promise;
    // Nobody waits long for their coins, but the board waits for the time.
    await profiles.daily(who, TODAY, time);
    assert.equal(profiles.view(who).daily.best, time);
    const asked = profiles.board(TODAY, who);
    resolve();
    const board = await asked;
    assert.deepEqual(board.me, { place, time });
    assert.equal(board.count, 2);
    assert.equal(board.rows[place - 1].me, true);
  }
  // A quick store has filed it before daily() answers.
  store.slow = {};
  await profiles.daily(who, TODAY, 45);
  assert.equal((await store.dailyRank(TODAY, who)).time, 45);
});
test("many can look at the board without many questions to the store", async () => {
  const { profiles, store, clock } = make(),
    who = await profiles.open(code(1));
  await profiles.daily(who, TODAY, 50);
  store.calls.length = 0;
  await Promise.all(
    Array.from({ length: 50 }, () => profiles.board(TODAY, who)),
  );
  assert.deepEqual(store.calls.sort(), ["daily", "dailyCount"]);
  clock.t += MINUTE;
  await profiles.board(TODAY, who);
  assert.equal(store.calls.length, 4);
  store.down = true;
  clock.t += MINUTE;
  assert.match((await profiles.board(TODAY, who)).error, /not available/);
  store.down = false;
  assert.equal((await profiles.board(TODAY, who)).rows.length, 1);
});

test("two devices on one account share one purse", async () => {
  const { profiles, store } = make();
  store.slow.load = 5;
  const [a, b] = await Promise.all([
    profiles.open(code(1), { name: "Ann" }),
    profiles.open(code(1), { name: "Other" }),
  ]);
  assert.equal(a, b);
  assert.deepEqual(store.calls, ["load"]);
  give(profiles, a, { coins: 200, xp: 200 });
  assert.ok(profiles.buy(a, "hat", "cap").ok);
  assert.match(profiles.buy(b, "hat", "cap").error, /already/);
  assert.equal(profiles.view(b).coins, 200 - item("hat", "cap").price);
  // Finished on both within the same moment: paid once.
  const gains = await Promise.all([
    profiles.daily(a, TODAY, 50),
    profiles.daily(b, TODAY, 48),
  ]);
  assert.equal(gains.filter(Boolean).length, 1);
  assert.deepEqual((await profiles.board(TODAY, a)).me, { place: 1, time: 48 });
  profiles.close(a);
  assert.equal(profiles.get(b).refs, 1);
  assert.ok(profiles.round(b, WON));
  profiles.close(b);
  profiles.close(b);
  assert.equal(profiles.get(b).refs, 0);
});

test("coins that come after the connection was lost are still paid", async () => {
  const { profiles, store, clock } = make(),
    who = await profiles.open(code(1), { name: "Ann" });
  profiles.close(who);
  // Even to someone who had nothing before.
  assert.equal(profiles.round(who, WON).coins, roundCoins(WON));
  assert.ok(profiles.practice(who));
  assert.ok(await profiles.daily(who, TODAY, 50));
  const { coins, level } = profiles.view(who);
  assert.equal(profiles.badge(who).level, level);
  await profiles.sweep();
  assert.equal((await store.load(who)).coins, coins);
  clock.t += 4 * MINUTE;
  await profiles.sweep();
  assert.ok(profiles.round(who, WON), "four minutes later");
  await profiles.sweep();
  clock.t += 6 * MINUTE;
  await profiles.sweep();
  assert.equal(profiles.live.size, 0, "but not forever");
  for (const nobody of [who, undefined, null, "", "x", {}, "__proto__"]) {
    assert.equal(profiles.round(nobody, WON), null);
    assert.equal(profiles.practice(nobody), null);
    assert.equal(await profiles.daily(nobody, TODAY, 50), null);
    assert.equal(profiles.badge(nobody), null);
    assert.equal(profiles.view(nobody), null);
    assert.ok(profiles.buy(nobody, "hat", "cap").error);
    assert.ok(profiles.wear(nobody, { hat: "none" }).error);
    profiles.rename(nobody, "x");
    profiles.close(nobody);
  }
  await profiles.open(code(1));
  assert.equal(profiles.view(who).coins, coins + roundCoins(WON));
  assert.equal(profiles.view(who).name, "Ann");
});
test("those who only had a look leave the memory, sooner in a crowd", async () => {
  const { profiles, store, clock } = make();
  for (let i = 0; i < 5200; i++)
    profiles.close(await profiles.open(code(i), { name: "Visitor" }));
  const guest = await profiles.open(code(7777));
  clock.t += 4000;
  await profiles.sweep();
  assert.equal(profiles.live.size, 5000);
  assert.ok(profiles.view(guest), "never someone who is still here");
  clock.t += 6 * MINUTE;
  await profiles.sweep();
  assert.deepEqual([...profiles.live.keys()], [guest]);
  assert.equal(profiles.due.size, 0);
  assert.equal(store.people.size, 0);
});

test("a server that forgot believes the device, within limits", async () => {
  const theirs = {
      name: "Ann",
      avatar: 2,
      coins: 340,
      xp: 1200,
      level: 7,
      owned: { colour: ["royal"], hat: ["cap", "tophat"], dance: ["groove"] },
      look: { colour: "royal", hat: "tophat", dance: "groove" },
      practiced: true,
      quests: { date: null, done: {} },
      daily: { last: TODAY, streak: 4, best: 50 },
      stats: { rounds: 30, wins: 4, shows: 1 },
    },
    { profiles, store } = make(),
    who = await profiles.open(code(1), { copy: theirs });
  assert.deepEqual(plain(profiles.view(who)), {
    ...theirs,
    level: levelOf(1200),
    daily: { last: TODAY, streak: 4, best: null },
    stats: { rounds: 0, wins: 0, shows: 0 },
  });
  assert.equal(profiles.practice(who), null);
  assert.equal(await profiles.daily(who, TODAY, 60), null, "had its bonus");
  assert.equal((await profiles.board(TODAY, who)).me.time, 60);
  await profiles.flush();
  assert.equal((await store.load(who)).coins, 340);
  // Once there is a profile, the copy is not looked at any more.
  const again = make({ store }).profiles;
  await again.open(code(1), { copy: { ...theirs, coins: 2999, xp: 3000 } });
  assert.equal(again.view(who).coins, 340);
  // A real database is never told what to think.
  const strict = make({ durable: true }).profiles;
  await strict.open(code(1), { copy: theirs });
  assert.equal(strict.view(who).coins, 0);
});
test("days in a row survive a server that forgot, for whoever kept coming", async () => {
  const streakOf = async (daily, durable) => {
    const { profiles, store } = make({ durable, patience: 30 });
    store.down = durable;
    const copy = { xp: 100, coins: 5, daily },
      who = await profiles.open(code(1), { copy });
    return profiles.view(who).daily.streak;
  };
  const before = dayOf(Date.parse(YESTERDAY) - 864e5),
    after = dayOf(Date.parse(TODAY) + 864e5);
  assert.equal(await streakOf({ last: YESTERDAY, streak: 3 }), 3);
  assert.equal(await streakOf({ last: TODAY, streak: 99 }), 5);
  assert.equal(await streakOf({ last: before, streak: 3 }), 0);
  assert.equal(await streakOf({ last: after, streak: 3 }), 0);
  // With a database there is a better witness than the device.
  assert.equal(await streakOf({ last: YESTERDAY, streak: 3 }, true), 0);
  assert.equal(await streakOf({ last: TODAY, streak: 3 }, true), 1);
});
test("a forged copy gets no more than an honest one", async () => {
  const all = Object.fromEntries(
      KINDS.map((k) => [k, CATALOG[k].map((i) => i.id)]),
    ),
    open = async (copy) => {
      const { profiles } = make(),
        who = await profiles.open(code(1), { copy });
      return profiles.view(who);
    };
  const rich = await open({ coins: 1e12, xp: 1e12, owned: all, look: 5 });
  assert.equal(rich.coins, 3000);
  assert.equal(rich.level, 12);
  assert.equal(rich.xp, xpFor(12));
  assert.deepEqual(rich.look, PLAIN);
  assert.ok(!rich.owned.hat.includes("none"), "only bought things are listed");
  const early = await open({ coins: 900, xp: 10, owned: all });
  assert.equal(early.coins, 10, "nobody has more than they ever earned");
  assert.ok(!early.owned.hat.includes("crown"));
  for (const copy of [
    5,
    "x",
    [],
    [[]],
    JSON.parse('{"__proto__": {"coins": 5}, "xp": -5}'),
    { coins: NaN, xp: "900", owned: "hat", daily: 3, stats: [] },
    { xp: -1, coins: 50, owned: { hat: { includes: 1 }, dance: "groove" } },
    { owned: { hat: ["wig", {}, null, "__proto__"] }, look: { hat: "wig" } },
    { look: { hat: "crown" }, name: { a: 1 }, avatar: -1, practiced: 1 },
  ]) {
    const v = await open(copy);
    assert.deepEqual([v.coins, v.xp, v.name, v.avatar], [0, 0, "Player", null]);
    assert.deepEqual([v.look, v.practiced], [PLAIN, false]);
    assert.deepEqual(v.owned, { colour: [], hat: [], dance: [] });
  }
  const twice = await open({ xp: 900, owned: { hat: ["cap", "cap"] } });
  assert.deepEqual(twice.owned.hat, ["cap"]);
  const halves = await open({ xp: 900.7, coins: 20.9 });
  assert.deepEqual([halves.xp, halves.coins], [900, 20]);
});

test("forgetting someone deletes everything, also what was on its way", async () => {
  const { profiles, store } = make(),
    who = await profiles.open(code(1), { name: "Ann" }),
    other = await profiles.open(code(2));
  await profiles.daily(who, TODAY, 50);
  await profiles.daily(other, TODAY, 60);
  store.slow = { save: 20, remove: 20 };
  profiles.round(who, WON);
  profiles.save(profiles.get(who));
  profiles.round(who, WON);
  // Twice in a row, and someone comes back while it is under way.
  const jobs = [profiles.forget(who), profiles.forget(who)];
  assert.equal(profiles.view(who), null);
  assert.equal(profiles.round(who, WON), null);
  profiles.close(who);
  const back = profiles.open(code(1), { name: "Bea" });
  assert.deepEqual(await Promise.all(jobs), [{ ok: true }, { ok: true }]);
  assert.equal(await back, who);
  assert.deepEqual(
    [profiles.view(who).coins, profiles.view(who).name],
    [0, "Bea"],
  );
  await profiles.flush();
  assert.deepEqual([...store.people.keys()], [other]);
  const board = await profiles.board(TODAY, who);
  assert.deepEqual([board.count, board.me, board.rows.length], [1, null, 1]);
  assert.deepEqual(await profiles.forget("nobody"), { ok: true });
  assert.deepEqual(await profiles.forget(null), { ok: true });
});
test("after forgetting, other devices go on with an empty account", async () => {
  const { profiles, store } = make(),
    who = await profiles.open(code(1), { name: "Ann" });
  await profiles.open(code(1));
  await profiles.daily(who, TODAY, 50);
  await profiles.flush();
  // As the server does it: delete, then close this connection.
  assert.ok((await profiles.forget(who)).ok);
  profiles.close(who);
  assert.deepEqual(profiles.view(who).daily, {
    last: null,
    streak: 0,
    best: null,
  });
  assert.equal(profiles.view(who).name, "Player");
  assert.ok(profiles.round(who, WON), "the other one still plays");
  await profiles.flush();
  assert.equal((await store.load(who)).coins, roundCoins(WON));
  assert.equal((await profiles.board(TODAY, who)).count, 0);
  assert.ok((await profiles.forget(who)).ok);
  profiles.close(who);
  assert.equal(profiles.live.size, 0);
  assert.equal(await profiles.open(code(1), { only: true }), null);
});
test("when forgetting fails, nothing is lost and it can be tried again", async () => {
  const { profiles, store } = make(),
    who = await profiles.open(code(1));
  profiles.round(who, WON);
  await profiles.flush();
  store.down = true;
  profiles.round(who, WON);
  assert.match((await profiles.forget(who)).error, /Try again/);
  assert.equal(profiles.view(who).coins, 2 * roundCoins(WON));
  store.down = false;
  await profiles.flush();
  assert.equal((await store.load(who)).coins, 2 * roundCoins(WON));
  assert.ok((await profiles.forget(who)).ok);
  assert.equal(await store.load(who), null);
});

test("a database that is away when someone comes costs them nothing", async () => {
  const kept = {
      name: "Ann",
      coins: 1000,
      xp: 1500,
      owned: { hat: ["cap"] },
      look: { hat: "cap" },
      daily: { last: YESTERDAY, streak: 3, best: 44 },
      stats: { rounds: 9, wins: 1, shows: 0 },
    },
    { profiles, store } = make({ durable: true, patience: 30 }),
    who = await make().profiles.open(code(1));
  await store.save(who, kept);
  for (const outage of ["down", "slow"]) {
    if (outage === "down") store.down = true;
    else store.slow.load = 60;
    const { coins, stats } = await FileStore.prototype.load.call(store, who);
    // Meanwhile they see what their device remembers.
    await profiles.open(code(1), { copy: { ...kept, coins: 700 } });
    assert.equal(profiles.view(who).coins, 700);
    assert.equal(profiles.view(who).look.hat, "cap");
    profiles.round(who, WON);
    assert.ok(profiles.buy(who, "hat", "beanie").ok);
    if (outage === "down") {
      await profiles.sweep();
      const now = await FileStore.prototype.load.call(store, who);
      assert.equal(now.coins, coins, "never saved over");
      assert.ok(await profiles.daily(who, TODAY, 40), "paid all the same");
      assert.match((await profiles.board(TODAY, who)).error, /not available/);
    }
    store.down = false;
    store.slow = {};
    await profiles.flush();
    const v = profiles.view(who),
      earned =
        roundCoins(WON) + (outage === "down" ? BONUS.daily + BONUS.streak : 0);
    assert.equal(v.coins, coins + earned, "their coins and the new ones");
    assert.deepEqual(v.owned.hat, ["cap"], "what they bought is undone");
    assert.equal(v.stats.rounds, stats.rounds + 1);
    assert.deepEqual(v.daily, { last: TODAY, streak: 4, best: 40 });
    assert.equal((await store.load(who)).coins, v.coins);
    profiles.live.clear();
  }
});
test("visitors during an outage do not pile up in memory", async () => {
  const { profiles, store, clock } = make({ durable: true }),
    copy = { xp: 500, coins: 300 };
  store.down = true;
  for (let i = 0; i < 20; i++)
    profiles.close(await profiles.open(code(i), { copy, name: "V" }));
  const who = await profiles.open(code(99), { copy });
  profiles.round(who, WON);
  profiles.close(who);
  for (let i = 0; i < 3; i++) {
    clock.t += 3 * MINUTE;
    await profiles.sweep();
  }
  assert.deepEqual([...profiles.live.keys()], [who], "only who earned coins");
  store.down = false;
  await profiles.flush();
  assert.equal((await store.load(who)).coins, roundCoins(WON));
});
test("what could not be saved is tried again, less and less often", async () => {
  const { profiles, store } = make({ wait: 1000 }),
    all = [];
  for (let i = 0; i < 10; i++) all.push(await profiles.open(code(i)));
  for (const who of all) profiles.round(who, WON);
  store.down = true;
  store.calls.length = 0;
  await profiles.sweep();
  assert.ok(store.calls.length <= 5, "three failures are enough");
  assert.equal(profiles.due.size, 10);
  const pauses = [];
  for (let i = 0; i < 7; i++) {
    pauses.push(profiles.pause);
    await profiles.sweep();
  }
  assert.deepEqual(pauses, [2e3, 4e3, 8e3, 16e3, 32e3, 60e3, 60e3]);
  // Changes made in the meantime are part of it.
  profiles.round(all[0], WON);
  store.down = false;
  await profiles.sweep();
  assert.equal(profiles.pause, 1000);
  assert.equal(profiles.due.size, 0);
  assert.equal(store.people.size, 10);
  assert.equal((await store.load(all[0])).stats.rounds, 2);
});
test("saving goes by itself, a few seconds after a change", async () => {
  const { profiles, store } = make({ wait: 20 }),
    who = await profiles.open(code(1));
  for (let i = 0; i < 5; i++) profiles.round(who, WON);
  assert.equal(store.people.size, 0, "not at once");
  for (let i = 0; i < 200 && !store.people.size; i++) await sleep(10);
  assert.equal((await store.load(who)).stats.rounds, 5);
  assert.equal(store.calls.filter((c) => c === "save").length, 1);
});
test("an older state never lands last", async () => {
  const { profiles, store } = make(),
    who = await profiles.open(code(1)),
    p = profiles.get(who),
    { promise, resolve } = Promise.withResolvers(),
    writes = [];
  store.slow.save = promise;
  for (let i = 0; i < 3; i++) {
    profiles.round(who, WON);
    writes.push(profiles.save(p));
    await sleep(1);
  }
  profiles.round(who, WON);
  resolve();
  assert.deepEqual(await Promise.all(writes), [true, true, true]);
  assert.equal(store.peak, 1, "one write at a time");
  assert.equal((await store.load(who)).stats.rounds, 4);
  // Closing the server waits for what is under way and saves the rest.
  store.slow.save = 20;
  profiles.save(p);
  profiles.round(who, WON);
  await profiles.flush();
  assert.equal((await store.load(who)).stats.rounds, 5);
});

describe("signing in", () => {
  const GUEST = "ABCD-EFGH-JKLM-NPQR",
    GOOGLE = "ZZZZ-YYYY-XXXX-WWWW",
    DATE = "2026-12-22",
    setup = async () => {
      const store = new FileStore(),
        profiles = new Profiles(store, {
          now: () => Date.parse(DATE + "T12:00:00Z"),
          wait: 5,
        }),
        guest = await profiles.open(GUEST, { name: "Ann", avatar: 2 });
      return { store, profiles, guest };
    };
  it("brings along what a guest had, once", async () => {
    const { store, profiles, guest } = await setup();
    await profiles.daily(guest, DATE, 50);
    const { coins } = profiles.view(guest),
      who = await profiles.open(GOOGLE, { name: "Ann" });
    assert.deepEqual(await profiles.adopt(GUEST, who), {
      moved: true,
      pending: false,
    });
    assert.equal(profiles.view(who).coins, coins);
    assert.equal(profiles.view(who).avatar, 2);
    assert.equal(profiles.view(guest).coins, 0);
    assert.equal(await store.load(guest), null);
    assert.equal((await store.load(who)).coins, coins);
    // The time on today's board changes hands as well.
    assert.deepEqual(
      (await store.daily(DATE, 9)).map((r) => [r.id, r.time]),
      [[who, 50]],
    );
    // And it does not work twice.
    assert.deepEqual(await profiles.adopt(GUEST, who), { left: false });
    assert.equal(profiles.view(who).coins, coins);
    await profiles.flush();
  });
  it("leaves both alone when both have played", async () => {
    const { profiles, guest } = await setup(),
      who = await profiles.open(GOOGLE);
    profiles.practice(guest);
    profiles.round(who, { points: 5, rivals: 3 });
    const before = [profiles.view(guest), profiles.view(who)];
    assert.deepEqual(await profiles.adopt(GUEST, who), { left: true });
    assert.deepEqual([profiles.view(guest), profiles.view(who)], before);
    for (const key of [GOOGLE, "nonsense", null, { a: 1 }, "2222222222222222"])
      assert.deepEqual(await profiles.adopt(key, who), {});
    await profiles.flush();
  });
  it("two devices at once move it only once", async () => {
    const { profiles, guest } = await setup();
    profiles.practice(guest);
    const { coins } = profiles.view(guest),
      a = await profiles.open(GOOGLE),
      b = await profiles.open("ZZZZ-YYYY-XXXX-VVVV"),
      done = await Promise.all([
        profiles.adopt(GUEST, a),
        profiles.adopt(GUEST, b),
        profiles.adopt(GUEST, a),
      ]);
    assert.equal(done.filter((r) => r.moved).length, 1);
    assert.equal(profiles.view(a).coins + profiles.view(b).coins, coins);
    await profiles.flush();
  });
  it("waits for a database that is away, and loses nothing", async () => {
    const { store, profiles, guest } = await setup();
    profiles.practice(guest);
    await profiles.flush();
    const { coins } = profiles.view(guest),
      who = await profiles.open(GOOGLE),
      { save, remove } = store,
      away = async () => {
        throw Error("away");
      };
    profiles.patience = 60;
    store.save = store.remove = away;
    assert.deepEqual(await profiles.adopt(GUEST, who), {
      moved: true,
      pending: true,
    });
    assert.equal(profiles.view(who).coins, coins);
    // Until it is safe somewhere else, the old account is not deleted.
    assert.equal((await store.load(guest)).coins, coins);
    // A round the guest was still in pays out now.
    const more = profiles.round(guest, { points: 5, rivals: 3 }).coins;
    store.save = save;
    for (let i = 0; i < 200 && !(await store.load(who)); i++) await sleep(10);
    assert.equal((await store.load(guest)).coins, coins);
    store.remove = remove;
    for (let i = 0; i < 300 && (await store.load(guest)); i++) await sleep(10);
    assert.equal(await store.load(guest), null);
    await profiles.flush();
    assert.equal((await store.load(who)).coins, coins + more);
    assert.equal(profiles.view(who).coins, coins + more);
  });
  it("finds a guest whom the server forgot on their device", async () => {
    const { profiles } = await setup(),
      who = await profiles.open(GOOGLE);
    assert.deepEqual(
      await profiles.adopt("QQQQ-WWWW-EEEE-RRRR", who, { coins: 90, xp: 90 }),
      { moved: true, pending: false },
    );
    assert.equal(profiles.view(who).coins, 90);
    await profiles.flush();
  });
});
