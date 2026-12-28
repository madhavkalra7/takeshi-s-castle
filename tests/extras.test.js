// Power-ups, Bomb Tag, Knockout, time trials and missions.
import test from "node:test";
import assert from "node:assert/strict";
import {
  BOONS,
  BOON_BACK,
  EV,
  TICK,
  World,
  newPlayer,
  separate,
  shove,
  step,
} from "../shared/sim.js";
import { COURSES, buildCourse } from "../shared/courses.js";
import { Bomb } from "../shared/bomb.js";
import { Crown, GOAL_TIME } from "../shared/crown.js";
import { advance, missionsOf } from "../shared/missions.js";
import { Room } from "../server/room.js";
import { newBrain } from "../server/bots.js";

const none = { x: 0, z: 0 },
  north = { x: 0, z: -1 };
const make = (opts, settings, hooks) => {
  const events = [],
    room = new Room("X", opts, (_t, e, d) => events.push([e, d]), hooks),
    me = room.join("Ann", 0, "s0", { who: "ann" });
  room.configure({ bots: 11, weather: "clear", ...settings });
  room.start();
  return { room, me, events };
};
// Lets a bot play for the person.
const lend = (m) => ((m.bot = true), (m.brain ??= newBrain("normal")));
const finish = (room, max = 300 * TICK) => {
  for (let i = 0; i < max && room.phase === "play"; i++) room.advance();
  assert.equal(room.phase, "results");
  return room.last;
};

test("power-ups lie on solid ground, in races only", () => {
  for (const { id, type, egg, statue } of COURSES)
    for (const seed of [1, 7]) {
      const c = buildCourse(id, seed);
      assert.equal(c.gifts.length > 0, type === "race" && !egg && !statue, id);
      const w = new World(c);
      for (const g of c.gifts) {
        assert.ok(!c.parts[g.id], "its number is its own");
        const p = Object.assign(newPlayer(c, 0), {
          x: g.p[0],
          y: g.p[1] - 0.9,
          z: g.p[2],
          safe: 9,
        });
        for (let t = 1; t < 30; t++) step(w, p, none, t, 1 / 60, true);
        assert.ok(p.ground && !p.down, `${id}: nothing below ${g.p}`);
      }
    }
  assert.deepEqual(buildCourse("gully", 1, "clear", true).gifts, []);
});
test("the first one there takes a power-up; later there is another", () => {
  const c = buildCourse("logdrive", 1),
    w = new World(c),
    g = c.gifts[0];
  let tick = 1;
  w.onTouch = (q) => w.touch(q, tick);
  const put = () =>
    Object.assign(newPlayer(c, 0), { x: g.p[0], y: g.p[1] - 0.9, z: g.p[2] });
  const a = put();
  step(w, a, none, tick);
  assert.equal(a.boon, g.boon);
  assert.ok(a.ev & EV.GIFT);
  // The same tick again, as the client does it when it corrects itself.
  const again = put();
  step(w, again, none, tick, 1 / 60, true);
  assert.equal(again.boon, g.boon);
  tick = 20;
  const b = put();
  step(w, b, none, tick);
  assert.equal(b.boon, 0, "it is gone");
  tick = 2 + BOON_BACK * TICK;
  step(w, b, none, tick);
  assert.equal(b.boon, g.boon, "it is back");
});
test("each power-up does what it says", () => {
  const c = buildCourse("splinter", 1),
    run = (boon, jump = true) => {
      const w = new World(c),
        p = Object.assign(newPlayer(c, 5), { boon, boonFor: 9 });
      let high = 0;
      for (let t = 1; t < 40; t++) {
        step(w, p, { ...north, jump: jump && t === 5 }, t);
        high = Math.max(high, p.y);
      }
      return { z: p.z, high };
    },
    plain = run(0);
  assert.ok(run(BOONS.indexOf("rush"), false).z < run(0, false).z - 0.8);
  assert.ok(run(BOONS.indexOf("spring")).high > plain.high + 0.5);
  // One shove for the shield, the next one for its owner.
  const [a, b] = [0, 1].map((i) => newPlayer(c, i));
  Object.assign(a, { x: 0, z: 0, yaw: 0 });
  Object.assign(b, { x: 0, z: 1, boon: BOONS.indexOf("shield"), boonFor: 9 });
  assert.equal(shove([a, b], a), null);
  assert.equal(b.boon, 0);
  b.safe = 0;
  assert.equal(shove([a, b], a), b);
});
test("Bomb Tag: a touch hands it on, the fuse does the rest", () => {
  const c = buildCourse("bombtag", 1),
    ps = [0, 1, 2, 3].map((i) => newPlayer(c, i)),
    game = new Bomb(ps, () => 0);
  let t = 1;
  while (!ps.some((p) => p.bomb)) game.step(t++);
  assert.equal(ps.filter((p) => p.bomb).length, 1);
  const [holder, other, third] = [
    ps.find((p) => p.bomb),
    ...ps.filter((p) => !p.bomb),
  ];
  Object.assign(other, { x: holder.x + 0.8, z: holder.z, y: holder.y });
  assert.equal(game.step(t), null, "not on the very same tick");
  t += TICK / 2;
  assert.deepEqual(game.step(t).pass, [[holder.slot, other.slot]]);
  assert.ok(!holder.bomb && other.bomb && other.pace > 1 && holder.pace === 1);
  t += TICK / 2;
  assert.equal(game.step(t), null, "not straight back");
  third.x = other.x + 2;
  third.z = other.z;
  other.x += 0.1;
  const { boom } = game.step(game.at);
  assert.deepEqual(boom, [other.slot]);
  assert.ok(other.out && third.stun > 0 && !third.out);
  assert.equal(ps.filter((p) => !p.out).length, 3);
});
test("a round of Bomb Tag ends with one contestant left", () => {
  for (const difficulty of ["easy", "hard"]) {
    const { room, me } = make({}, { map: "bombtag", difficulty });
    lend(me);
    const r = finish(room);
    assert.equal(r.table.filter((m) => !m.out).length, 1);
    assert.ok(room.tick / TICK > 40 && room.tick / TICK < 130);
  }
});
test("Knockout: fewer every round, and one champion", () => {
  for (let game = 0; game < 4; game++) {
    const { room, me } = make({}, { mode: "knockout" });
    lend(me);
    const left = [12];
    for (;;) {
      const r = finish(room),
        inn = r.table.filter((m) => m.through);
      assert.equal(r.table.length, 12, "the table still has everybody");
      left.push(inn.length);
      // Whoever stays in stands above whoever does not.
      const low = Math.min(...inn.map((m) => m.score));
      assert.ok(r.table.every((m) => m.through || m.score < low));
      if (r.final) {
        assert.ok(me.gone || room.round === 4);
        break;
      }
      assert.ok(!me.gone, "a round without any people in it");
      room.wait = 0;
      room.advance();
      assert.equal(room.players.length, inn.length);
      assert.equal(new Set(room.players.map((p) => p.slot)).size, inn.length);
      assert.ok(room.players.every((p) => p.slot < inn.length));
    }
    // Two who go down together in the last round are champions together.
    if (left.length === 5) assert.ok(left.pop() >= 1);
    assert.deepEqual(left, [12, 8, 5, 3].slice(0, left.length));
    // The next match starts with everyone in again.
    room.toLobby();
    assert.ok(room.members.every((m) => !m.gone));
  }
});
test("Knockout: a shared last place standing is a shared title", () => {
  const { room, me } = make({}, { mode: "knockout" });
  room.playlist = ["sweep"];
  room.round = 0;
  room.seats = 12;
  room.nextRound();
  room.keep = 1;
  while (room.tick < 1) room.advance();
  const two = room.members.filter((m) => m !== me).slice(0, 2);
  for (const m of room.members) if (!two.includes(m)) m.p.out = 1;
  room.endAt = room.tick + 1;
  const { table } = finish(room);
  assert.deepEqual(
    table
      .filter((m) => m.through)
      .map((m) => m.id)
      .sort(),
    two.map((m) => m.id).sort(),
  );
});
test("Knockout: level at the cut, but only one of them goes on", () => {
  const { room } = make({}, { mode: "knockout" });
  room.playlist = ["sweep", "sweep"];
  room.round = 0;
  room.seats = 12;
  room.nextRound();
  room.keep = 8;
  while (room.tick < 1) room.advance();
  // Seven stay, five fall at the same moment.
  room.members.forEach((m, i) => i > 6 && (m.p.out = 5));
  room.endAt = room.tick + 1;
  const { table } = finish(room),
    inn = table.filter((m) => m.through);
  assert.equal(inn.length, 8);
  const low = Math.min(...inn.map((m) => m.score));
  assert.ok(table.every((m) => m.through || m.score < low));
});
test("Knockout: people who are out watch, newcomers too", () => {
  const { room, me } = make({}, { mode: "knockout" }),
    ben = room.members.find((m) => m.bot);
  // A second person takes over a bot, who then wins everything.
  Object.assign(ben, { bot: false, socket: "s1", token: "t" });
  for (let i = 0; i < 14 * TICK; i++) room.advance();
  ben.p.done = 1;
  room.crossed(ben, 1);
  const late = room.join("Cy", 3, "s2");
  room.endAt = room.tick + 2;
  finish(room);
  assert.ok(ben.through && me.gone && !room.last.final);
  room.wait = 0;
  room.advance();
  assert.ok(room.phase === "play" && !me.p && !late.p && ben.p);
  const row = room.lobby().members.find((m) => m.id === me.id);
  assert.ok(row.gone && row.slot === -1);
  room.shove(me);
  room.input(me, [[room.tick + 3, 1, 0, 0]]);
  room.advance();
  assert.equal(room.snapshot().p.length, room.players.length);
});
test("a time trial is always the same course, without power-ups", () => {
  const start = () => {
      const room = new Room("T", { mode: "trial", map: "gully" });
      room.join("Ann", 0, "s0");
      room.start();
      return room;
    },
    [a, b] = [start(), start()];
  assert.equal(a.course.id, "gully");
  assert.equal(a.seed, b.seed);
  assert.equal(a.course.gifts.length, 0);
  assert.equal(a.players.length, 1);
  assert.ok(a.restart() && a.seed === b.seed && a.course.id === "gully");
  // Only what can be raced.
  assert.equal(
    new Room("T", { mode: "trial", map: "tug" }).settings.map,
    "splinter",
  );
});
test("missions: three a day, counted once, over when the day is", () => {
  for (let d = 0; d < 40; d++) {
    const list = missionsOf(
      new Date(d * 864e5 + 1.7e12).toISOString().slice(0, 10),
    );
    assert.equal(new Set(list.map((m) => m.id)).size, 3);
    assert.ok(list.every((m) => m.need > 0 && m.coins > 0));
  }
  const best = {
    type: "race",
    done: true,
    place: 1,
    won: true,
    show: true,
    rivals: 11,
    difficulty: "hard",
    gifts: 9,
    shoves: 9,
    falls: 0,
    through: true,
  };
  let q = null,
    paid = 0;
  for (let i = 0; i < 9; i++) {
    const r = advance(q, "2026-12-25", best);
    q = r.quests;
    paid += r.won.length;
  }
  assert.ok(paid <= 3 && paid >= 2);
  assert.deepEqual(advance(q, "2026-12-26", { rivals: 0 }).quests, {
    date: "2026-12-26",
    done: {},
  });
});
test("the room tells accounts what happened in a round", () => {
  const seen = [],
    { room, me } = make(
      {},
      { map: "gully" },
      { round: (m, what) => seen.push(what) },
    );
  for (let i = 0; i < 9 * TICK; i++) room.advance();
  me.moved = true;
  const target = room.players.find((p) => p !== me.p);
  Object.assign(me.p, { x: 0, y: 2.45, z: -5, yaw: 0, stun: 0 });
  Object.assign(target, { x: 0, y: 2.45, z: -4, safe: 0, boon: 0, down: 0 });
  room.shove(me);
  room.endAt = room.tick + 2;
  finish(room);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].tale.shoves, 1);
  assert.equal(seen[0].tale.type, "race");
  separate(room.players);
});

test("Crown Chase: a touch takes it, the lake returns it, time wins", () => {
  const c = buildCourse("crown", 1),
    ps = [0, 1, 2].map((i) => newPlayer(c, i)),
    game = new Crown(c, ps),
    [a, b] = ps;
  let t = 1;
  assert.equal(game.step(t), null);
  Object.assign(a, { x: 0.5, y: game.home[1], z: 0 });
  assert.deepEqual(game.step(++t), { from: null, to: a.slot });
  assert.ok(a.crown && a.pace < 1);
  Object.assign(b, { x: 1, y: a.y, z: 0 });
  assert.equal(game.step(++t), null, "a moment to run");
  t += 3 * TICK;
  assert.deepEqual(game.step(t), { from: a.slot, to: b.slot });
  assert.ok(!a.crown && a.pace === 1);
  b.down = 1;
  a.x = 5;
  assert.deepEqual(game.step(++t), { from: b.slot, to: null });
  assert.equal(game.state()[0], -1);
  a.x = 0;
  game.step(++t);
  b.x = 9;
  for (let i = 0; i < GOAL_TIME * TICK; i++) game.step(++t);
  assert.equal(game.won, a.slot);
});
test("a round of Crown Chase ranks by time, and nobody is out for a splash", () => {
  const { room, me } = make({}, { map: "crown" });
  lend(me);
  const { table } = finish(room);
  assert.ok(table[0].held > 5 && table.every((m) => !m.out));
  for (let i = 1; i < 12; i++) assert.ok(table[i].held <= table[i - 1].held);
});
test("wind pushes, an updraft carries, and shelter is shelter", () => {
  const c = buildCourse("bigblow", 1),
    side = c.winds.find((w) => w.v[0]),
    up = c.winds.find((w) => w.v[1]);
  const drift = (tick0) => {
    const w = new World(c),
      p = Object.assign(newPlayer(c, 0), {
        x: 0,
        y: side.p[1] - 1.5,
        z: side.p[2],
      });
    for (let t = tick0; t < tick0 + 20; t++) step(w, p, none, t);
    return Math.abs(p.x);
  };
  // Somewhere in its cycle it blows, and somewhere it does not.
  const all = Array.from({ length: 12 }, (_, i) => drift(1 + i * 20));
  assert.ok(Math.max(...all) > 0.8 && Math.min(...all) < 0.02);
  const w = new World(c),
    p = Object.assign(newPlayer(c, 0), {
      x: 0,
      y: up.p[1] - 0.4,
      z: up.p[2],
    });
  for (let t = 1; t < 240; t++) {
    step(w, p, none, t);
    assert.ok(!p.down, "it holds whoever hovers over it");
  }
});

test("Last Light: six stages from morning to night, down to one", () => {
  for (let game = 0; game < 3; game++) {
    const { room, me } = make({}, { mode: "lastlight", weather: "storm" });
    lend(me);
    assert.equal(room.playlist.length, 6);
    assert.equal(room.playlist.at(-1), "lighthouse");
    const left = [],
      sky = [];
    for (;;) {
      sky.push(room.weather);
      const r = finish(room);
      left.push(r.table.filter((m) => m.through).length);
      assert.equal(r.table.length, 12);
      if (r.final) break;
      room.wait = 0;
      room.advance();
    }
    assert.deepEqual(left, [10, 8, 6, 4, 3, 1].slice(0, left.length));
    assert.equal(sky[0], "clear");
    if (sky.length === 6) assert.equal(sky[5], "night");
  }
});
test("every maze has a way through, every pad a flower to go on to", () => {
  for (let seed = 1; seed < 60; seed++) {
    const maze = buildCourse("hedgerow", seed),
      hedges = maze.parts.filter((p) => p.mat === "hedge"),
      lawn = maze.parts.filter((p) => p.mat === "lawn");
    // Flood the lawns on a fine grid with a body's worth of room.
    for (const { p, s } of lawn) {
      const own = hedges.filter((h) => Math.abs(h.p[2] - p[2]) < s[2] + 1),
        free = (x, z) =>
          Math.abs(x) < s[0] - 0.4 &&
          !own.some(
            (h) =>
              Math.abs(h.p[0] - x) < h.s[0] + 0.4 &&
              Math.abs(h.p[2] - z) < h.s[2] + 0.4,
          ),
        seen = new Set(["0,0"]),
        queue = [[0, 0]],
        z0 = p[2] + s[2] + 0.2,
        d = 0.3;
      let through = false;
      while (queue.length && !through) {
        const [i, j] = queue.pop();
        through = j * d > s[2] * 2 + 0.2;
        for (const [a, b] of [
          [i + 1, j],
          [i - 1, j],
          [i, j + 1],
          [i, j - 1],
        ]) {
          const key = a + "," + b;
          if (b < 0 || seen.has(key) || !free(a * d, z0 - b * d)) continue;
          seen.add(key);
          queue.push([a, b]);
        }
      }
      assert.ok(through, "seed " + seed);
    }
    const pads = buildCourse("lilypads", seed)
      .parts.filter((p) => p.mat === "lily" && p.flower)
      .map((p) => p.p);
    for (const [x, , z] of pads) {
      const next = pads.filter((q) => q[2] < z - 1 && q[2] > z - 3);
      if (next.length) assert.ok(next.some((q) => Math.abs(q[0] - x) < 8.6));
    }
  }
});
