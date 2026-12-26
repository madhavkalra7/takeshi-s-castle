// Kabaddi, Statue!, Pakdam-Pakdai, and the fair, the snow and the desert.
import test from "node:test";
import assert from "node:assert/strict";
import { TICK, World, newPlayer, step } from "../shared/sim.js";
import { COURSES, buildCourse } from "../shared/courses.js";
import { BREATH, Kabaddi, LONG, WIDE } from "../shared/kabaddi.js";
import { GRACE, Statue, music } from "../shared/statue.js";
import { Catch } from "../shared/catch.js";
import { dailyChallenge } from "../shared/daily.js";
import { pack, unpack } from "../shared/wire.js";
import { Room } from "../server/room.js";
import { newBrain } from "../server/bots.js";
import { RATES, rateFor, refresh } from "../src/quality.js";

const none = { x: 0, z: 0 };
function play(settings, hooks) {
  const heard = [],
    room = new Room("X", {}, (_t, e, d) => heard.push([e, d]), hooks),
    me = room.join("Ann", 0, "s0", { who: "ann" });
  room.configure({ mode: "single", bots: 11, weather: "clear", ...settings });
  room.start();
  return { room, me, heard };
}
const finish = (room, max = 300 * TICK) => {
  for (let i = 0; i < max && room.phase === "play"; i++) room.advance();
  assert.equal(room.phase, "results");
  return room.last;
};
const lend = (m) => ((m.bot = true), (m.brain ??= newBrain("normal")));

const mat = () => {
  const c = buildCourse("kabaddi", 1),
    ps = Array.from({ length: 12 }, (_, i) => newPlayer(c, i)),
    game = new Kabaddi(c, ps, { humans: new Set([2]), first: 0 });
  let t = 0;
  const go = (n, each) => {
    const news = [];
    for (let i = 0; i < n; i++) {
      t++;
      each?.();
      news.push(...game.step(t, 170 * TICK));
    }
    return news;
  };
  return { c, ps, game, go, now: () => t };
};
test("Kabaddi: touch, get home, and those who were touched sit down", () => {
  const { ps, game, go } = mat();
  assert.equal(game.raider.slot, 2, "people raid before bots");
  const news = go(3 * TICK);
  assert.deepEqual(news[0], { raid: 2 });
  const r = game.raider,
    [foe, far] = [ps[8], ps[11]];
  // Nothing counts before the line.
  Object.assign(foe, { x: 0.5, z: r.z });
  Object.assign(r, { x: -0.2 });
  assert.deepEqual(go(5), []);
  Object.assign(r, { x: 2, z: 0 });
  Object.assign(foe, { x: 2.8, z: 0 });
  Object.assign(far, { x: 7, z: 4 });
  assert.deepEqual(go(1), [{ touch: 8 }]);
  Object.assign(r, { x: -0.3 });
  const [end] = go(1);
  assert.deepEqual([end.end, end.got, end.team, end.raider], ["home", 1, 0, 2]);
  assert.deepEqual(game.score, [1, 0]);
  assert.ok(foe.sit && Math.abs(foe.x) > LONG && !far.sit);
  assert.ok(!r.raid && r.pace === 1);
  // The others raid next.
  const next = go(3 * TICK).find((n) => n.next !== undefined);
  assert.equal(next.next >= 6, true);
});
test("Kabaddi: two who hold on bring a raider down, one alone does not", () => {
  for (const n of [1, 2]) {
    const { ps, game, go, now } = mat();
    go(3 * TICK);
    const r = game.raider;
    Object.assign(r, { x: 3, z: 0 });
    go(1);
    const team = ps.slice(6, 6 + n);
    for (const p of team) Object.assign(p, { x: 3.6, z: 0 });
    for (const p of team) assert.ok(game.push(p, now()));
    go(1);
    assert.ok(r.pace < 0.6);
    const end = go(1.8 * TICK).find((x) => x.end);
    if (n === 1) {
      assert.equal(end, undefined);
      // The same button shakes them off, and they stumble.
      team[0].stun = 0;
      game.tired.clear();
      assert.ok(game.push(team[0], now()));
      assert.ok(game.push(r, now()) && !game.holds.size && team[0].stun > 0);
    } else {
      assert.equal(end.end, "tackle");
      assert.deepEqual(game.score, [0, 1]);
      assert.ok(r.sit && team.every((p) => !p.sit), "touches do not count");
    }
  }
});
test("Kabaddi: out of breath is out, and a point brings somebody back", () => {
  const { ps, game, go } = mat();
  const news = go((3 + BREATH) * TICK);
  assert.equal(news.at(-1).end, "breath");
  const lost = ps[2];
  assert.ok(lost.sit);
  // The other side raids and gets nobody; then ours scores.
  go(3 * TICK);
  go((3 + BREATH) * TICK);
  while (game.phase !== 1 || game.raider.team) go(1);
  Object.assign(game.raider, { x: 2, z: 0 });
  Object.assign(ps[9], { x: 2.5, z: 0, sit: 0 });
  go(1);
  game.raider.x = -0.4;
  go(1);
  assert.equal(lost.sit, 0);
});
test("Kabaddi: nobody left means two more points and everybody back", () => {
  const { ps, game, go } = mat();
  go(3 * TICK);
  for (const p of ps.slice(7)) game.sit(p);
  Object.assign(game.raider, { x: 2, z: 0 });
  Object.assign(ps[6], { x: 2.6, z: 0 });
  go(1);
  game.raider.x = -0.4;
  const [end] = go(1);
  assert.equal(end.all, 1);
  assert.deepEqual(game.score, [3, 0]);
  assert.ok(ps.every((p) => !p.sit));
});
test("Kabaddi: the physics keeps everybody but the raider at home", () => {
  const c = buildCourse("kabaddi", 1),
    w = new World(c),
    p = newPlayer(c, 0);
  p.team = 0;
  for (let t = 1; t < 200; t++) step(w, p, { x: 1, z: 0.2 }, t);
  assert.ok(p.x < 0 && Math.abs(p.z) <= WIDE);
  p.raid = 1;
  for (let t = 200; t < 500; t++) step(w, p, { x: 1, z: 0 }, t);
  assert.ok(p.x > 5 && p.x < LONG && !p.down);
  p.sit = 1;
  const at = p.x;
  step(w, p, { x: -1, z: 0 }, 501);
  assert.equal(p.x, at);
  // And the browser hears of both.
  const { me } = unpack(pack([], p));
  assert.ok(me.raid === 1 && me.sit === 1);
});
test("a match of Kabaddi has a winner or a draw, and pays both sides", () => {
  for (const difficulty of ["easy", "hard"]) {
    const { room, me } = play({ map: "kabaddi", difficulty });
    lend(me);
    const r = finish(room),
      [a, b] = r.goals;
    assert.ok(a + b > 8, `only ${a} and ${b}`);
    assert.equal(r.side, a === b ? -1 : +(b > a));
    assert.ok(r.table.every((m) => m.gained >= 3));
    assert.ok(room.tick / TICK < 200);
  }
});

test("Statue!: the music follows from the seed", () => {
  const a = buildCourse("statue", 5),
    b = buildCourse("statue", 5);
  assert.deepEqual(a.music, b.music);
  assert.ok(music(a, 0).on);
  for (let t = 0; t < 120 * TICK; t += 7) {
    const m = music(a, t);
    assert.ok(m.at <= t && t < m.next);
    assert.ok(m.next - m.at > (m.on ? 2 : 1.6) * TICK);
  }
});
test("Statue!: one slip sends back, two are out, a shove is no slip", () => {
  const c = buildCourse("statue", 5),
    ps = [0, 1, 2].map((i) => newPlayer(c, i)),
    game = new Statue(c, ps),
    [run, stand, hit] = ps,
    stop = c.music[1];
  Object.assign(run, { vx: 0, vz: -5 });
  Object.assign(hit, { vx: 5, stun: 0.4 });
  assert.equal(game.step(stop - 1), null, "while it plays");
  assert.equal(game.step(stop + GRACE - 5), null, "there is time to brake");
  assert.deepEqual(game.step(stop + GRACE + 1), [{ slot: 0, out: false }]);
  assert.ok(run.lost > 0 && !run.out && !stand.lost && !hit.lost);
  Object.assign(run, { lost: 0, safe: 0, vz: -5 });
  assert.deepEqual(game.step(c.music[3] + GRACE + 1), [{ slot: 0, out: true }]);
  assert.ok(run.out);
});
test("Statue! ends with some at the finish", () => {
  let home = 0;
  for (let i = 0; i < 4; i++) {
    const { room, me } = play({ map: "statue", difficulty: "hard" });
    lend(me);
    home += finish(room).table.filter((m) => m.done).length;
  }
  assert.ok(home >= 12, `only ${home} of 48`);
});

test("Pakdam-Pakdai: whoever is caught catches too", () => {
  const c = buildCourse("pakdam", 1),
    ps = Array.from({ length: 4 }, (_, i) => newPlayer(c, i)),
    game = new Catch(ps, () => 0);
  let t = 0,
    news;
  while (!(news = game.step(++t)));
  assert.deepEqual(news.first, [0]);
  const [a, b, d, e] = ps;
  Object.assign(b, { x: a.x + 0.5, z: a.z });
  assert.equal(game.step(t + 10), null, "a moment to get away");
  t += 3 * TICK;
  assert.deepEqual(game.step(t).pass, [[0, 1]]);
  assert.ok(b.bomb && !d.bomb && game.free.length === 2 && !game.over());
  assert.ok(game.worth(3, t) > game.worth(1, t));
  t += 3 * TICK;
  Object.assign(d, { x: b.x + 0.4, z: b.z });
  Object.assign(e, { x: b.x - 0.4, z: b.z });
  game.step(t);
  assert.ok(game.over());
  assert.equal(game.worth(0, t), 1e9, "the first catcher has won");
});
test("a round of Pakdam-Pakdai ranks the ones who stayed free first", () => {
  const { room, me, heard } = play({ map: "pakdam" });
  lend(me);
  const { table } = finish(room),
    free = table.filter((m) => m.caught === null);
  assert.ok(heard.some(([e, d]) => e === "caught" && d.first));
  assert.ok(free.every((m) => m.place === 1));
  assert.ok(table.every((m) => !m.out));
  assert.ok(room.tick / TICK > 15);
});

test("the new places bring their own sky, and join the daily race on a set day", () => {
  assert.equal(buildCourse("fair", 1, "clear").weather, "night");
  assert.equal(buildCourse("snow", 1, "storm").weather, "clear");
  const { room } = play({ map: "desert", weather: "rain" });
  assert.equal(room.weather, "clear");
  assert.equal(room.roundInfo().weather, "clear");
  const fresh = COURSES.filter((c) => c.since).map((c) => c.id);
  assert.deepEqual(fresh, ["fair", "snow", "desert"]);
  for (let d = 1; d < 28; d++) {
    const day = `2026-12-${String(d).padStart(2, "0")}`;
    assert.ok(!fresh.includes(dailyChallenge(day).course));
  }
  const later = new Set();
  for (let d = 0; d < 90; d++)
    later.add(
      dailyChallenge(
        new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10),
      ).course,
    );
  assert.ok(fresh.every((id) => later.has(id)) && !later.has("statue"));
});
test("frame rates: what was asked for, and what the screen can do", () => {
  assert.deepEqual(RATES, [30, 60, 90, 120]);
  assert.equal(rateFor("90", { pbr: false }, true), 90);
  assert.equal(rateFor(null, { pbr: true }, false), 120);
  assert.equal(rateFor(null, { pbr: true }, true), 60);
  assert.equal(rateFor("144", { pbr: false }, false), 60);
  const at = (hz) =>
    Array.from({ length: 60 }, (_, i) => 1000 / hz + (i % 3) * 0.2);
  assert.deepEqual(
    [60, 90, 120].map((hz) => refresh(at(hz))),
    [60, 90, 120],
  );
  assert.equal(refresh([]), 60);
  void none;
});

test("somebody on a very slow device still counts as playing", () => {
  const { room, me } = play({ map: "splinter" });
  for (let i = 0; i < 5 * TICK; i++) room.advance();
  assert.ok(!me.moved);
  room.input(me, [[room.tick - 30, 0, 0, 0]]);
  assert.ok(!me.moved, "standing still is not playing");
  room.input(me, [[room.tick - 90, 0, -1, 0]]);
  assert.ok(me.moved);
});
