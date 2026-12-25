// Guards, Two's Company and The Grinder.
import test from "node:test";
import assert from "node:assert/strict";
import { Room } from "../server/room.js";
import { World, newPlayer, step, TICK } from "../shared/sim.js";
import { buildCourse } from "../shared/courses.js";
import { Boss, BUTTONS, buttonAt } from "../shared/boss.js";
import { advice } from "../src/advice.js";

function play(settings, { humans = 1, until } = {}) {
  const heard = [],
    room = new Room("LAB", {}, (to, e, d) => heard.push([e, d])),
    people = Array.from({ length: humans }, (_, i) =>
      room.join("P" + i, i, "s" + i),
    );
  assert.ok(room.configure({ bots: 11, weather: "clear", ...settings }));
  return {
    room,
    people,
    heard,
    go() {
      assert.equal(room.start(), null);
      while (room.phase === "play" && !until?.(room)) room.advance();
      return room.last;
    },
  };
}

test("guards stand on the landings, stop people and never finish", () => {
  const { room, people, heard, go } = play({ mode: "guards", map: "wrecking" });
  assert.ok(room.pick(people[0], 1), "one can ask for it in the lobby");
  const last = go(),
    guards = last.table.filter((m) => m.guard);
  assert.equal(guards.length, 3);
  assert.ok(guards.some((m) => m.id === people[0].id));
  assert.ok(guards.every((m) => !m.done));
  assert.ok(last.table.findIndex((m) => m.guard) === last.table.length - 3);
  assert.ok(last.table.filter((m) => m.done).length >= 3);
  assert.ok(heard.some(([e, d]) => e === "shove" && d.to));
  for (const m of room.members.filter((x) => x.guard)) {
    const post = room.course.checkpoints[m.guard].p[2];
    if (m.p.down <= 0) assert.ok(Math.abs(m.p.z - post) < 13);
  }
  // Everybody sees who they are.
  assert.equal(room.lobby().members.filter((m) => m.guard).length, 3);
});
test("nobody is a guard twice in a row without asking, and none elsewhere", () => {
  const { room, people } = play({ mode: "guards", bots: 0 }, { humans: 8 });
  room.start();
  const first = people.filter((m) => m.guard).map((m) => m.id);
  assert.equal(first.length, 2);
  room.post(room.members);
  const second = people.filter((m) => m.guard).map((m) => m.id);
  assert.ok(first.every((id) => !second.includes(id)));
  room.toLobby();
  room.configure({ mode: "single", map: "wrecking" });
  room.start();
  assert.ok(room.members.every((m) => !m.guard && !m.p.guard));
});

test("a gate opens for as long as somebody stands on its plate", () => {
  const course = buildCourse("duo", 3),
    world = new World(course),
    s = course.stations[0],
    p = newPlayer(course, 0),
    at = (t) => world.poseAt(course.parts[s.id], t).on;
  world.onTouch = (part, _p) => world.touch(part, now);
  let now = 1;
  assert.equal(at(1), true, "shut at first");
  Object.assign(p, { x: s.a[0], y: s.a[1], z: s.a[2] });
  for (; now < 4 * TICK; now++)
    step(world, p, { x: 0, z: 0, jump: false, dive: false }, now);
  assert.equal(at(now), false, "open");
  const { hold } = course.parts[s.id].motion;
  assert.equal(at(now + Math.ceil(hold * TICK) + 1), true, "shut again");
  // A bridge is the other way round.
  const b = course.stations.find((x) => x.bridge);
  assert.equal(world.poseAt(course.parts[b.id], 1).on, false);
});
test("two bots help each other through; one alone would never make it", () => {
  const { room } = play({ mode: "duo" });
  room.start();
  assert.equal(room.members.length, 2);
  // The person is played by a bot as well.
  Object.assign(room.members[0], {
    bot: true,
    brain: { ...room.members[1].brain },
  });
  while (room.phase === "play") room.advance();
  assert.ok(room.last.duo.time > 15 && room.last.duo.time < 150);
  assert.ok(room.last.table.every((m) => m.place === 1 && m.gained > 0));
  // Somebody who does not move: their partner waits.
  const idle = play({ mode: "duo" }).go();
  assert.equal(idle.duo.time, null);
  assert.ok(idle.table.every((m) => m.gained === 0));
});
test("there is room for two in Two's Company", () => {
  const { room } = play({ mode: "duo" }, { humans: 2 });
  assert.equal(room.join("C", 2, "s9"), null);
  const three = play({ mode: "single" }, { humans: 3 }).room;
  three.configure({ mode: "duo" });
  assert.notEqual(three.settings.mode, "duo");
});
test("the partners are told what to do", () => {
  const c = buildCourse("duo", 3),
    s = c.stations[0],
    on = (q) => ({ x: q[0], y: q[1], z: q[2] }),
    here = { x: 0, y: 2.4, z: s.near + 2 },
    there = { x: 0, y: 2.4, z: s.far - 1 };
  assert.match(advice(c, here, here), /One of you/);
  assert.match(advice(c, on(s.a), here), /Stay here/);
  assert.match(advice(c, here, on(s.a)), /Go!/);
  assert.match(advice(c, there, here), /Stand on the plate/);
  assert.match(advice(c, on(s.b), here), /coming/);
  assert.match(advice(c, here, on(s.b)), /Now you/);
});

test("the machine only feels its lit buttons, and falls in the end", () => {
  const players = [0, 1, 2].map((slot) => ({ slot, x: 9, z: 9 })),
    boss = new Boss(players, { rand: () => 0.4, tough: 1 });
  assert.equal(boss.hit(players[0], 1), -1);
  let tick = 1;
  while (boss.wonAt === null && tick < 9000) {
    boss.step(tick);
    for (const i of [...boss.lit.keys()]) {
      if (boss.wonAt !== null) break;
      const [x, z] = buttonAt(i);
      Object.assign(players[0], { x, z });
      const hp = boss.hp;
      assert.equal(boss.hit(players[0], tick), i);
      assert.equal(boss.hp, hp - 1);
      assert.equal(boss.lit.has(i), false);
    }
    const [hp, max, mask] = boss.state();
    assert.ok(hp <= max && mask < 1 << BUTTONS);
    tick += 10;
  }
  assert.equal(boss.hp, 0);
  assert.equal(boss.hits.get(0), boss.max);
  assert.equal(boss.hit(players[0], tick), -1);
});
for (const difficulty of ["easy", "hard"])
  test(`twelve against The Grinder, ${difficulty}`, () => {
    const { go, heard } = play({ map: "grinder", difficulty }),
      last = go();
    assert.ok(last.boss.won, `${last.boss.hp} left`);
    assert.ok(heard.filter(([e]) => e === "boss").length === last.boss.max);
    // The hardest worker first, and nobody is out for good.
    const hits = last.table.map((m) => m.hits);
    assert.deepEqual(
      hits,
      [...hits].sort((a, b) => b - a),
    );
    assert.ok(last.table.every((m) => !m.out));
  });
