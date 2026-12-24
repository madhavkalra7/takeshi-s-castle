// Accounts, chat, teams, votes and rooms for one, over a real connection.
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, client } from "./helpers.js";
import { World, newPlayer, step, separate, TICK } from "../shared/sim.js";
import { buildCourse } from "../shared/courses.js";
import { BONUS, PLAIN } from "../shared/catalog.js";
import { dailyChallenge, dayOf } from "../shared/daily.js";
import { newBrain, botInput } from "../server/bots.js";
let srv;
const open = [],
  join = async () => (open.push(await client(srv.url)), open.at(-1)),
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
const code = (n) =>
  `TEST-CODE-${String(n).padStart(4, "A")}-AAAA`.replace(/[01IO]/g, "Z");
before(async () => (srv = await startServer(3392, "tests/short.mjs")));
after(() => {
  open.forEach((s) => s.close());
  srv?.stop();
  // Nothing of all this may have upset the server.
  assert.doesNotMatch(srv.log, /error|at .*\.js:/i);
});

describe("over the wire", { concurrency: true }, () => {
  it("an account opens by its code and nothing else", async () => {
    const [a, b] = [await join(), await join()];
    for (const key of [null, 5, {}, "", "abc", "TEST-CODE-AAAA-AAA0"])
      assert.ok((await a.ask("hello", { key })).error, String(key));
    assert.ok((await a.ask("buy", { kind: "hat", id: "cap" })).error);
    const key = code("OPEN");
    // A mistyped code does not quietly become a new, empty account.
    assert.match((await a.ask("hello", { key, only: true })).error, /code/);
    const one = await a.ask("hello", { key, name: "Ann" });
    assert.equal(one.profile.coins, 0);
    assert.deepEqual(one.profile.look, PLAIN);
    assert.ok(!JSON.stringify(one).includes(key), "the code is never echoed");
    const two = await b.ask("hello", { key, only: true });
    assert.equal(two.profile.name, "Ann");
    assert.ok((await a.ask("forget")).ok);
    for (const s of [a, b]) s.close();
    await wait(200);
    const c = await join();
    assert.match(
      (await c.ask("hello", { key, only: true })).error,
      /No account/,
      "deleted for good",
    );
  });
  it("shop: pay once, wear only what is yours, others see it", async () => {
    const [a, b] = [await join(), await join()];
    // This server forgets on restart, so a device may bring its copy back.
    const copy = { coins: 500, xp: 500, owned: {}, look: PLAIN },
      { profile, durable } = await a.ask("hello", {
        key: code("SHQP"),
        copy,
      });
    assert.equal(durable, false);
    assert.equal(profile.coins, 500);
    const { lobby } = await a.ask("enter", { mode: "create", name: "Ann" });
    await b.ask("enter", { mode: "join", code: lobby.code, name: "Bea" });
    const seen = b.next("lobby"),
      bought = await a.ask("buy", { kind: "hat", id: "sweatband" });
    assert.equal(bought.profile.coins, 420);
    assert.equal(
      (await seen).members.find((m) => m.name === "Ann").look.hat,
      "sweatband",
    );
    for (const [kind, id] of [
      ["hat", "sweatband"],
      ["hat", "crown"],
      ["hat", "nope"],
      ["__proto__", "x"],
      [null, null],
    ])
      assert.ok((await a.ask("buy", { kind, id })).error, `${kind} ${id}`);
    await a.ask("wear", { look: { hat: "crown", colour: "gold" } });
    const { profile: now } = await a.ask("wear", { look: { hat: "none" } });
    assert.deepEqual([now.look.hat, now.look.colour], ["none", "own"]);
    assert.equal(now.coins, 420);
  });
  it("chat and emotes: fixed words, own dances, no flood", async () => {
    const [a, b] = [await join(), await join()],
      heard = [],
      { lobby, id } = await a.ask("enter", { mode: "create", name: "Ann" });
    await b.ask("enter", { mode: "join", code: lobby.code, name: "Bea" });
    b.on("chat", (d) => heard.push(["chat", d.id, d.i]));
    b.on("emote", (d) => heard.push(["emote", d.id, d.e]));
    for (const i of ["length", -1, 99, 1.5, null, {}]) a.emit("chat", { i });
    for (const e of ["fierce", "__proto__", 7, {}]) a.emit("emote", { e });
    for (let i = 0; i < 5; i++) (a.emit("chat", { i }), a.emit("emote", {}));
    await wait(400);
    assert.deepEqual(heard, [
      ["chat", id, 0],
      ["emote", id, "wave"],
    ]);
    // Someone without a room talks to nobody.
    (await join()).emit("chat", { i: 1 });
    await wait(150);
    assert.equal(heard.length, 2);
  });
  it("the warm-up: played to the end, paid once", async () => {
    const run = rehearse();
    const s = await join();
    await s.ask("hello", { key: code("PRAC"), name: "Ann" });
    const started = s.next("round"),
      seat = await s.ask("enter", { mode: "practice", name: "Ann" });
    assert.ok(seat.ok);
    assert.match(
      (
        await (
          await join()
        ).ask("enter", { mode: "join", code: seat.lobby.code })
      ).error,
      /not found/,
    );
    const go = (round) => {
      assert.equal(round.course, "practice");
      // Well ahead, so that a busy computer cannot make them come too late.
      s.on("s", (m) => {
        for (const from of [m.t, m.t + 12, m.t + 24, m.t + 36])
          s.emit(
            "in",
            run.inputs.filter((i) => i[0] > from && i[0] <= from + 12),
          );
      });
    };
    const [round, finish, gain, results] = await Promise.all([
      started.then((r) => (go(r), r)),
      s.next("finish", 50000),
      s.next("gain", 50000),
      s.next("results", 50000),
    ]);
    // The server moved them exactly as the rehearsal in this process did.
    assert.equal(finish.time, +(run.done / TICK).toFixed(2));
    assert.equal(gain.coins, BONUS.practice);
    assert.equal(gain.profile.practiced, true);
    assert.equal(results.wait, null);
    assert.equal(results.table.length, 1);
    assert.equal(results.vote, null);
    // Again, at once and without the flight over the course.
    const again = s.next("round");
    assert.ok((await s.ask("again")).ok);
    assert.ok((await again).tick > round.tick);
  });
  it("the daily challenge is the same for everyone", async () => {
    const rounds = await Promise.all(
      ["A", "B"].map(async (name) => {
        const s = await join(),
          round = s.next("round");
        await s.ask("enter", { mode: "daily", name });
        return round;
      }),
    );
    const c = dailyChallenge(dayOf(Date.now()));
    for (const r of rounds)
      assert.deepEqual(
        [r.course, r.seed, r.weather, r.date],
        [c.course, c.seed, c.weather, c.date],
      );
    const s = await join(),
      board = await s.ask("daily");
    assert.ok(board.ok && Array.isArray(board.rows) && board.me === null);
  });
  it("teams, results, coming back, and the vote", async () => {
    const a = await join(),
      b = await join(),
      r = await a.ask("enter", { mode: "create", name: "Ann" }),
      j = await b.ask("enter", { mode: "join", code: r.lobby.code });
    assert.ok((await b.ask("team", { team: 1 })).error, "teams are off");
    await a.ask("settings", { teams: true, bots: 4, weather: "night" });
    for (const s of [a, b]) assert.ok((await s.ask("team", { team: 1 })).ok);
    const started = b.next("round"),
      over = b.next("results", 20000);
    await a.ask("start");
    assert.equal((await started).weather, "night");
    const res = await over;
    assert.ok(res.final && res.teams && res.vote.length === 4);
    assert.equal(res.table.filter((m) => m.team === 1).length, 3);
    assert.deepEqual(
      res.table.filter((m) => !m.bot).map((m) => m.team),
      [1, 1],
    );
    // One of them loses the connection and returns while the table is up.
    b.close();
    const c = await join(),
      back = await c.ask("enter", {
        mode: "resume",
        code: r.lobby.code,
        token: j.token,
      });
    assert.equal(back.id, j.id);
    assert.equal(back.round, null);
    assert.equal(back.results.course, res.course);
    assert.ok(back.left > 5 && back.left <= res.wait);
    assert.match((await c.ask("lobby")).error, /host/);
    assert.equal((await c.ask("vote", { i: 9 })).ok, false);
    const votes = a.next("votes"),
      next = a.next("round", 5000);
    assert.ok((await c.ask("vote", { i: 1 })).ok);
    assert.deepEqual((await votes).list, [0, 1, 0, 0]);
    assert.ok((await a.ask("vote", { i: 1 })).ok);
    // Everyone has voted: no need to wait for the clock.
    assert.equal((await next).course, res.vote[1].id);
  });
});

// Finds a clean run of the warm-up in this process: the same physics, so the
// same inputs must bring the player home on the server too.
function rehearse() {
  const course = buildCourse("practice", 1, "clear");
  for (let seed = 1; seed < 40; seed++) {
    let n = seed * 7919;
    const rand = () => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 2 ** 31,
      world = new World(course),
      me = newPlayer(course, 0),
      them = newPlayer(course, 1, course.stooge),
      brain = newBrain("hard"),
      inputs = [];
    for (let t = 1; t < 20 * TICK && !me.down; t++) {
      const i = me.done ? { x: 0, z: 0 } : botInput(world, me, brain, t, rand);
      inputs.push([t, i.x, i.z, (i.jump ? 1 : 0) | (i.dive ? 2 : 0)]);
      step(world, me, { ...i, jump: !!i.jump, dive: !!i.dive }, t);
      them.yaw = 0;
      step(world, them, { x: 0, z: 0 }, t);
      separate([me, them]);
      if (me.done) return { inputs, done: me.done };
    }
  }
  throw new Error("no clean run found");
}
