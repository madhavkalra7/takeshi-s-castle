import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { Room } from "../server/room.js";
import { TICK } from "../shared/sim.js";
import { client, startServer } from "./helpers.js";

// A room with people in it and a list of everything it paid out.
function setup(names, settings, opts) {
  const paid = [],
    sent = [],
    file = (kind) => (m, what, time) => paid.push({ kind, m, what, time }),
    room = new Room(
      "AAAAA",
      opts,
      (to, event, data) => sent.push([event, data]),
      {
        round: file("round"),
        practice: file("practice"),
        daily: file("daily"),
      },
    ),
    all = names.map((n, i) => room.join(n, i, "s" + n, { who: n }));
  room.configure({ mode: "single", bots: 0, ...settings });
  return { room, all, paid, sent };
}
const run = (room, ticks) => {
  for (let i = 0; i < ticks; i++) room.advance();
};
// Skip to the end of a round without playing it.
function timeUp(room) {
  room.tick = room.endAt;
  room.advance();
}

describe("fair play", () => {
  it("the host is always someone who is here", () => {
    const { room, all } = setup(["Ann"]);
    room.leave(all[0], 1);
    const bo = room.join("Bo", 1, "sBo");
    assert.equal(room.host, bo.id);
    room.housekeeping(500);
    assert.equal(room.host, bo.id);
    assert.equal(room.start(), null);
  });
  it("only the votes of those who are here count", () => {
    const { room, all } = setup(["Ann", "Bo"], { map: "sweep" });
    room.start();
    timeUp(room);
    room.vote(all[0], 1);
    room.leave(all[0], 1);
    assert.ok(room.wait > 5 * TICK, "Bo still has time to vote");
    assert.deepEqual(room.count(), [0, 0, 0, 0]);
    room.vote(all[1], 2);
    assert.ok(room.wait < 2 * TICK);
  });
  it("a swim when time runs out costs nobody the lead in a race", () => {
    for (const map of ["splinter", "eggrun", "hightide"]) {
      const { room, all } = setup(["Ann", "Bo"], { map });
      room.start();
      all[0].p.z = -60;
      all[0].p.cp = 2;
      all[0].p.down = 1;
      timeUp(room);
      assert.equal(room.last.table[0].name, "Ann", map);
    }
  });
  it("pay for a finished run finds someone who has just left", () => {
    const { room, all, paid } = setup(["Ann"], {}, { mode: "practice" });
    room.start();
    all[0].moved = true;
    all[0].p.done = 900;
    room.leave(all[0], 1, true);
    assert.deepEqual(
      paid.map((p) => [p.kind, p.m.last]),
      [["practice", "sAnn"]],
    );
  });
  it("survivors share the place, the points and the win", () => {
    const { room, all, paid } = setup(["Ann", "Bo", "Cem", "Di"], {
      map: "sweep",
    });
    room.start();
    for (const m of all) m.moved = true;
    all[0].p.down = 1;
    all[1].p.out = 50;
    timeUp(room);
    const by = (n) => room.last.table.find((m) => m.name === n);
    assert.deepEqual(
      ["Cem", "Di", "Ann", "Bo"].map((n) => by(n).place),
      [1, 1, 3, 4],
    );
    assert.equal(by("Cem").gained, by("Di").gained);
    assert.deepEqual(
      paid.filter((x) => x.what.won).map((x) => x.m.name),
      ["Cem", "Di"],
    );
  });
  it("a photo finish ends as it was announced", () => {
    const { room, all, sent } = setup(["Ann", "Bo"], { map: "splinter" });
    room.start();
    run(room, 8 * TICK + 2);
    all.forEach((m, i) =>
      Object.assign(m.p, { z: room.course.finishZ + 0.01, vz: -4 - i, y: 2.4 }),
    );
    run(room, 30);
    const said = sent.filter(([e]) => e === "finish").map(([, d]) => d.id);
    if (room.phase === "play") timeUp(room);
    assert.equal(said.length, 2);
    assert.deepEqual(
      room.last.table.map((m) => m.id),
      said,
    );
  });
  it("whoever is away in the lobby gets time to come back", () => {
    const { room, all } = setup(["Ann", "Bo"]);
    room.leave(all[1], 100);
    room.start();
    room.housekeeping(130);
    room.housekeeping(149);
    assert.ok(room.resume(all[1].token, "again"));
  });
  it("nobody earns coins against themselves", () => {
    const { room, all, paid } = setup(["Ann", "Bo"], {
      map: "sweep",
      difficulty: "hard",
    });
    all[1].who = "Ann";
    room.start();
    for (const m of all) m.moved = true;
    timeUp(room);
    assert.equal(paid.length, 1);
    assert.equal(paid[0].what.rivals, 0);
    assert.equal(paid[0].what.difficulty, "normal");
  });
  it("the show bonus goes to the winning side", () => {
    const { room, all, paid } = setup(["Ann", "Bo"], {
      mode: "show",
      teams: true,
    });
    all.forEach((m, i) => (m.side = i));
    room.start();
    room.round = room.playlist.length - 1;
    room.nextRound();
    for (const m of all) m.moved = true;
    all[0].score = 90;
    room.teamScore = [0, 80];
    timeUp(room);
    assert.deepEqual(paid.map((x) => [x.m.name, x.what.show]).sort(), [
      ["Ann", false],
      ["Bo", true],
    ]);
  });
  it("a finished run is filed even when its runner is in a hurry", () => {
    for (const hurry of [
      (room) => room.restart(),
      (room, m) => room.leave(m, 1, true),
    ]) {
      const { room, all, paid } = setup(["Ann"], {}, { mode: "daily" });
      room.start();
      all[0].moved = true;
      all[0].p.done = 600;
      hurry(room, all[0]);
      assert.equal(paid.length, 1);
      assert.equal(paid[0].time, 10);
    }
  });
  it("a late tap on the rope counts as playing", () => {
    const { room, all } = setup(["Ann", "Bo"], { map: "tug" });
    room.start();
    run(room, 9 * TICK);
    room.input(all[0], [[room.tick - 3, 0, 0, 1]]);
    assert.ok(all[0].moved);
  });
});

describe("doors", { timeout: 60000 }, () => {
  let server;
  const socks = [],
    join = async () => {
      const s = await client(server.url);
      socks.push(s);
      return s;
    },
    rooms = async () =>
      (await (await fetch(server.url + "/health")).json()).rooms;
  before(async () => {
    server = await startServer(3431);
  });
  after(() => {
    socks.forEach((s) => s.close());
    server.stop();
  });
  it("a double click ends in one room that runs", async () => {
    const s = await join(),
      [a, b] = await Promise.all([
        s.ask("enter", { mode: "quick" }),
        s.ask("enter", { mode: "quick" }),
      ]);
    assert.equal(a.lobby.code, b.lobby.code);
    assert.equal(b.lobby.host, b.id);
    assert.equal(await rooms(), 1);
    assert.ok((await s.ask("start")).ok);
    await s.ask("leave");
  });
  it("taking a seat back leaves no ghost behind", async () => {
    const s = await join(),
      t = await join(),
      a = await s.ask("enter", { mode: "create" });
    await t.ask("enter", { mode: "create" });
    const r = await t.ask("enter", {
      mode: "resume",
      code: a.lobby.code,
      token: a.token,
    });
    assert.ok(r.ok);
    assert.equal(await rooms(), 1);
    await t.ask("leave");
    assert.equal(await rooms(), 0);
  });
  it("floods are rationed", async () => {
    const s = await join();
    await s.ask("enter", { mode: "daily" });
    const again = await Promise.all(
      Array.from({ length: 10 }, () => s.ask("again")),
    );
    assert.equal(again.filter((r) => r.ok).length, 1);
    const names = await Promise.all(
      Array.from({ length: 40 }, (_, i) => s.ask("profile", { name: "N" + i })),
    );
    assert.ok(names.filter((r) => r.ok).length <= 12);
  });
});
