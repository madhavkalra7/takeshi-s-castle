import test from "node:test";
import assert from "node:assert/strict";
import { World, newPlayer, step, separate, TICK } from "../shared/sim.js";
import { buildCourse, courseInfo, rng } from "../shared/courses.js";
import {
  Tug,
  RopeMotion,
  beat,
  botPress,
  judge,
  place,
  readState,
  teamOf,
  EDGE,
} from "../shared/tug.js";

const course = buildCourse("tug", 1),
  LIMIT = courseInfo("tug").time * TICK;
const line = (a, b) => [
  ...Array.from({ length: a }, (_, i) => i),
  ...Array.from({ length: b }, (_, i) => 6 + i),
];
// A full match, the way the server runs it. `who` says when a slot presses.
function match(slots, who, { physics = false } = {}) {
  const players = slots.map((s) => newPlayer(course, s)),
    tug = new Tug(course, players),
    world = physics && new World(course);
  let t = 0;
  while (tug.winner === null && ++t <= LIMIT) {
    for (const p of players) if (who(p, t)) tug.press(p, t);
    tug.step(t);
  }
  if (tug.winner === null) tug.timeUp();
  const wet = [],
    end = tug.wonAt;
  if (physics)
    for (t = end + 1; t <= end + 4 * TICK; t++) {
      tug.step(t);
      for (const p of players) {
        step(world, p, { x: 1, z: 1, jump: true, dive: true }, t);
        if (p.ev & 4) wet.push([p.slot, (t - end) / TICK]);
      }
      separate(players);
    }
  return { tug, players, wet, time: end / TICK };
}
const bots = (seed, level = "normal") => {
  const r = rng(seed);
  return (p, t) => botPress(p, t, level, r);
};
// Never early, rarely late: what someone who listens manages.
const careful = (seed) => {
  const r = rng(seed + 9e6);
  let plan = {};
  return (t) => {
    const { n, next } = beat(t + 14);
    if (n >= 0 && plan.n !== n) {
      const k = r();
      plan = { n, at: beat(t + 14).at + (k < 0.85 ? 1 : k < 0.97 ? 8 : 40) };
    }
    return next && t === plan.at;
  };
};
const share = (n, f) => {
  let k = 0;
  for (let seed = 1; seed <= n; seed++) k += f(seed);
  return k / n;
};

test("the beat starts at 75 a minute, only ever gets faster and ends near 130", () => {
  let last = 48,
    n = -1;
  for (let t = 0; t < LIMIT; t++) {
    const b = beat(t);
    assert.ok(b.n === n || b.n === n + 1);
    assert.ok(b.phase >= 0 && b.phase < 1 && b.next > t);
    if (b.n > n && b.n > 0) {
      const gap = b.next - b.at;
      assert.ok(gap === last || gap === last - 1);
      last = gap;
    }
    n = b.n;
  }
  assert.equal(3600 / (beat(150).next - beat(150).at), 75);
  assert.ok(3600 / last > 125 && 3600 / last < 135);
  assert.equal(beat(0).n, -1);
  assert.ok(Math.abs(beat(100.5).phase - 4.5 / 48) < 1e-9);
});
test("the windows are fair to a thumb: about 90 ms for a two, 170 for a one", () => {
  for (const t of [100, 1000, 4000]) {
    const { next } = beat(t),
      of = (d) => judge(next + d);
    for (const d of [-5, 0, 5]) assert.equal(of(d), 2);
    for (const d of [-10, -7, 8, 10]) assert.equal(of(d), 1);
    for (const d of [-13, 13]) assert.equal(of(d), 0);
  }
  assert.equal(judge(5), 0);
});
test("everyone stands on their own deck and faces the water", () => {
  for (let slot = 0; slot < 12; slot++)
    for (const pull of [-2.9, 0, 2.9]) {
      const q = place(course, slot, pull),
        side = teamOf(slot) ? 1 : -1;
      assert.ok(side * q.x > EDGE && side * q.x < 19 - 1.6, `${slot} ${q.x}`);
      assert.equal(q.y, 2.4);
      assert.ok(Math.sin(q.yaw) * side < -0.6);
    }
});
test("equal sides win equally often, whatever their size", () => {
  for (const [a, b] of [
    [6, 6],
    [6, 3],
    [1, 1],
  ]) {
    const left = share(
      400,
      (seed) => match(line(a, b), bots(seed * 31 + a * 7 + b)).tug.winner === 0,
    );
    assert.ok(left > 0.42 && left < 0.58, `${a} v ${b}: ${left}`);
  }
});
test("matches end by themselves, most of them within 25 to 50 seconds", () => {
  for (const level of ["easy", "normal", "hard"]) {
    const times = Array.from(
      { length: 120 },
      (_, i) => match(line(6, 6), bots(i + 77, level)).time,
    ).sort((x, y) => x - y);
    assert.ok(times[12] > 18, `${level}: some last only ${times[12]} s`);
    assert.ok(times[60] > 30 && times[60] < 50, `${level}: ${times[60]} s`);
    assert.ok(times[118] < LIMIT / TICK, `${level}: ran into the clock`);
  }
});
test("a careful player tips the scales on easy, less on normal, not on hard", () => {
  const [easy, normal, hard] = ["easy", "normal", "hard"].map((level) =>
    share(300, (seed) => {
      const others = bots(seed * 17, level),
        me = careful(seed);
      return (
        match(line(6, 6), (p, t) => (p.slot === 3 ? me(t) : others(p, t))).tug
          .winner === 0
      );
    }),
  );
  assert.ok(easy > 0.75, `easy ${easy}`);
  assert.ok(normal > 0.57 && normal < easy, `normal ${normal}`);
  assert.ok(hard > 0.4 && hard < 0.6, `hard ${hard}`);
});
test("keeping time beats pressing at random, and mashing beats nothing", () => {
  const perfect = (t) => t === beat(t).at,
    mash = (every) => (t) => t % every === 0,
    pit = (a, b) =>
      match(line(3, 3), (p, t) => (teamOf(p.slot) ? b(t, p) : a(t, p))).tug;
  const r = rng(5);
  // One press a beat, but anywhere in it.
  const random = (t, p) => {
    const b = beat(t);
    if (p.n !== b.n) {
      p.n = b.n;
      p.at = b.at + Math.floor(r() * (b.next - b.at));
    }
    return t === p.at;
  };
  assert.equal(pit(perfect, random).winner, 0);
  assert.equal(pit(random, perfect).winner, 1);
  for (const every of [2, 4, 7, 9, 14, 20]) {
    const tug = pit(mash(every), random);
    assert.equal(tug.winner, 1, `mashing every ${every} ticks won`);
    assert.ok(tug.timing(tug.players[0]) < 0.25);
  }
  // Twice as fast as the drum, every other press dead on it.
  const double = (t) => {
    const b = beat(t);
    return t === b.at || t === Math.round((b.at + b.next) / 2);
  };
  assert.equal(pit(double, random).winner, 1);
});
test("the losers are all in the water within two and a half seconds", () => {
  for (const [a, b] of [
    [6, 6],
    [6, 1],
    [2, 5],
  ])
    for (let seed = 1; seed <= 12; seed++) {
      const { tug, players, wet } = match(line(a, b), bots(seed), {
          physics: true,
        }),
        lost = players.filter((p) => teamOf(p.slot) !== tug.winner);
      assert.equal(wet.length, lost.length);
      for (const [slot, after] of wet) {
        assert.notEqual(teamOf(slot), tug.winner);
        assert.ok(after < 2.5, `slot ${slot} took ${after} s`);
      }
      for (const p of players)
        if (teamOf(p.slot) === tug.winner)
          assert.ok(p.rope && !p.out && Math.abs(p.x) < 18, String(p.x));
        else assert.ok(p.out && !p.rope);
      // One after another, not all at once.
      if (wet.length === 6)
        assert.ok(wet.at(-1)[1] - wet[0][1] > 0.8, "no cascade");
    }
});
test("when the clock runs out whoever is ahead wins, and the rest get wet", () => {
  const lazy = (p, t) => p.slot === 0 && t < 400 && t === beat(t).at,
    { tug, wet, time } = match(line(2, 2), lazy, { physics: true });
  assert.equal(time, LIMIT / TICK);
  assert.equal(tug.winner, 0);
  assert.equal(wet.length, 2);
  assert.ok(
    wet.every(([, after]) => after < 2.5),
    JSON.stringify(wet),
  );
  const none = match(line(1, 1), () => false, { physics: true });
  assert.ok(none.tug.winner === 0 || none.tug.winner === 1);
  assert.equal(none.wet.length, 1);
});
test("the same presses give the same match", () => {
  const go = () => {
    const { tug, players } = match(line(5, 4), bots(12), { physics: true });
    return [tug.state(), players.map((p) => ({ ...p }))];
  };
  assert.deepEqual(go(), go());
});
test("the state survives the trip to the browser", () => {
  const { tug } = match(line(6, 6), bots(3)),
    s = readState(JSON.parse(JSON.stringify(tug.state())));
  assert.equal(s.winner, tug.winner);
  assert.equal(s.wonAt, tug.wonAt);
  assert.deepEqual(s.last, tug.last);
  assert.ok(Math.abs(s.pull - tug.pull) < 1e-3);
  assert.ok(JSON.stringify(tug.state()).length < 70);
  const fresh = new Tug(course, [newPlayer(course, 0)]);
  assert.equal(readState(fresh.state()).winner, null);
});
test("twenty uneven updates a second still draw a smooth rope", () => {
  const players = line(6, 6).map((s) => newPlayer(course, s)),
    tug = new Tug(course, players),
    who = bots(4),
    r = rng(8),
    truth = [],
    mail = [],
    rope = new RopeMotion(3);
  for (let t = 1; t < 25 * TICK; t++) {
    for (const p of players) if (who(p, t)) tug.press(p, t);
    tug.step(t);
    truth.push(tug.pull);
    if (t % 3 === 0) mail.push([t + 6 + Math.floor(r() * 6), tug.state()]);
  }
  let state = null,
    was = null,
    wasV = null,
    miss = 0;
  const jolts = [];
  // The screen runs at 60 Hz with a little jitter of its own.
  for (let tick = 10; tick < 25 * TICK - 12;) {
    const dt = (1 + (r() - 0.5) * 0.5) / TICK;
    tick += dt * TICK;
    while (mail.length && mail[0][0] <= tick) state = mail.shift()[1];
    if (!state) continue;
    rope.update(dt, tick, readState(state));
    if (was !== null) {
      const v = (rope.pull - was) / dt;
      if (wasV !== null) jolts.push(Math.abs(v - wasV));
      wasV = v;
    }
    was = rope.pull;
    miss += Math.abs(rope.pull - truth[Math.floor(tick) - 1]);
  }
  // Heaves are jerks by nature; between them nothing may twitch.
  jolts.sort((a, b) => a - b);
  const n = jolts.length;
  assert.ok(n > 1000);
  assert.ok(jolts[n >> 1] < 0.03 && jolts[Math.floor(n * 0.99)] < 0.6);
  assert.ok(jolts.at(-1) < 2, `jumped by ${jolts.at(-1)} m/s in one frame`);
  assert.ok(miss / n < 0.06, `off by ${miss / n} m on average`);
});
