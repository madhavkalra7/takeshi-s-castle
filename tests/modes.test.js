import test from "node:test";
import assert from "node:assert/strict";
import { Room } from "../server/room.js";
import { TICK } from "../shared/sim.js";
import { dailyChallenge, dayOf } from "../shared/daily.js";

const make = (opts, hooks) => {
  const events = [],
    room = new Room("MODES", opts, (_t, e, d) => events.push([e, d]), hooks);
  return { room, events, last: (e) => events.findLast((x) => x[0] === e)?.[1] };
};
// Drive a room by hand, without waiting on real time.
const play = (room, until, max = 900 * TICK) => {
  for (let i = 0; i < max && !until(); i++) room.advance();
  assert.ok(until(), "room never got there");
};
const sizes = (room) =>
  [0, 1].map((t) => room.members.filter((m) => m.team === t).length);

test("team mode: own choice of side, equal teams, combined points", () => {
  const { room, last } = make(),
    [a, b, c] = ["A", "B", "C"].map((n, i) => room.join(n, i, "s" + i));
  assert.equal(room.pick(a, 1), false, "teams are off");
  room.configure({ mode: "show", bots: 2, teams: true, weather: "clear" });
  for (const m of [a, b, c]) assert.ok(room.pick(m, 1));
  room.start();
  // Three humans chose teal, so orange gets three bots.
  assert.deepEqual(sizes(room), [3, 3]);
  assert.deepEqual([a.team, b.team, c.team], [1, 1, 1]);
  assert.equal(a.p.team, 1);
  const d = room.join("D", 5, "s4");
  play(room, () => room.phase === "results");
  const r = last("results"),
    sum = (t) =>
      r.table.filter((x) => x.team === t).reduce((s, x) => s + x.gained, 0);
  assert.deepEqual(r.teams.round, [sum(0), sum(1)]);
  // The newcomer replaces a bot, so the sides stay even.
  play(room, () => room.round === 2 && room.phase === "play");
  assert.deepEqual(sizes(room), [3, 3]);
  assert.equal(d.team, 0);
  assert.equal(room.pick(a, 0), false, "locked while playing");
});
test("tug of war draws two sides and always ends with one of them wet", () => {
  for (const [humans, bots] of [
    [1, 0],
    [3, 0],
    [1, 11],
  ]) {
    const { room, last } = make();
    for (let i = 0; i < humans; i++) room.join("P" + i, i, "s" + i);
    room.configure({ map: "tug", bots });
    room.start();
    assert.equal(room.members.length, Math.max(2, humans + bots));
    const [left, right] = sizes(room);
    assert.ok(Math.abs(left - right) <= 1 && left && right);
    for (const m of room.members)
      assert.equal(m.team, m.p.slot < 6 ? 0 : 1, "slots 0-5 are the left side");
    assert.ok(room.snapshot().g.length && room.snapshot().p[0][8] & 256);
    play(room, () => room.phase === "results", 120 * TICK);
    const { table, side } = last("results");
    assert.ok(table.every((r) => r.gained === (r.team === side ? 10 : 3)));
    for (const m of room.members)
      if (m.team !== side) assert.ok(m.p.out || m.p.down > 0, "still dry");
  }
});
test("after a match the vote picks the next one; without players it is the lobby", () => {
  const { room, events, last } = make(),
    a = room.join("A", 1, "s1"),
    b = room.join("B", 2, "s2");
  room.configure({ map: "splinter", bots: 3 });
  room.start();
  play(room, () => room.phase === "results");
  const { vote, final } = last("results");
  assert.ok(final && vote.length === 4 && vote[0].id === "splinter");
  assert.equal(new Set(vote.map((v) => v.id)).size, 4);
  for (const bad of [9, -1, "length", null, 0.5, undefined])
    assert.equal(room.vote(a, bad), false);
  assert.ok(room.vote(a, 1));
  assert.deepEqual(last("votes"), { list: [0, 1, 0, 0], voters: 2 });
  room.vote(b, 2);
  room.vote(b, 1);
  // Everybody has voted, so nobody has to wait for the clock.
  play(room, () => room.phase === "play", 2 * TICK);
  assert.equal(room.course.id, vote[1].id);
  assert.equal(room.weather, vote[1].weather);
  assert.equal(
    room.members.length,
    ["football", "kabaddi"].includes(vote[1].id) ? 6 : 5,
  );
  assert.ok(!events.some(([e]) => e === "tolobby"));
  play(room, () => room.phase === "lobby");
  assert.ok(last("tolobby"));
  assert.deepEqual(room.members, [a, b]);
});
test("the next match starts five seconds after everyone sees the table", () => {
  const { room, last } = make(),
    a = room.join("A", 1, "s1"),
    b = room.join("B", 2, "s2");
  room.configure({ map: "splinter", bots: 3 });
  room.start();
  a.moved = true;
  play(room, () => room.phase === "results");
  const { vote } = last("results");
  room.seen(a);
  assert.equal(last("wait"), undefined, "B still watches the replay");
  room.seen(b);
  assert.equal(last("wait").left, 5);
  for (let i = 1; i < 5 * TICK; i++) room.advance();
  assert.equal(room.phase, "results");
  room.advance();
  // Nobody voted, but somebody plays: on to another course.
  assert.equal(room.phase, "play");
  assert.ok([vote[1].id, vote[2].id].includes(room.course.id));
});
test("rematch: the same match again, for one player among bots", () => {
  const { room, last } = make(),
    a = room.join("A", 1, "s1");
  assert.equal(room.restart(), false, "nothing to repeat yet");
  room.configure({ mode: "show", bots: 4 });
  room.start();
  const { playlist } = room;
  play(room, () => room.round === 2 && room.phase === "play");
  assert.ok(room.restart());
  assert.deepEqual([room.round, room.playlist], [1, playlist]);
  assert.equal(a.score, 0);
  // Football needs three on each side.
  assert.equal(
    room.members.length,
    ["football", "kabaddi"].some((id) => playlist.includes(id)) ? 6 : 5,
  );
  assert.equal(last("round").course, playlist[0]);
  room.clear();
  room.configure({ mode: "single", map: "random", weather: "storm" });
  room.start();
  const { id } = room.course;
  assert.ok(room.restart());
  assert.deepEqual(
    [room.course.id, room.weather],
    [id, room.course.always ?? "storm"],
  );
  room.join("B", 2, "s2");
  assert.equal(room.restart(), false, "not over somebody else's head");
});
test("warm-up: one player, one volunteer, one reward, any number of tries", () => {
  const paid = [],
    { room, last } = make(
      { mode: "practice" },
      { practice: (m) => paid.push(m) },
    );
  const a = room.join("A", 1, "s1", { who: "x" });
  assert.equal(room.join("B", 2, "s2"), null, "a room for one");
  assert.equal(room.configure({ map: "gully" }), false);
  room.start();
  assert.equal(room.course.id, "practice");
  const v = room.members[1];
  assert.ok(v.stooge && v.p.z < -50);
  play(room, () => room.tick === 5 * TICK);
  assert.ok(Math.abs(v.p.x) < 0.2 && v.p.ground, "the volunteer waits");
  assert.ok(room.restart());
  assert.ok(room.tick >= -3 * TICK, "a retry starts at once");
  play(room, () => room.tick === 1);
  // Teleport over the line instead of playing it through.
  room.input(a, [[2, 0, -1, 0]]);
  Object.assign(room.members[0].p, { z: room.course.finishZ - 1, x: 0 });
  play(room, () => room.phase === "results", 4 * TICK);
  const r = last("results");
  assert.equal(r.table.length, 1);
  assert.equal(r.vote, null);
  assert.deepEqual(paid, [a]);
  play(room, () => true);
  for (let i = 0; i < 90 * TICK; i++) room.advance();
  assert.equal(room.phase, "results", "stays until the player decides");
});
test("daily challenge: the same course for everyone, alone against the clock", () => {
  const times = [],
    { room } = make({ mode: "daily" }, { daily: (...a) => times.push(a) }),
    a = room.join("A", 1, "s1", { who: "x" }),
    day = dailyChallenge(dayOf(Date.now()));
  room.start();
  for (let i = 0; i < 2; i++) {
    assert.equal(room.course.id, day.course);
    assert.equal(room.seed, day.seed);
    assert.equal(room.weather, day.weather);
    assert.equal(room.members.length, 1);
    room.restart();
  }
  play(room, () => room.tick === 1);
  room.input(a, [[2, 0, -1, 0]]);
  Object.assign(a.p, { z: room.course.finishZ - 1, x: 0, y: room.course.topY });
  play(room, () => room.phase === "results", 6 * TICK);
  assert.equal(times.length, 1);
  assert.deepEqual(times[0].slice(0, 2), [a, day.date]);
  assert.ok(times[0][2] > 0 && times[0][2] < 6);
});
test("coins go to those who played, with what they did", () => {
  const paid = [],
    { room } = make({}, { round: (m, d) => paid.push([m, d]) }),
    a = room.join("A", 1, "s1", { who: "x" });
  room.join("Idle", 2, "s2", { who: "y" });
  room.configure({ map: "sweep", bots: 4, difficulty: "hard" });
  room.start();
  play(room, () => room.tick === 5);
  room.input(a, [[6, 0, -1, 0]]);
  play(room, () => room.phase === "results");
  assert.equal(paid.length, 1);
  const [m, d] = paid[0];
  assert.equal(m, a);
  assert.equal(d.rivals, 5);
  assert.equal(d.difficulty, "hard");
  assert.equal(d.points, a.gained);
});
test("an account that is in a room twice is paid once", () => {
  const paid = [],
    { room } = make({}, { round: (m, what) => paid.push([m.name, what]) }),
    seats = [
      ["A", "one"],
      ["B", "one"],
      ["C", "two"],
    ].map(([n, who], i) => room.join(n, i, "s" + i, { who }));
  room.configure({ map: "splinter", bots: 0 });
  room.start();
  room.tick = 0;
  for (const m of seats) m.moved = true;
  // B is ahead of A, so B's place is the one that counts.
  seats[1].p.cp = 1;
  room.tick = room.endAt;
  room.advance();
  assert.equal(room.phase, "results");
  assert.deepEqual(paid.map(([n]) => n).sort(), ["B", "C"]);
});
test("public rooms keep rude names out, private ones leave them alone", () => {
  // In base64, so that nobody has to read it here.
  const rude = Buffer.from("QXNzaG9sZQ==", "base64").toString(),
    { room } = make(),
    m = room.join(rude, 0, "s0");
  assert.equal(m.name, rude);
  room.configure({ isPublic: true });
  assert.equal(m.name, "Player");
  assert.equal(room.join(rude, 1, "s1").name, "Player");
  assert.equal(room.join("Zoë", 2, "s2").name, "Zoë");
});
