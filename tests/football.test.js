import test from "node:test";
import assert from "node:assert/strict";
import { Room } from "../server/room.js";
import { footInput } from "../server/footbots.js";
import { newBrain } from "../server/bots.js";
import { World, newPlayer, step, separate, TICK } from "../shared/sim.js";
import { buildCourse, courseInfo, rng } from "../shared/courses.js";
import {
  FULL,
  Football,
  GOAL,
  HIT,
  LONG,
  PHASE,
  RADIUS,
  WIDE,
  fly,
  footwork,
  isGoal,
  newBall,
  passOf,
  readMatch,
  receiver,
  shotOf,
  teamOf,
} from "../shared/football.js";

const course = buildCourse("football", 1),
  world = new World(course),
  idle = { x: 0, z: 0 };
const line = (a, b) => [
  ...Array.from({ length: a }, (_, i) => i),
  ...Array.from({ length: b }, (_, i) => 6 + i),
];
// A match the way the server runs it. `who` plays the slots that are no bots.
function match(slots, { people = [], seed = 1, who = () => idle } = {}) {
  const random = rng(seed),
    players = slots.map((s) => {
      const p = newPlayer(course, s);
      p.team = teamOf(s);
      return p;
    }),
    bots = new Set(slots.filter((s) => !people.includes(s))),
    game = new Football(course, players, { bots, random }),
    brains = new Map(slots.map((s) => [s, newBrain("normal")]));
  let t = 0;
  const m = {
    game,
    players,
    get t() {
      return t;
    },
    tick(level = "normal") {
      t++;
      const asked = new Map();
      for (const p of players) {
        const i = bots.has(p.slot)
          ? footInput(game, p, brains.get(p.slot), t, level)
          : who(p, t);
        asked.set(p.slot, i);
        step(world, p, footwork(p, i, game.still()), t);
      }
      separate(players);
      game.step(t, asked);
    },
  };
  return m;
}
const shot = (z, power, x = 9) => {
  const p = { slot: 0, x, z, yaw: Math.PI / 2 },
    b = { ...newBall(x + 0.5, z), ...shotOf(p, { x: 1, z: 0 }, power) };
  for (let t = 0; t < 3 * TICK; t++) {
    fly(b);
    if (isGoal(b) >= 0) return isGoal(b);
  }
  return -1;
};

test("the ball stays on the pitch however hard it is hit", () => {
  const r = rng(3);
  for (let n = 0; n < 400; n++) {
    const b = {
      ...newBall((r() - 0.5) * 38, (r() - 0.5) * 22),
      vx: (r() - 0.5) * 60,
      vy: r() * 14,
      vz: (r() - 0.5) * 60,
    };
    let still = 0;
    for (let t = 0; t < 12 * TICK; t++) {
      fly(b);
      assert.ok(Math.abs(b.x) <= LONG + GOAL.deep && Math.abs(b.z) <= WIDE);
      assert.ok(b.y >= RADIUS - 1e-9 && b.y < 12);
      if (Math.hypot(b.vx, b.vz) < 0.01) still++;
    }
    assert.ok(still, "it never came to rest");
  }
});
test("a good shot goes in, one with too much power goes over", () => {
  for (const z of [-5, 0, 5])
    for (const power of [0.2, 0.5, 0.8])
      assert.equal(shot(z, power), 0, `from ${z} with ${power}`);
  assert.equal(shot(0, 1), -1);
  // The other side shoots the other way.
  const v = shotOf({ slot: 7, x: 3, z: 0, yaw: -Math.PI / 2 }, idle, 0.5);
  assert.ok(v.vx < -10);
});
test("posts and boards send the ball back", () => {
  const post = { ...newBall(17, GOAL.half), vx: 20 },
    wide = { ...newBall(17, 6), vx: 20 };
  let hit = 0,
    board = 0;
  for (let t = 0; t < TICK; t++) {
    hit ||= fly(post);
    board ||= fly(wide);
  }
  assert.equal(hit, HIT.POST);
  assert.equal(board, HIT.BOARD);
  assert.ok(isGoal(wide) < 0 && wide.x < LONG);
});
test("a pass goes to the team mate the player steers at, and arrives", () => {
  const all = [
      { slot: 0, x: 0, z: 0, vx: 0, vz: 0 },
      { slot: 1, x: 8, z: -6, vx: 0, vz: 0 },
      { slot: 2, x: 7, z: 6, vx: 0, vz: 0 },
      { slot: 6, x: 5, z: 0, vx: 0, vz: 0 },
    ],
    me = { ...all[0], yaw: Math.PI / 2 };
  assert.equal(receiver(me, { x: 0.8, z: -0.6 }, all).slot, 1);
  assert.equal(receiver(me, { x: 0.8, z: 0.6 }, all).slot, 2);
  assert.equal(receiver(me, { x: -1, z: 0 }, all), null);
  for (const lob of [false, true]) {
    const b = { ...newBall(0.5, 0), ...passOf(me, idle, all[1], lob) };
    let near = 9;
    for (let t = 0; t < 2 * TICK; t++) {
      fly(b);
      if (b.y < 1.2) near = Math.min(near, Math.hypot(b.x - 8, b.z + 6));
    }
    assert.ok(near < 0.8, `${lob ? "lob" : "pass"} missed by ${near}`);
  }
});
test("holding the button charges a shot; sprinting costs breath", () => {
  const p = newPlayer(course, 0);
  p.ball = 1;
  for (let t = 0; t < 20; t++) footwork(p, { x: 1, z: 0, kick: true });
  assert.equal(p.shot, 0);
  assert.equal(footwork(p, { x: 1, z: 0, jump: true }).jump, false);
  assert.equal(p.shot, 20);
  footwork(p, idle);
  assert.equal(p.shot, 0);
  for (let t = 0; t < 200; t++) footwork(p, { ...idle, kick: true });
  footwork(p, idle);
  assert.equal(p.shot, FULL);
  p.ball = 0;
  const run = { x: 1, z: 0, burst: true };
  footwork(p, run);
  const sprint = p.pace;
  for (let t = 0; t < 4 * TICK; t++) footwork(p, run);
  assert.ok(p.pace < sprint * 0.85, "sprinted for ever");
});
test("football is played at a pace people can follow", () => {
  const m = match(line(6, 6), { seed: 4 });
  let fast = 0,
    changes = 0,
    last = -1,
    play = 0;
  for (let i = 0; i < 90 * TICK; i++) {
    m.tick();
    if (m.game.phase !== PHASE.PLAY) continue;
    play++;
    if (m.game.owner >= 0 && m.game.owner !== last) {
      changes++;
      last = m.game.owner;
    }
    for (const p of m.players)
      if (p.ground && !p.dive && !p.stun)
        fast = Math.max(fast, Math.hypot(p.vx, p.vz));
  }
  // Bumping into somebody adds a little to a sprint.
  assert.ok(fast < 7.5, `somebody ran at ${fast} m/s`);
  assert.ok(play / TICK / changes > 1.2, "the ball never stays with anybody");
  const top = shotOf({ slot: 0, x: 8, z: 0, yaw: Math.PI / 2 }, idle, 1);
  assert.ok(Math.hypot(top.vx, top.vz) <= 20.01);
});
test("a person can take the ball from the kick-off to a goal", () => {
  const m = match([0, 1, 2, 6, 7], {
    people: [0, 6, 7],
    who: (p) => (p.slot ? idle : { x: 1, z: 0, kick: p.x > 12 && p.x < 14 }),
  });
  assert.ok(m.game.still());
  // Nobody guards this goal, and nobody moves before the whistle.
  m.game.kickoff(0, 30);
  const { x } = m.players[0];
  for (let i = 0; i < 25; i++) m.tick();
  assert.equal(m.players[0].x, x);
  while (m.t < 12 * TICK && m.game.phase !== PHASE.GOAL) m.tick();
  assert.deepEqual(m.game.score, [1, 0]);
  assert.equal(m.game.scorer, 0);
  assert.equal(m.game.tally.get(0).goals, 1);
  // Then the other side kicks off.
  while (m.game.phase !== PHASE.PLAY) m.tick();
  assert.equal(teamOf(m.game.owner), 1);
  assert.ok(m.players.every((p) => !p.stun && !p.down));
});
test("a dive wins the ball, a stunned player loses it", () => {
  const m = match([0, 6], { people: [0, 6] }),
    [a, b] = m.players;
  m.game.kickoff(0, 0);
  for (let i = 0; i < 40; i++) m.tick();
  assert.equal(m.game.owner, 0);
  a.stun = 0.5;
  m.tick();
  assert.equal(m.game.owner, -1);
  m.game.kickoff(0, m.t);
  for (let i = 0; i < 40; i++) m.tick();
  Object.assign(b, { x: a.x + 1.3, z: 0, vx: -8, dive: 0.6 });
  for (let i = 0; i < 12 && m.game.owner === 0; i++) m.tick();
  assert.notEqual(m.game.owner, 0);
});
for (const [a, b] of [
  [3, 3],
  [6, 6],
])
  test(`${a} against ${b} bots play football, not hide and seek`, () => {
    let goals = 0,
      saves = 0,
      longest = 0;
    for (const seed of [1, 2, 3]) {
      const m = match(line(a, b), { seed });
      let loose = 0;
      for (let i = 0; i < 150 * TICK; i++) {
        m.tick();
        const { game, players } = m;
        loose = game.phase === PHASE.PLAY && game.owner < 0 ? loose + 1 : 0;
        longest = Math.max(longest, loose);
        for (const p of players)
          assert.ok(
            !p.out && !p.down && Math.abs(p.x) < 22 && Math.abs(p.z) < 12.1,
          );
      }
      goals += m.game.score[0] + m.game.score[1];
      for (const v of m.game.tally.values()) saves += v.saves;
      const s = readMatch(JSON.parse(JSON.stringify(m.game.state())));
      assert.deepEqual(s.score, m.game.score);
      assert.ok(JSON.stringify(m.game.state()).length < 130);
    }
    assert.ok(goals >= 4 && goals <= 45, `${goals} goals in three matches`);
    assert.ok(saves >= 6, `${saves} saves`);
    assert.ok(longest < 7 * TICK, `nobody wanted the ball for ${longest}`);
  });

const make = () => {
  const events = [],
    room = new Room("BALL", {}, (_t, e, d) => events.push([e, d]));
  return { room, last: (e) => events.findLast((x) => x[0] === e)?.[1] };
};
test("a room makes even sides, keeps the clock and pays the winners", () => {
  for (const [humans, bots, size] of [
    [1, 0, 6],
    [3, 4, 8],
    [1, 11, 12],
  ]) {
    const { room, last } = make();
    for (let i = 0; i < humans; i++) room.join("P" + i, i, "s" + i);
    room.configure({ map: "football", bots });
    room.start();
    assert.equal(room.members.length, size);
    for (const t of [0, 1])
      assert.equal(room.members.filter((m) => m.team === t).length, size / 2);
    for (const m of room.members) assert.equal(m.team, teamOf(m.p.slot));
    assert.equal(room.snapshot().g.length, 20);
    // The clock stands still between a goal and the kick-off.
    const limit = 15 * 60 * TICK;
    let i = 0;
    while (room.phase !== "results" && i++ < limit) room.advance();
    const { table, side, goals } = last("results");
    assert.ok(i < limit);
    assert.equal(side, goals[0] === goals[1] ? -1 : +(goals[1] > goals[0]));
    assert.ok(i > courseInfo("football").time * TICK);
    for (const r of table) {
      const base = side < 0 ? 6 : r.team === side ? 10 : 3;
      assert.equal(r.gained, base + Math.min(3, r.goals));
    }
    if (side >= 0) assert.equal(table[0].team, side);
  }
});
test("asking for the ball reaches everybody, a shove only without it", () => {
  const { room, last } = make(),
    a = room.join("A", 0, "s0"),
    b = room.join("B", 1, "s1");
  room.configure({ map: "football", bots: 4 });
  room.start();
  while (room.tick < 5) room.advance();
  const { match } = room;
  // Put both on one side, and the ball at the feet of the other one.
  const slot = match.side(teamOf(a.p.slot)).find((p) => p !== a.p);
  match.give(slot, room.tick);
  room.input(a, [[room.tick + 1, 0, 0, 8]]);
  room.advance();
  assert.deepEqual(last("call"), { id: a.id });
  // Someone who leaves for good is played on by a bot.
  room.leave(b, 0, true);
  assert.ok(match.bots.has(b.p.slot));
  for (let i = 0; i < 5 * TICK; i++) room.advance();
});
