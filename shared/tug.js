// Tug of War: everybody pulls on the drum beat, and the side that keeps better
// time drags the other into the lake. Shared by the server, the bots and the
// view, so nothing here may depend on a clock or on chance.
import { DT, TICK } from "./sim.js";

export const SIDE = 6,
  // Both decks end this far from the middle.
  EDGE = 3;
export const teamOf = (slot) => (slot < SIDE ? 0 : 1);
// How far the rope travels before the front pair of feet is over the edge.
export const reachOf = (course) =>
  Math.abs(course.checkpoints[0].spots[0][0]) - EDGE;

// The drum: 75 beats a minute at first, one tick quicker every third beat, 129
// from the fortieth second on. AT holds the beat going on at every tick.
const SLOW = 48,
  FAST = 28,
  BEATS = [2 * SLOW],
  AT = [];
while (AT.length < 200 * TICK) {
  const n = BEATS.length - 2;
  while (AT.length < BEATS[n + 1]) AT.push(n);
  BEATS.push(BEATS[n + 1] + Math.max(FAST, SLOW - Math.floor((n + 1) / 3)));
}
const during = (tick) =>
    AT[Math.max(0, Math.min(AT.length - 1, Math.floor(tick)))],
  began = (n) => BEATS[Math.max(0, n)] - (n < 0 ? SLOW : 0);
// n = -1 before the first beat; `at` and `next` are the ticks of the current
// and the next one, and phase runs 0..1 between them.
export function beat(tick) {
  const n = during(tick),
    at = began(n),
    next = began(n + 1);
  return { n, at, next, phase: Math.max(0, (tick - at) / (next - at)) };
}
// The beat a press at this tick was meant for: the nearest.
function meant(tick) {
  const n = during(tick);
  return tick - began(n) > began(n + 1) - tick ? n + 1 : n;
}
// How good a press at this tick is: 2 on the beat, 1 close, 0 off. The windows
// lean a little late, because screens and fingers do.
const LATE = 11;
export function judge(tick) {
  const n = meant(tick),
    d = tick - BEATS[n];
  return d >= -5 && d <= 6 ? 2 : d >= -10 && d <= LATE ? 1 : 0;
}
// One pair of hands: `n` is the beat they last pressed for, `q` how well. The
// first press of a beat counts and a second one spoils it; once that heave is
// over it spoils the next one instead, so hammering the button never pays.
export const hands = () => ({ n: -1, q: 0 });
export function tap(h, tick) {
  const n = meant(tick);
  if (n < 0) return 0;
  if (h.n < n) {
    h.n = n;
    return (h.q = judge(tick));
  }
  if (tick > BEATS[n] + LATE) h.n = n + 1;
  return (h.q = 0);
}

// Where a slot stands when the rope has moved `pull` metres (positive: toward
// team 1). Everyone faces the other side, turned a little toward the rope.
const TURN = 0.62;
export function place(course, slot, pull, out = {}) {
  const [x, , z] = course.checkpoints[0].spots[slot];
  out.x = x + pull;
  out.y = course.topY;
  out.z = z;
  out.yaw = (teamOf(slot) ? -1 : 1) * (Math.PI / 2 + Math.sign(z) * TURN);
  return out;
}

// The rope is heavy: a heave drives it for a few ticks, drag stops it, and its
// own weight sags it back toward the middle.
const DRIVE = 10,
  DRAG = 2.6,
  SAG = 0.5,
  // After the win the rope runs on this far while the winners stagger back.
  STAGGER = 1.4,
  RUN_OUT = 5;
// One tick of it. `r` needs {pull, speed, push, n, winner, reach}; the view runs
// the same function to get from the last snapshot to the present.
export function glide(r, tick) {
  if (r.winner === null) {
    const b = beat(tick - LATE - 1);
    if (b.n === r.n && b.n >= 0 && tick - LATE - 1 - b.at < DRIVE)
      r.speed += r.push / DRIVE;
    r.speed -= (SAG * r.pull + DRAG * r.speed) * DT;
  } else {
    const goal = (r.winner ? 1 : -1) * (r.reach + STAGGER);
    r.speed +=
      (RUN_OUT * RUN_OUT * (goal - r.pull) - 2 * RUN_OUT * r.speed) * DT;
  }
  r.pull += r.speed * DT;
}

const clamp = (v, a) => Math.max(-a, Math.min(a, v));
export class Tug {
  constructor(course, players) {
    this.course = course;
    this.players = players;
    this.reach = reachOf(course);
    this.sides = [0, 1].map((t) =>
      players
        .filter((p) => teamOf(p.slot) === t)
        .sort((a, b) => a.slot - b.slot),
    );
    this.hands = new Map(players.map((p) => [p, { ...hands(), sum: 0 }]));
    this.pull = this.speed = this.push = this.tick = this.wonAt = 0;
    this.n = -1;
    this.winner = this.spillAt = null;
    this.uneven = 0.25;
    this.last = Array(2 * SIDE).fill(0);
    for (const p of players) {
      p.rope = 1;
      p.team = teamOf(p.slot);
    }
    this.hold();
  }
  // Someone on the rope pressed Jump at this tick.
  press(p, tick) {
    if (!p.rope || this.winner !== null) return 0;
    return tap(this.hands.get(p), tick);
  }
  step(tick) {
    this.tick = tick;
    const b = beat(tick - LATE - 1);
    if (this.winner === null && b.n >= 0 && b.at === tick - LATE - 1)
      this.heave(b.n, tick);
    glide(this, tick);
    if (this.winner === null && Math.abs(this.pull) >= this.reach)
      this.win(this.pull > 0 ? 1 : 0);
    if (this.winner !== null) this.spill(tick);
    this.hold();
  }
  // The beat is over. The average of each side counts, so numbers never do.
  heave(n, tick) {
    const [a, b] = this.sides.map((side) => {
        let sum = 0;
        for (const p of side) {
          const h = this.hands.get(p),
            q = h.n === n ? h.q : 0;
          this.last[p.slot] = q;
          h.sum += q;
          sum += q;
        }
        return sum / (side.length || 1);
      }),
      d = b - a;
    // Measured against how uneven the last heaves were: two champions six a
    // side and two beginners one a side fight for about as long. Later heaves
    // move the rope further, so every match ends.
    this.push =
      clamp(d / Math.max(0.15, Math.sqrt(this.uneven)), 3) *
      DRAG *
      (0.36 + (0.013 * tick) / TICK);
    this.uneven += (d * d - this.uneven) * 0.12;
    this.n = n;
  }
  // Everybody on the rope goes where it goes.
  hold() {
    for (const p of this.players)
      if (p.rope) {
        place(this.course, p.slot, this.pull, p);
        p.vx = this.speed;
        p.vy = p.vz = 0;
        p.ground = 1;
      }
  }
  // The clock ran out: whoever is ahead wins, and a dead heat is a coin toss.
  timeUp() {
    if (this.winner === null)
      this.win(this.pull ? (this.pull > 0 ? 1 : 0) : this.course.seed & 1);
  }
  win(team) {
    this.winner = team;
    this.wonAt = this.tick;
  }
  // The losers let go one after another, front to back, and fly off the end.
  spill(tick) {
    if (Math.abs(this.pull) >= this.reach) this.spillAt ??= tick;
    if (this.spillAt === null) return;
    const to = this.winner ? 1 : -1;
    this.sides[1 - this.winner].forEach((p, i) => {
      const left = -to * p.x - EDGE;
      if (p.rope) {
        if (tick >= this.spillAt + i * 7) fling(p, to, left, i);
      } else if (p.ground && !p.out && !(p.down > 0) && left > -RIM) {
        // Someone bumped into them and they stopped short: once more.
        if (to * p.vx < 2) fling(p, to, left, i);
      }
    });
  }
  // How well someone kept time so far, 0..1.
  timing(p) {
    return this.n < 0 ? 0 : this.hands.get(p).sum / (2 * (this.n + 1));
  }
  // For the snapshots; readState() turns it back into names.
  state() {
    return [
      this.tick,
      Math.round(this.pull * 1e3),
      Math.round(this.speed * 1e3),
      Math.round(this.push * 1e3),
      this.n,
      this.winner ?? -1,
      this.wonAt,
      this.last.reduce((bits, q, i) => bits + q * 4 ** i, 0),
    ];
  }
}
export function readState(a) {
  return {
    t: a[0],
    pull: a[1] / 1e3,
    speed: a[2] / 1e3,
    push: a[3] / 1e3,
    n: a[4],
    winner: a[5] < 0 ? null : a[5],
    wonAt: a[6],
    last: Array.from(
      { length: 2 * SIDE },
      (_, i) => Math.floor(a[7] / 4 ** i) % 4,
    ),
  };
}

// Off their feet: a hop, a slide along the boards on belly or back, and enough
// speed left at the edge (3 m/s) to clear it. No steering until they are wet.
const RIM = 0.4,
  HOP = [2.2, 3, 2.5, 3.4, 2.2, 3];
function fling(p, to, left, i) {
  const vy = HOP[i % 6],
    air = vy / 10;
  p.rope = 0;
  p.vx =
    to * (Math.sqrt(49 * air * air + 14 * Math.max(0, left) + 9) - 7 * air);
  p.vy = vy;
  p.vz = i % 2 ? 0.5 : -0.5;
  p.yaw = (to * Math.PI) / 2;
  p.ground = p.air = 0;
  p.jumped = 1;
  p.safe = 4;
  if (i % 3 === 1) p.stun = 4;
  else p.dive = 4;
}

// The rope on screen. Snapshots come 20 times a second and a little late: the
// last one is run forward to the present, and what it got wrong is eased out by
// a critically damped spring, so neither place nor speed ever jumps.
const EASE = 10;
export class RopeMotion {
  constructor(reach) {
    this.reach = reach;
    this.pull = this.speed = this.off = this.offV = 0;
    this.r = null;
  }
  update(dt, tick, state) {
    const now = Math.floor(tick);
    if (this.r) {
      const k = Math.exp(-EASE * dt),
        b = (this.offV + EASE * this.off) * dt;
      this.off = (this.off + b) * k;
      this.offV = (this.offV - EASE * b) * k;
      this.run(now);
      this.pull = this.at(tick) + this.off;
      this.speed = this.r.speed + this.offV;
    }
    if (!state || state.t === this.seen) return;
    // Newer news: nothing moves this frame, the difference is eased out.
    const fresh = !this.r;
    this.seen = this.t = state.t;
    this.r = { ...state, reach: this.reach };
    this.was = this.r.pull;
    this.run(now);
    this.off = this.pull - this.at(tick);
    this.offV = this.speed - this.r.speed;
    if (fresh || Math.abs(this.off) > 2.5) {
      this.off = this.offV = 0;
      this.pull = this.at(tick);
      this.speed = this.r.speed;
    }
  }
  run(now) {
    for (let n = 0; this.t < now && n < 90; n++) {
      this.was = this.r.pull;
      glide(this.r, ++this.t);
    }
  }
  at(tick) {
    return (
      this.was +
      (this.r.pull - this.was) * Math.max(0, Math.min(1, tick - this.t))
    );
  }
}

// How far off the beat a bot's press lands (standard deviation in ticks) and how
// often it misses one altogether.
const SKILL = { easy: [7, 0.05], normal: [5.2, 0.02], hard: [4.2, 0.005] },
  plans = new WeakMap();
// Asked every tick: does this bot press now?
export function botPress(p, tick, difficulty, rand = Math.random) {
  if (!p.rope) return false;
  const n = meant(tick);
  let plan = plans.get(p);
  if (plan?.n !== n) {
    const [spread, miss] = SKILL[difficulty] || SKILL.normal,
      bell =
        Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
    plan = {
      n,
      at: rand() < miss ? Infinity : Math.round(BEATS[n] + 0.5 + bell * spread),
    };
    plans.set(p, plan);
  }
  if (!(tick >= plan.at)) return false;
  plan.at = Infinity;
  return true;
}
