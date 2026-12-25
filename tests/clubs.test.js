// Ranked play, clubs and notifications.
import test from "node:test";
import assert from "node:assert/strict";
import { FileStore } from "../server/store.js";
import { Profiles } from "../server/profiles.js";
import { Social } from "../server/social.js";
import { Clubs } from "../server/clubs.js";
import { Push, cleanSubscription } from "../server/push.js";
import { Room } from "../server/room.js";
import { newBrain } from "../server/bots.js";
import { TICK } from "../shared/sim.js";
import { RANKS, change, levelFor, rankOf, ranked } from "../shared/ranked.js";
import { CLUB_SIZE, PRIZES, cleanFlag, flagSvg } from "../shared/clubs.js";
import { client, startServer } from "./helpers.js";

const SIGNS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
  key = (n) => "ABCDEFGHJKLMNP" + SIGNS[n >> 5] + SIGNS[n & 31],
  DAY = 864e5;
function make() {
  const clock = { t: Date.parse("2027-02-10T12:00:00Z") },
    store = new FileStore(),
    profiles = new Profiles(store, { now: () => clock.t }),
    told = [],
    social = new Social(store, profiles, {
      tell: (...a) => told.push(a),
    }),
    clubs = (social.clubs = new Clubs(social, profiles, () => clock.t)),
    come = async (n, name) => {
      const who = await profiles.open(key(n), { name: name ?? "P" + n });
      return { who, tag: await social.arrive(who, "s" + n) };
    };
  return { clock, store, profiles, social, clubs, told, come };
}

test("ranks: three steps each, and Champion without an end", () => {
  assert.equal(rankOf(0).name, "Bronze III");
  assert.equal(rankOf(299).name, "Bronze I");
  assert.equal(rankOf(300).name, "Silver III");
  assert.equal(rankOf(1499).name, "Diamond I");
  assert.deepEqual([rankOf(1730).name, rankOf(1730).at], ["Champion", 230]);
  assert.equal(rankOf(-5).name, "Bronze III");
  assert.deepEqual([0, 500, 1200].map(levelFor), ["easy", "normal", "hard"]);
});
test("a match moves the rating by its place, harder at the top", () => {
  for (const rp of [0, 250, 700, 1600]) {
    const all = Array.from({ length: 12 }, (_, i) => change(rp, i + 1, 12));
    for (let i = 1; i < 12; i++) assert.ok(all[i] <= all[i - 1]);
    assert.ok(all[0] > 15 && all[11] <= 0, `${rp}: ${all}`);
    assert.ok(rp + all[11] >= 0);
  }
  assert.ok(change(1600, 6, 12) < change(700, 6, 12));
  assert.equal(change(5, 12, 12), -5);
  assert.equal(change(100, 1, 1), 0, "alone there is nothing to win");
  // Middling players climb to about Gold, not to the top.
  let rp = 0;
  for (let i = 0; i < 3000; i++) rp += change(rp, 1 + ((i * 7) % 12), 12);
  assert.ok(rp > 200 && rp < 1000, String(rp));
});
test("a new season starts half way down and pays for the best rank", async () => {
  const { profiles, clock, come } = make(),
    { who } = await come(1);
  for (let i = 0; i < 25; i++) profiles.rate(who, { place: 1, field: 12 });
  const { ranked: r } = profiles.view(who);
  assert.ok(r.rp > 600 && r.games === 25 && r.wins === 25 && r.best === r.rp);
  clock.t += 25 * DAY;
  const v = profiles.view(who);
  assert.equal(v.ranked.rp, Math.floor(r.rp / 2));
  assert.equal(v.owed, RANKS[rankOf(r.rp).rank].prize);
  assert.equal(ranked(undefined, "2027-02-10").late, 0);
});
test("the ranking shows the best, without their codes", async () => {
  const { profiles, social, come } = make();
  for (const n of [1, 2, 3]) {
    const { who } = await come(n);
    let r;
    for (let i = 0; i < n; i++) r = profiles.rate(who, { place: 1, field: 12 });
    await social.rank(who, r);
  }
  const { who } = await come(2),
    list = await social.ranking(who);
  assert.deepEqual(
    list.rows.map((r) => r.name),
    ["P3", "P2", "P1"],
  );
  assert.equal(list.place, 2);
  assert.ok(list.rows[1].me && list.rows.every((r) => !("tag" in r)));
});
const seat = (room, n) => room.join("P" + n, 0, "s" + n, { who: "w" + n });
test("ranked rooms start by themselves, and nobody can change them", () => {
  const rated = [],
    room = new Room("R", { ranked: true }, () => {}, {
      rating: () => 950,
      ranked: (m, r) => rated.push([m.who, r]),
    }),
    a = seat(room, 1),
    b = seat(room, 2);
  assert.equal(room.host, null);
  assert.ok(!room.open, "quick match goes elsewhere");
  assert.ok(!room.configure({ mode: "single", difficulty: "easy" }));
  for (let i = 0; i < 40 && room.phase === "lobby"; i++) room.housekeeping(i);
  assert.equal(room.phase, "play");
  assert.equal(room.settings.difficulty, "hard");
  assert.equal(room.members.length, 12);
  assert.ok(!room.restart());
  // One runs away in the middle: the last place, and only once.
  for (let i = 0; i < 12 * TICK; i++) room.advance();
  room.leave(b, 1, true);
  assert.deepEqual(rated, [["w2", { place: 12, field: 12 }]]);
  Object.assign(a, { bot: false, moved: true });
  while (room.phase === "play" || !room.last.final) {
    a.moved = true;
    if (room.phase === "results") room.wait = 0;
    room.advance();
  }
  assert.equal(rated.length, 2);
  assert.equal(rated[1][0], "w1");
  // Back to the lobby, for others to join.
  room.wait = 0;
  room.advance();
  assert.equal(room.phase, "lobby");
  void newBrain;
});
test("no host can call an ordinary room ranked", () => {
  const room = new Room("X", {}, () => {});
  room.join("Ann", 0, "s0");
  room.configure({ mode: "ranked", ranked: true });
  assert.ok(room.settings.mode !== "ranked" && !room.ranked);
});

test("a club: found, join, earn, leave", async () => {
  const { profiles, clubs, come } = make(),
    a = await come(1, "Asha"),
    b = await come(2, "Bilal");
  for (const bad of [
    {},
    { name: "ab", tag: "XX" },
    { name: "Lake Dogs", tag: "X" },
    { name: "Lake Dogs", tag: "TOOLONG" },
  ])
    assert.ok((await clubs.create(a.who, bad)).error);
  const made = await clubs.create(a.who, {
    name: "  Lake   Dogs<b> ",
    tag: "dog",
    flag: { a: 4, b: 8, p: 99 },
  });
  assert.ok(made.ok, made.error);
  const { club } = made;
  assert.deepEqual(
    [club.name, club.tag, club.captain],
    ["Lake Dogsb", "DOG", true],
  );
  assert.equal(club.flag.p, 1);
  assert.equal(profiles.badge(a.who).club, "DOG");
  assert.match((await clubs.create(a.who, made)).error, /Leave/);
  assert.match(
    (await clubs.create(b.who, { name: "Others", tag: "DOG" })).error,
    /taken/,
  );
  assert.ok((await clubs.join(b.who, "ZZZZZZ")).error);
  assert.equal((await clubs.join(b.who, club.id)).club.people.length, 2);
  await clubs.score(b.who, 40);
  await clubs.score(b.who, 30);
  await clubs.score(a.who, 5);
  const seen = await clubs.look(a.who);
  assert.equal(seen.table[0].score, 75);
  assert.deepEqual(
    seen.club.people.map((p) => [p.name, p.score]),
    [
      ["Bilal", 70],
      ["Asha", 5],
    ],
  );
  // Only the captain shows people the door, and the job is passed on.
  assert.match((await clubs.leave(b.who, a.tag)).error, /captain/);
  await clubs.leave(a.who);
  assert.equal(profiles.badge(a.who).club, undefined);
  assert.ok((await clubs.look(b.who)).club.captain);
  await clubs.leave(b.who);
  assert.deepEqual((await clubs.look(b.who)).table, []);
});
test("a club holds thirty, and somebody shown the door is out", async () => {
  const { profiles, clubs, come } = make(),
    boss = await come(1);
  const { club } = await clubs.create(boss.who, { name: "Full", tag: "FULL" });
  let last;
  for (let i = 2; i <= CLUB_SIZE; i++) {
    last = await come(i);
    assert.ok((await clubs.join(last.who, club.id)).ok);
  }
  const late = await come(60);
  assert.match((await clubs.join(late.who, club.id)).error, /full/);
  assert.ok((await clubs.leave(boss.who, last.tag)).ok);
  assert.equal((await clubs.look(last.who)).club, null);
  assert.equal(profiles.badge(last.who).club, undefined);
  assert.ok((await clubs.join(late.who, club.id)).ok);
});
test("the best club of the week is paid once, to those who helped", async () => {
  const { profiles, clubs, clock, come } = make(),
    a = await come(1),
    idle = await come(2);
  const { club } = await clubs.create(a.who, { name: "Winners", tag: "WIN" });
  await clubs.join(idle.who, club.id);
  await clubs.score(a.who, 50);
  assert.ok((await clubs.collect(a.who)).error, "not before Monday");
  clock.t += 7 * DAY;
  const seen = await clubs.look(a.who);
  assert.equal(seen.table[0].score, 0);
  assert.equal(seen.last[0].score, 50);
  assert.equal(seen.club.prize.coins, PRIZES[0]);
  const before = profiles.view(a.who).coins;
  assert.ok((await clubs.collect(a.who)).ok);
  assert.equal(profiles.view(a.who).coins, before + PRIZES[0]);
  assert.ok((await clubs.collect(a.who)).error);
  assert.ok((await clubs.collect(idle.who)).error);
});
test("flags are drawn from clean numbers only", () => {
  assert.deepEqual(cleanFlag({ a: "x", b: -1, p: 1.5 }), { a: 1, b: 8, p: 1 });
  assert.ok(!/undefined|script/.test(flagSvg({ a: "<script>" })));
});

const SUB = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc:def",
  keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) },
};
test("only real push services are ever called", () => {
  assert.deepEqual(cleanSubscription({ ...SUB, more: 1 }), SUB);
  for (const endpoint of [
    "http://fcm.googleapis.com/x",
    "https://localhost/x",
    "https://169.254.169.254/latest",
    "https://fcm.googleapis.com.evil.example/x",
    "https://evil.example/fcm.googleapis.com",
    "https://fcm.googleapis.com:8443/x",
    "",
    null,
  ])
    assert.equal(cleanSubscription({ ...SUB, endpoint }), null, endpoint);
  assert.equal(cleanSubscription({ endpoint: SUB.endpoint }), null);
});
test("a friend who is away gets a call on the phone, but not ten", async () => {
  const { social, clock, come } = make(),
    sent = [],
    fail = { code: 0 },
    push = (social.push = new Push(social, {
      now: () => clock.t,
      env: {},
      send: async (s, text) => {
        if (fail.code)
          throw Object.assign(new Error(), { statusCode: fail.code });
        sent.push(JSON.parse(text));
      },
    })),
    a = await come(1, "Asha"),
    b = await come(2, "Bilal");
  assert.equal((await push.key()).length > 80, true);
  assert.equal(await push.key(), await push.key());
  await social.befriend(a.who, b.tag);
  await social.befriend(b.who, a.tag);
  social.gone(b.tag, "s2");
  assert.ok((await social.invite(a.who, b.tag, "ROOMS")).error);
  assert.ok((await push.on(b.tag, SUB)).ok);
  assert.equal((await social.list(a.who)).friends[0].reach, true);
  assert.ok((await social.invite(a.who, b.tag, "ROOMS")).pushed);
  assert.deepEqual(
    [sent[0].title, sent[0].url],
    ["Asha invites you", "/?room=ROOMS"],
  );
  assert.ok((await social.invite(a.who, b.tag, "ROOMS")).error, "at once");
  clock.t += 61e3;
  // The browser has signed off: its address is forgotten.
  fail.code = 410;
  assert.ok((await social.invite(a.who, b.tag, "ROOMS")).error);
  assert.equal(await push.reaches(b.tag), false);
  assert.equal(sent.length, 1);
});
test("over the wire: ranked, clubs, notifications", async () => {
  const s = await startServer(3461),
    a = await client(s.url),
    b = await client(s.url);
  try {
    assert.ok((await a.ask("enter", { mode: "ranked" })).error, "no account");
    await a.ask("hello", { key: key(1), name: "Asha" });
    await b.ask("hello", { key: key(2), name: "Bilal" });
    const ra = await a.ask("enter", { mode: "ranked", name: "Asha" }),
      rb = await b.ask("enter", { mode: "ranked", name: "Bilal" });
    assert.ok(ra.ok && rb.ok, ra.error || rb.error);
    assert.equal(ra.lobby.code, rb.lobby.code);
    assert.ok(rb.lobby.ranked && rb.lobby.host === null);
    assert.ok((await a.next("starts")).left > 0);
    assert.ok((await a.ask("start")).error);
    assert.ok((await a.ask("settings", { bots: 0 })).error);
    const made = await a.ask("club:new", { name: "Lake Dogs", tag: "DOG" });
    assert.ok(made.ok, made.error);
    const lobby = b.next("lobby");
    assert.ok((await b.ask("club:join", { id: made.club.id })).ok);
    assert.ok((await lobby).members.some((m) => m.club === "DOG"));
    assert.equal((await a.ask("ranking")).rows.length, 0);
    assert.ok((await a.ask("push:key")).key.length > 80);
    assert.ok((await a.ask("push:on", { to: { endpoint: "http://x" } })).error);
    assert.ok((await a.ask("push:on", { to: SUB })).ok);
    assert.ok((await a.ask("push:off", { endpoint: SUB.endpoint })).ok);
  } finally {
    a.close();
    b.close();
    s.stop();
  }
});
