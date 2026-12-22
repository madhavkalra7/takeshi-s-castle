import test from "node:test";
import assert from "node:assert/strict";
import { Room } from "../server/room.js";
import { TICK } from "../shared/sim.js";
// Drive a room by hand, without waiting on real time.
const play = (room, until, max = 900 * TICK) => {
  for (let i = 0; i < max && !until(); i++) room.advance();
  assert.ok(until(), "room never got there");
};
test("a full show runs five rounds, adds up points and returns to the lobby", () => {
  const events = [],
    room = new Room("TEST1", {}, (_t, e, d) => events.push([e, d]));
  const m = room.join("Solo", 0, "sock");
  room.configure({ mode: "show", bots: 11, difficulty: "normal" });
  assert.equal(room.start(), null);
  assert.equal(room.members.length, 12);
  assert.equal(room.playlist.length, 5);
  assert.equal(new Set(room.playlist).size, 5);
  assert.equal(room.playlist.at(-1), "longhaul");
  play(room, () => room.phase === "lobby");
  const results = events.filter(([e]) => e === "results").map(([, d]) => d);
  assert.equal(results.length, 5);
  assert.ok(results.at(-1).final && !results[0].final);
  const last = results.at(-1).table;
  assert.equal(last.length, 12);
  for (const row of last)
    assert.equal(
      row.score,
      results.reduce(
        (s, r) => s + r.table.find((x) => x.id === row.id).gained,
        0,
      ),
    );
  assert.deepEqual(
    room.members.map((x) => x.id),
    [m.id],
  );
});
test("a player who never returns is replaced by a bot; an empty room expires", () => {
  const room = new Room("TEST2"),
    a = room.join("A", 1, "s1"),
    b = room.join("B", 2, "s2");
  room.start();
  room.leave(b, 100);
  assert.ok(!room.housekeeping(110));
  assert.ok(!b.bot && b.token);
  room.housekeeping(121);
  assert.ok(b.bot && !b.token);
  assert.equal(room.host, a.id);
  room.leave(a, 200);
  assert.ok(!room.housekeeping(210));
  assert.ok(room.housekeeping(221));
});
test("a mid-round arrival watches, then takes a bot's seat next round", () => {
  const room = new Room("TEST3");
  room.join("A", 1, "s1");
  room.configure({ mode: "show", bots: 11 });
  room.start();
  const b = room.join("B", 1, "s2");
  // Nobody may vanish from a running round: a body without an owner would
  // stay in the physics and keep a survival round from ever ending.
  for (const p of room.players) assert.ok(room.members.some((m) => m.p === p));
  assert.ok(!b.p);
  play(room, () => room.round === 2 && room.phase === "play");
  assert.equal(room.members.length, 12);
  assert.equal(room.humans().length, 2);
  assert.ok(b.p);
});
test("dropping out of the lobby for a moment keeps the room, seat and host", () => {
  const room = new Room("TEST4"),
    a = room.join("A", 1, "s1");
  room.leave(a, 100);
  assert.ok(!room.housekeeping(190));
  const b = room.join("B", 2, "s2");
  assert.equal(room.resume(a.token, "s3").m, a);
  assert.equal(room.host, a.id);
  room.leave(a, 200);
  assert.equal(room.host, b.id);
  room.housekeeping(321);
  assert.deepEqual(room.members, [b]);
  room.leave(b, 400);
  assert.ok(room.housekeeping(521));
});
