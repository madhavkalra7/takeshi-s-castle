// Rickshaw Rumble, Balloon Gallery, Memory Floor and Colour Riot.
import test from "node:test";
import assert from "node:assert/strict";
import { TICK, World, newPlayer, step } from "../shared/sim.js";
import { buildCourse } from "../shared/courses.js";
import { CAR, YARD } from "../shared/drive.js";
import { FULL, LAST, Rumble } from "../shared/rumble.js";
import { Gallery, STREAK, WIDE, targetsAt } from "../shared/gallery.js";
import { N, Paint, cellAt, cellPos } from "../shared/paint.js";
import { SIGNS, tilePos, turnAt } from "../shared/memory.js";
import { Kursi } from "../shared/kursi.js";
import { Room } from "../server/room.js";
import { newBrain } from "../server/bots.js";

function field(id, n = 2) {
  const course = buildCourse(id, 7),
    players = Array.from({ length: n }, (_, i) => newPlayer(course, i));
  return { course, players, world: new World(course) };
}
function match(settings) {
  const heard = [],
    room = new Room("X", {}, (_t, e, d) => heard.push([e, d])),
    me = room.join("Ann", 0, "s0", { who: "ann" });
  room.configure({ mode: "single", bots: 11, weather: "clear", ...settings });
  room.start();
  return { room, me, heard };
}
const between = (room) => {
  while (room.tick < 1) room.advance();
};

test("each of the new games comes to an end with bots, and pays", () => {
  for (const map of ["rumble", "gallery", "memory", "riot"])
    for (const teams of [false, true]) {
      const { room, me } = match({ map, teams });
      me.bot = true;
      me.brain = newBrain("normal");
      for (let i = 0; i < 200 * TICK && room.phase === "play"; i++)
        room.advance();
      assert.equal(room.phase, "results", map);
      const { table } = room.last;
      assert.equal(table.length, 12);
      assert.ok(table[0].gained > table.at(-1).gained, map);
      if (map === "gallery" || map === "riot")
        assert.ok(table[0].points > table.at(-1).points && table[0].points > 8);
      else assert.ok(table.some((r) => r.out));
    }
});
test("a rickshaw drives where it is steered and stays in the yard", () => {
  const { course, players, world } = field("rumble", 1),
    [p] = players;
  for (let t = 1; t < 20 * TICK; t++) {
    const a = t / 90;
    step(world, p, { x: Math.sin(a), z: Math.cos(a), dive: t % 200 === 0 }, t);
    assert.ok(Math.hypot(p.x, p.z) <= YARD - CAR + 0.01);
    for (const b of course.blocks)
      assert.ok(Math.hypot(p.x - b.x, p.z - b.z) > b.r + CAR - 0.3);
  }
  assert.equal(p.y, course.topY);
});
test("pots crack from behind, and the windscreen stops the rest", () => {
  const { course, players } = field("rumble"),
    game = new Rumble(course, players),
    [a, b] = players,
    end = 100 * TICK;
  let t = 1;
  const shoot = (yaw) => {
    Object.assign(a, { x: -4, z: 11, vx: 0, vz: 0 });
    Object.assign(b, { x: 2, z: 11, vx: 0, vz: 0, yaw, safe: 0 });
    assert.ok(game.fire(a, Math.PI / 2, t));
    assert.equal(game.fire(a, Math.PI / 2, t), null, "still loading");
    const news = [];
    for (const to = t + TICK; t < to; t++) news.push(...game.step(t, end));
    return news;
  };
  // Looking at the one who shoots.
  assert.deepEqual(
    shoot(-Math.PI / 2).map((n) => n.hp),
    [-1],
  );
  for (let left = FULL - 1; left >= 0; left--)
    assert.deepEqual(
      shoot(Math.PI / 2).map((n) => n.hp),
      [left],
    );
  assert.ok(b.out);
  assert.equal(game.hits.get(a.slot), FULL);
  assert.equal(game.fire(b, 0, t), null, "no pot, no water");
  assert.equal(game.fire(a, "x", t), null);
});
test("near the end every pot is down to its last crack", () => {
  const { course, players } = field("rumble", 3),
    game = new Rumble(course, players);
  game.step(1, 100 * TICK);
  assert.equal(game.hp.get(0), FULL);
  assert.ok(game.step((100 - LAST) * TICK, 100 * TICK)[0].last);
  assert.deepEqual([...game.hp.values()], [1, 1, 1]);
});
test("the gallery counts what was hit, once, and bombs cost points", () => {
  const { course, players } = field("gallery"),
    game = new Gallery(course, players),
    [a, b] = players;
  let t = 10;
  const at = (kind) =>
      targetsAt(course, t / TICK).find(
        (q) => q.kind === kind && !game.gone.has(q.id) && Math.abs(q.x) < 11,
      ),
    shot = (p, q) => {
      const from = [p.x, p.y + 2, p.z];
      return [...from, q.x - from[0], q.y - from[1], q.z - from[2], t];
    };
  const next = (kind) => {
    let q;
    do t += 40;
    while (!(q = at(kind)));
    return q;
  };
  for (let n = 1; n <= STREAK; n++) {
    const hit = game.fire(a, shot(a, next(0)), t);
    if (hit.kind === 0) assert.equal(hit.points, n >= STREAK ? 2 : 1);
  }
  const had = game.worth(a.slot);
  assert.ok(had >= STREAK + 1);
  const bomb = game.fire(a, shot(a, next(2)), t);
  if (bomb.kind === 2) assert.equal(game.worth(a.slot), had - 2);
  // What has burst is gone for everybody.
  const q = next(0),
    first = game.fire(a, shot(a, q), t),
    second = game.fire(b, shot(b, q), t);
  assert.notEqual(first.target, second.target || -1);
  // Nobody shoots from somewhere else, or with nonsense.
  t += 60;
  for (const bad of [
    null,
    [1],
    [0, 0, -14, 0, 0, 1, t],
    [a.x, a.y, a.z, 0, 0, 0, t],
    [a.x, a.y, NaN, 0, 0, 1, t],
  ])
    assert.equal(game.fire(a, bad, t), null);
});
test("targets come from the curtains and look the same to everybody", () => {
  const c = buildCourse("gallery", 3);
  assert.deepEqual(
    targetsAt(c, 12.5),
    targetsAt(buildCourse("gallery", 3), 12.5),
  );
  for (let t = 0; t < 60; t += 0.7) {
    const list = targetsAt(c, t);
    assert.ok(list.length > 25 && list.every((q) => Math.abs(q.x) <= WIDE));
    assert.equal(new Set(list.map((q) => q.id)).size, list.length);
  }
});
test("on the Memory Floor only the right tiles hold", () => {
  const { course, players, world } = field("memory", 2),
    [right, wrong] = players,
    q = course.quiz[0],
    stand = (p, i) => {
      const [x, z] = tilePos(i);
      Object.assign(p, { x, z, y: course.topY + 0.05, vx: 0, vy: 0, vz: 0 });
    };
  stand(right, q.signs.indexOf(q.ask));
  stand(
    wrong,
    q.signs.findIndex((s) => s !== q.ask),
  );
  for (let t = 1; t < (q.back + 0.5) * TICK; t++)
    for (const p of players) step(world, p, { x: 0, z: 0 }, t);
  assert.ok(!right.out && right.y > course.topY - 0.2);
  assert.ok(wrong.out);
  for (const turn of course.quiz) {
    assert.ok(turn.signs.includes(turn.ask));
    assert.ok(turn.signs.every((s) => s >= 0 && s < SIGNS.length));
  }
  assert.ok(course.quiz.at(-1).back < course.time);
  assert.equal(turnAt(course.quiz, q.dark + 0.1).part, "call");
});
test("steps, dives and buckets paint, and others' colours are sticky", () => {
  const { course, players } = field("riot", 2),
    game = new Paint(course, players, () => 0.5),
    [a, b] = players;
  Object.assign(a, { x: 0.5, z: 0.5, ground: 1 });
  Object.assign(b, { x: 6, z: 6, ground: 1 });
  game.step(1);
  assert.equal(game.floor[cellAt(0.5, 0.5)], a.slot);
  assert.equal(game.worth(a.slot), 1);
  game.step(2);
  assert.ok(a.pace > 1, "home ground");
  Object.assign(b, { x: 0.5, z: 0.5 });
  game.step(3);
  assert.ok(b.pace < 1);
  assert.equal(game.worth(b.slot), 2);
  b.dive = 0.4;
  game.step(4);
  assert.ok(game.worth(b.slot) >= 4);
  const [x, z] = cellPos(200);
  game.buckets = [200];
  Object.assign(a, { x, z });
  assert.equal(game.step(5).length, 1);
  assert.ok(game.worth(a.slot) > 9);
  assert.equal(cellAt(99, 0), -1);
  assert.equal(game.floor.length, N * N);
});
test("the trigger only works in games that have one, and counts as playing", () => {
  const { room, me, heard } = match({ map: "rumble" });
  room.fire(me, { yaw: 0 });
  assert.ok(!heard.some(([e]) => e === "fire"), "not before the start");
  between(room);
  for (const bad of [null, {}, { yaw: "1" }, { yaw: Infinity }])
    room.fire(me, bad);
  assert.ok(!me.moved);
  room.fire(me, { yaw: 1 });
  assert.ok(me.moved);
  assert.equal(heard.filter(([e]) => e === "fire").length, 1);
  const other = match({ map: "riot" });
  between(other.room);
  other.room.fire(other.me, { yaw: 1 });
  assert.ok(!other.me.moved);
  assert.equal(other.room.roundInfo().floor.length, N * N);
});
test("the long modes end with the showdown", () => {
  for (const mode of ["show", "knockout"])
    assert.equal(match({ mode }).room.playlist.at(-1), "rumble");
});
test("Kursi: one stool too few, every time", () => {
  const { course, players } = field("kursi", 5);
  let random = 0;
  const game = new Kursi(course, players, {
    random: () => (random = (random * 7 + 0.31) % 1),
  });
  let t = 1,
    left = 5;
  while (left > 1) {
    const news = [];
    do news.push(...game.step(++t));
    while (!news.length);
    assert.equal(news[0].stop, left - 1);
    assert.equal(game.stools.length, left - 1);
    // All but the last one find theirs.
    const on = players.filter((p) => !p.out);
    on.slice(0, -1).forEach((p, i) => {
      [p.x, p.z] = game.stools[i];
    });
    Object.assign(on.at(-1), { x: 99, z: 99 });
    const end = [...game.step(++t), ...game.step(++t)].find((n) => n.end);
    assert.deepEqual(end.end, [on.at(-1).slot]);
    assert.ok(on[0].sit && on[0].y > course.topY + 0.3);
    left--;
    for (;;) if (game.step(++t).some((n) => n.play)) break;
    assert.ok(!on[0].sit && !game.stools.length);
  }
});
test("Midnight Mela: six games by night, from twelve to one", () => {
  for (let n = 0; n < 4; n++) {
    const { room, me } = match({ mode: "mela" });
    me.bot = true;
    me.brain = newBrain("hard");
    const left = [];
    for (;;) {
      assert.equal(room.weather, "night");
      for (let i = 0; i < 300 * TICK && room.phase === "play"; i++)
        room.advance();
      assert.equal(room.phase, "results");
      left.push(room.last.table.filter((m) => m.through).length);
      if (room.last.final) break;
      room.wait = 0;
      room.advance();
    }
    assert.deepEqual(left, [10, 8, 6, 4, 3, 1].slice(0, left.length));
  }
});
