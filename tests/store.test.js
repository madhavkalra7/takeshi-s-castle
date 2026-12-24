import test from "node:test";
import assert from "node:assert/strict";
import {
  appendFile,
  mkdtemp,
  readFile,
  readdir,
  rm,
  mkdir,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { openStore } from "../server/store.js";
import { Profiles } from "../server/profiles.js";
import { BONUS, roundCoins } from "../shared/catalog.js";
import { randomBytes } from "node:crypto";
import { fakePostgres, sqlite } from "./fakepg.js";

const DAY = "2026-12-22",
  // Without node:sqlite there is nothing the pretend database could run on.
  database = { skip: !sqlite && "needs node:sqlite" },
  row = (name, time, more) => ({
    name,
    time,
    level: 2,
    look: { colour: "own", hat: "cap", dance: "cheer" },
    ...more,
  });
async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(), "headlong-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
async function until(what) {
  for (let i = 0; i < 300; i++) {
    if (await what()) return;
    await sleep(10);
  }
  assert.fail("it never happened");
}
// A store and everything it wrote to the log.
async function start(env, options) {
  const logs = [],
    store = await openStore(env, { log: (l) => logs.push(l), ...options });
  return { store, logs };
}
async function postgres(t, options) {
  const db = await fakePostgres();
  t.after(() => db.stop());
  const env = { DATABASE_URL: db.url, DATA_DIR: "" },
    s = await start(env, { timeout: 1000, ...options });
  t.after(() => s.store.close());
  return { db, env, ...s };
}

// A real MongoDB, for whoever has one to spare: MONGODB_TEST_URI. Every test gets
// a database of its own and drops it again.
const MONGO = process.env.MONGODB_TEST_URI,
  mongo = { skip: !MONGO && "needs MONGODB_TEST_URI" };
async function mongodb(t, options) {
  const at = new URL(MONGO);
  at.pathname = "/headlong_test_" + randomBytes(6).toString("hex");
  const env = { MONGODB_URI: at.href, DATA_DIR: "" },
    s = await start(env, options);
  t.after(async () => {
    const { MongoClient } = await import("mongodb"),
      c = new MongoClient(at.href);
    await c.db().dropDatabase();
    await c.close();
    await s.store.close();
  });
  return { env, ...s };
}

for (const [kind, make] of [
  ["memory", () => start({ DATA_DIR: "" })],
  ["file", async (t) => start({ DATA_DIR: await folder(t) })],
  ["postgres", postgres],
  ["mongodb", mongodb],
])
  test(
    `${kind}: keeps profiles and the daily board`,
    kind === "postgres" ? database : kind === "mongodb" ? mongo : {},
    async (t) => {
      const { store, logs, db } = await make(t);
      assert.equal(store.kind, kind);
      assert.equal(store.durable, ["postgres", "mongodb"].includes(kind));

      assert.equal(await store.load("a"), null);
      const data = { name: "Zoë 'q' \\ ☃", coins: 5, owned: { hat: ["cap"] } };
      await store.save("a", data);
      data.coins = 6;
      const seen = await store.load("a");
      assert.deepEqual(seen, { ...data, coins: 5 }, "a copy, not the thing");
      seen.coins = 7;
      assert.equal((await store.load("a")).coins, 5);
      await store.save("a", data);
      assert.equal((await store.load("a")).coins, 6);
      await store.save("'; drop table headlong_profiles; --", data);
      assert.ok(await store.load("'; drop table headlong_profiles; --"));

      assert.deepEqual(await store.daily(DAY, 9), []);
      assert.equal(await store.dailyCount(DAY), 0);
      assert.equal(await store.dailyRank(DAY, "a"), null);
      await store.addDaily(DAY, "a", row("A", 50.25));
      await store.addDaily(DAY, "b", row("B", 40));
      await store.addDaily(DAY, "c", row("C", 50.25));
      await store.addDaily("2026-12-21", "a", row("A", 30));
      const board = async () =>
        (await store.daily(DAY, 9)).map((r) => [r.id, r.name, r.time]);
      assert.deepEqual(await board(), [
        ["b", "B", 40],
        ["a", "A", 50.25],
        ["c", "C", 50.25],
      ]);
      // A slower time only brings the name and outfit up to date.
      await store.addDaily(DAY, "a", row("A2", 60, { level: 4 }));
      assert.deepEqual((await store.daily(DAY, 2))[1], {
        id: "a",
        ...row("A2", 50.25, { level: 4 }),
      });
      await store.addDaily(DAY, "c", row("C", 39.5));
      assert.deepEqual(await board(), [
        ["c", "C", 39.5],
        ["b", "B", 40],
        ["a", "A2", 50.25],
      ]);
      assert.equal((await store.daily(DAY, 1)).length, 1);
      assert.equal(await store.dailyCount(DAY), 3);
      assert.deepEqual(await store.dailyRank(DAY, "a"), {
        place: 3,
        time: 50.25,
      });

      await store.remove("a");
      assert.equal(await store.load("a"), null);
      assert.equal(await store.dailyCount(DAY), 2);
      assert.equal(await store.dailyCount("2026-12-21"), 0);
      await store.remove("nobody");
      // Boards are kept for thirty days.
      await store.addDaily("2026-12-23", "b", row("B", 40));
      await store.addDaily("2027-01-22", "b", row("B", 40));
      await until(async () => !(await store.dailyCount(DAY)));
      assert.equal(await store.dailyCount("2026-12-23"), 1);
      await store.flush();
      await store.close();
      assert.deepEqual(logs, []);
      // Values travel beside the statements, never inside them.
      if (db) assert.doesNotMatch(db.statements.join(), /Zoë|A2|drop table/);
    },
  );

test("file: a restart finds everything again", async (t) => {
  const DATA_DIR = join(await folder(t), "deep", "data"),
    { store } = await start({ DATA_DIR });
  await store.save("a", { name: "Zoë\n☃" });
  await store.save("b", { coins: 2 });
  await store.load("a");
  for (const [id, time] of [
    ["b", 50],
    ["a", 50],
    ["c", 40],
  ])
    await store.addDaily(DAY, id, row(id, time));
  // Changes made while the file is being written are not forgotten either.
  const first = store.flush();
  await store.save("b", { coins: 3 });
  await store.remove("c");
  await Promise.all([first, store.close()]);
  assert.deepEqual(await readdir(DATA_DIR), ["profiles.jsonl"]);
  const { store: next, logs } = await start({ DATA_DIR });
  assert.deepEqual(await next.load("a"), { name: "Zoë\n☃" });
  assert.deepEqual(await next.load("b"), { coins: 3 });
  assert.deepEqual(
    (await next.daily(DAY, 9)).map((r) => r.id),
    ["b", "a"],
  );
  assert.deepEqual(logs, []);
});
test("file: many changes are one write, a few seconds later", async (t) => {
  const { store } = await start({ DATA_DIR: await folder(t) }, { wait: 30 });
  let writes = 0;
  const { write } = store;
  store.write = () => (writes++, write.call(store));
  for (let i = 0; i < 500; i++) await store.save("p" + (i % 7), { i });
  assert.equal(writes, 0);
  await until(() => writes && !store.busy);
  assert.equal(writes, 1);
  assert.equal((await readFile(store.file, "utf8")).split("\n").length, 8);
  await sleep(60);
  assert.equal(writes, 1, "nothing new, nothing written");
});
test("file: a damaged file is put aside and the rest of it used", async (t) => {
  const DATA_DIR = await folder(t),
    file = join(DATA_DIR, "profiles.jsonl"),
    { store } = await start({ DATA_DIR });
  await store.save("a", { coins: 1 });
  await store.save("b", { coins: 2 });
  await store.addDaily(DAY, "a", row("A", 50));
  await store.close();
  const [a, b, d] = (await readFile(file, "utf8")).split("\n"),
    broken = [a, b.slice(0, 20), "\0\0\x01", "null", '{"id":5}', d].join("\n");
  await writeFile(file, broken);
  const { store: next, logs } = await start({ DATA_DIR });
  assert.equal(next.kind, "file");
  assert.deepEqual(await next.load("a"), { coins: 1 });
  assert.equal(await next.load("b"), null);
  assert.equal(await next.dailyCount(DAY), 1);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /4 damaged line/);
  assert.doesNotMatch(logs[0], /coins/);
  const [aside] = (await readdir(DATA_DIR)).filter((f) => f.endsWith(".bad"));
  assert.equal(await readFile(join(DATA_DIR, aside), "utf8"), broken);
  // The good part is safe already, even if the process ends right now.
  const { store: third, logs: quiet } = await start({ DATA_DIR });
  assert.deepEqual(await third.load("a"), { coins: 1 });
  assert.deepEqual(quiet, []);
  // Nothing but rubbish, or nothing at all.
  for (const [text, complaints] of [
    ["\xff\xfe rubbish", 1],
    ["", 0],
  ]) {
    await writeFile(file, text);
    const { store, logs } = await start({ DATA_DIR });
    assert.equal(await store.load("a"), null);
    await store.save("a", { coins: 1 });
    assert.equal(logs.length, complaints);
  }
});
test("file: without a usable folder it is only the memory", async (t) => {
  const dir = await folder(t),
    file = join(dir, "taken");
  await writeFile(file, "");
  const { store, logs } = await start({ DATA_DIR: file });
  assert.equal(store.kind, "memory");
  assert.equal(logs.length, 1);
  await store.save("a", { coins: 1 });
  await store.flush();
  assert.deepEqual(await store.load("a"), { coins: 1 });
  await store.close();
});
test("file: a write that fails is reported once and tried again", async (t) => {
  const DATA_DIR = await folder(t),
    { store, logs } = await start({ DATA_DIR });
  await rm(DATA_DIR, { recursive: true });
  await store.save("a", { coins: 1 });
  await store.flush();
  await store.flush();
  assert.equal(logs.length, 1);
  assert.match(logs[0], /could not write .*ENOENT/);
  assert.deepEqual(await store.load("a"), { coins: 1 });
  await mkdir(DATA_DIR);
  await store.flush();
  assert.match(await readFile(store.file, "utf8"), /"coins":1/);
  await store.close();
});
test("file: when it is full, those not seen for the longest go", async (t) => {
  const DATA_DIR = await folder(t),
    { store } = await start({ DATA_DIR }, { most: 3 });
  for (const id of ["a", "b", "c"]) await store.save(id, {});
  await store.load("a");
  await store.close();
  const { store: next } = await start({ DATA_DIR }, { most: 3 });
  await next.save("d", {});
  await next.save("d", {});
  assert.deepEqual([...next.people.keys()], ["c", "a", "d"]);
});

test("mongodb: a second start finds everything", mongo, async (t) => {
  const { env, store } = await mongodb(t);
  await store.save("a", { coins: 1 });
  for (const MONGODB_URI of [` ${env.MONGODB_URI}\n`, `"${env.MONGODB_URI}"`]) {
    const { store: next, logs } = await start({ MONGODB_URI, DATA_DIR: "" });
    assert.equal(next.kind, "mongodb");
    assert.deepEqual(await next.load("a"), { coins: 1 });
    await next.close();
    assert.deepEqual(logs, []);
  }
  // People also put it where the Postgres address would go.
  const { store: other } = await start({
    DATABASE_URL: env.MONGODB_URI,
    DATA_DIR: "",
  });
  assert.equal(other.kind, "mongodb");
  await other.close();
});
test("mongodb: what players type is never worked out", mongo, async (t) => {
  const { store } = await mongodb(t),
    odd = row("$secs", 50, { look: { hat: "$$ROOT", colour: "$name" } });
  await store.addDaily(DAY, "$id", odd);
  assert.deepEqual(await store.daily(DAY, 5), [{ id: "$id", ...odd }]);
  await store.save("a", { name: "$name", coins: 1 });
  assert.deepEqual(await store.load("a"), { name: "$name", coins: 1 });
  assert.equal(await store.load({ $ne: "" }).catch(() => null), null);
});
test("mongodb: many at once keep their places", mongo, async (t) => {
  const { store } = await mongodb(t),
    ids = Array.from({ length: 30 }, (_, i) => "p" + i);
  await Promise.all(ids.map((id) => store.addDaily(DAY, id, row(id, 40))));
  await Promise.all(ids.map((id) => store.addDaily(DAY, "one", row(id, 45))));
  const rows = await store.daily(DAY, 100);
  assert.equal(rows.length, 31);
  for (const [i, { id }] of rows.entries())
    assert.equal((await store.dailyRank(DAY, id)).place, i + 1);
});
test("mongodb: out of reach means the file, without a secret", async (t) => {
  const DATA_DIR = await folder(t);
  for (const MONGODB_URI of [
    "mongodb://player:s3cretword@127.0.0.1:9/headlong",
    "mongodb+srv://player:<db_password>@cluster0.example.mongodb.net/",
    "rubbish s3cretword",
  ]) {
    const { store, logs } = await start(
      { MONGODB_URI, DATA_DIR },
      { timeout: 200 },
    );
    assert.equal(store.kind, "file");
    assert.equal(logs.length, 1);
    assert.match(logs[0], /Network Access/);
    assert.doesNotMatch(logs[0], /s3cretword|player:|example/);
    await store.save("a", { coins: 1 });
    await store.close();
  }
});

test("postgres: a second start finds the tables", database, async (t) => {
  const { env, store } = await postgres(t);
  await store.save("a", { coins: 1 });
  const { store: next, logs } = await start(env);
  assert.equal(next.kind, "postgres");
  assert.deepEqual(await next.load("a"), { coins: 1 });
  await next.close();
  assert.deepEqual(logs, []);
});
test("postgres: addresses the way people paste them", database, async (t) => {
  const { db } = await postgres(t);
  for (const DATABASE_URL of [
    ` ${db.url}\n`,
    `"${db.url}"`,
    `psql '${db.url}'`,
  ]) {
    const { store, logs } = await start({ DATABASE_URL, DATA_DIR: "" });
    assert.equal(store.kind, "postgres");
    assert.deepEqual(logs, []);
    await store.close();
  }
});
test("postgres: lost connections go unnoticed", database, async (t) => {
  const { db, store, logs } = await postgres(t);
  await store.save("a", { coins: 1 });
  // Idle ones, cut off with and without a goodbye.
  for (const goodbye of [false, true]) {
    db.drop(goodbye);
    await until(() => !db.sockets.size);
    assert.deepEqual(await store.load("a"), { coins: 1 });
  }
  // In the middle of a question, or never answered.
  for (const fault of ["drop", "hang"]) {
    let once = true;
    db.fault = () => once && ((once = false), fault);
    assert.deepEqual(await store.load("a"), { coins: 1 });
  }
  // A database that has to wake up first.
  db.drop();
  db.slow = 150;
  assert.deepEqual(await store.load("a"), { coins: 1 });
  assert.deepEqual(logs, []);
});
test("postgres: an outage is reported once, and ends", database, async (t) => {
  const { db, store, logs } = await postgres(t);
  await store.save("a", { coins: 1 });
  db.fault = () => ["XX000", `quota of player at 127.0.0.1:${db.port} used up`];
  await assert.rejects(store.load("a"), /does not answer/);
  await assert.rejects(store.save("a", { coins: 2 }));
  await assert.rejects(store.daily(DAY, 5));
  assert.equal(logs.length, 1);
  assert.match(logs[0], /XX000 quota of \*\*\* at/);
  assert.doesNotMatch(logs[0], new RegExp(`player|127|${db.port}|s3cret`));
  db.fault = () => null;
  assert.deepEqual(await store.load("a"), { coins: 1 });
});
test("postgres: down from the start means the file", database, async (t) => {
  const db = await fakePostgres(),
    DATA_DIR = await folder(t);
  const attempt = async (DATABASE_URL, why) => {
    const { store, logs } = await start(
      { DATABASE_URL, DATA_DIR },
      { timeout: 100 },
    );
    assert.equal(store.kind, "file");
    assert.equal(store.durable, false);
    assert.equal(logs.length, 1);
    assert.match(logs[0], why);
    assert.doesNotMatch(logs[0], /s3cretword|player|127\.0/);
    await store.save("a", { coins: 1 });
    await store.close();
  };
  // Encryption that was asked for is never quietly given up.
  await attempt(db.url + "?sslmode=require", /SSL/);
  db.refuse = ["28P01", 'password authentication failed for user "player"'];
  await attempt(db.url, /28P01 password/);
  db.refuse = null;
  db.slow = 5000;
  await attempt(db.url, /timeout/);
  await db.stop();
  await attempt(db.url, /ECONNREFUSED/);
  await attempt("postgres://player:s3cretword@[broken", /cannot be used/);
});
test(
  "postgres: closing does not wait for a dead database",
  database,
  async (t) => {
    const { db, store } = await postgres(t);
    db.fault = () => "hang";
    const lost = assert.rejects(store.load("a")),
      t0 = performance.now();
    await sleep(20);
    await store.close();
    assert.ok(performance.now() - t0 < 3500);
    await lost;
  },
);

test("coins survive a database that goes away", database, async (t) => {
  const { db, env, store, logs } = await postgres(t),
    options = { now: () => Date.parse(DAY + "T12:00:00Z"), patience: 3000 },
    profiles = new Profiles(store, options),
    code = "ABCDEFGHJKLMNPQ",
    won = { points: 15, won: true, difficulty: "normal", rivals: 11 },
    pay = roundCoins(won),
    who = await profiles.open(code + 2, { name: "Zoë", avatar: 4 }),
    late = await profiles.open(code + 3, { name: "Li" });
  for (const id of [who, late]) profiles.round(id, won);
  const gain = await profiles.daily(who, DAY, 48.25);
  assert.equal(gain.coins, BONUS.daily + BONUS.streak);
  assert.deepEqual((await profiles.board(DAY, who)).me, {
    place: 1,
    time: 48.25,
  });
  await profiles.flush();

  // Another process, as after a deploy. Then the database goes.
  const next = new Profiles(store, options);
  await next.open(code + 2);
  assert.deepEqual(next.view(who), profiles.view(who));
  await db.stop();
  next.round(who, won);
  assert.equal(await next.open(code + 4, { only: true }), false);
  await next.open(code + 3, { copy: { coins: pay, xp: pay } });
  next.round(late, won);
  assert.match((await next.board(DAY, who)).error, /not available/);
  await next.sweep();
  assert.equal(next.due.size, 2);
  assert.equal(logs.length, 1);

  await db.start(db.port);
  await next.flush();
  assert.equal(next.due.size, 0);
  const { store: fresh } = await start(env),
    last = new Profiles(fresh, options);
  await last.open(code + 2, { only: true });
  await last.open(code + 3, { only: true });
  assert.equal(last.view(who).coins, 2 * pay + gain.coins);
  assert.equal(last.view(who).name, "Zoë");
  assert.equal(last.view(late).coins, 2 * pay);
  assert.equal(last.view(late).stats.rounds, 2);
  assert.deepEqual(await last.forget(who), { ok: true });
  last.close(who);
  assert.equal(await last.open(code + 2, { only: true }), null);
  assert.equal((await last.board(DAY, late)).count, 0);
  await fresh.close();
});
test("coins survive a restart on the file", async (t) => {
  const DATA_DIR = await folder(t),
    code = "ABCD-EFGH-JKLM-NPQ2",
    { store } = await start({ DATA_DIR }),
    a = new Profiles(store),
    who = await a.open(code, { name: "Zoë" });
  a.practice(who);
  await a.daily(who, a.today, 50);
  a.close(who);
  // What the server does when it is told to stop.
  await a.flush().then(() => store.close());
  assert.doesNotMatch(
    await readFile(join(DATA_DIR, "profiles.jsonl"), "utf8"),
    /EFGH/,
  );
  const b = new Profiles((await start({ DATA_DIR })).store);
  assert.equal(await b.open(code, { only: true }), who);
  assert.deepEqual(b.view(who), a.view(who));
  assert.deepEqual((await b.board(b.today, who)).me, { place: 1, time: 50 });
});
