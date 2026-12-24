// Lake Football: two teams, one ball, boards all round so that it never goes
// out. Shared by the server, the bots and the view: how a ball flies, what a
// kick does and what one contestant may do. Only the server runs `Football`.
import { DT, TICK } from "./sim.js";

export const SIDE = 6,
  // Half the pitch, from the middle to the boards, in metres.
  LONG = 20,
  WIDE = 12,
  // How much of each corner is cut off, so that no ball gets stuck there.
  CUT = 2.6,
  GOAL = { half: 2.7, high: 2.25, deep: 1.7 },
  // The keeper may use their hands this far out.
  BOX = { deep: 5, half: 5.6 },
  RADIUS = 0.16,
  // Shares of the speed on a course: a jog, a sprint, and what the ball costs.
  JOG = 0.78,
  SPRINT = 1.02,
  DRIBBLE = 0.9,
  POST = 0.07;
export const PHASE = { KICKOFF: 0, PLAY: 1, GOAL: 2, OVER: 3 };
// What just happened to the ball, for the view to show and sound.
export const HIT = {
  PASS: 1,
  SHOT: 2,
  POST: 3,
  SAVE: 4,
  BOARD: 5,
  HEAD: 6,
  TACKLE: 7,
  NET: 8,
};
// From a goal to the restart (time for a cheer and a slow-motion replay), then
// a breath before the whistle.
export const PAUSE = 5.6 * TICK,
  READY = 1.3 * TICK,
  GOLDEN = 45 * TICK,
  // The longest useful run-up of a shot.
  FULL = 0.75 * TICK;
export const teamOf = (slot) => (slot < SIDE ? 0 : 1);
// Which way a team attacks along x.
export const toward = (team) => (team ? -1 : 1);
const { abs, sign, min, max, hypot, sqrt } = Math,
  clamp = (v, a, b) => max(a, min(b, v));

// The ball --------------------------------------------------------------------
// y is measured from the grass.
const G = 13,
  AIR = 0.1,
  ROLL = 0.42,
  FRICTION = 1;
export const newBall = (x = 0, z = 0) => ({
  x,
  y: RADIUS,
  z,
  vx: 0,
  vy: 0,
  vz: 0,
});
const inMouth = (b) => abs(b.z) < GOAL.half && b.y < GOAL.high;
// Bounces b off a surface with the normal (nx, ny, nz); true when it was hit.
function bounce(b, nx, ny, nz, spring) {
  const v = b.vx * nx + b.vy * ny + b.vz * nz;
  if (v >= 0) return false;
  const k = -(1 + spring) * v;
  b.vx += k * nx;
  b.vy += k * ny;
  b.vz += k * nz;
  return v < -2.5;
}
// One tick of free flight. Returns a HIT when it struck something.
export function fly(b, dt = DT) {
  const n = 3,
    h = dt / n;
  let hit = 0;
  for (let i = 0; i < n; i++) hit = drift(b, h) || hit;
  return hit;
}
function drift(b, h) {
  let hit = 0;
  const low = b.y <= RADIUS + 0.005 && abs(b.vy) < 0.6;
  if (low) {
    b.y = RADIUS;
    b.vy = 0;
    const v = hypot(b.vx, b.vz),
      k = v > 0.05 ? max(0, 1 - ((ROLL * v + FRICTION) * h) / v) : 0;
    b.vx *= k;
    b.vz *= k;
  } else {
    b.vy -= G * h;
    const k = 1 - AIR * h;
    b.vx *= k;
    b.vz *= k;
  }
  b.x += b.vx * h;
  b.y += b.vy * h;
  b.z += b.vz * h;
  if (b.y < RADIUS) {
    b.y = RADIUS;
    if (b.vy < -1.6) {
      b.vy *= -0.56;
      b.vx *= 0.88;
      b.vz *= 0.88;
    } else b.vy = 0;
  }
  const side = sign(b.x) || 1,
    out = abs(b.x) - LONG;
  // In the net: it gives, and takes the pace off the ball.
  if (out > 0 && (abs(b.z) < GOAL.half + 0.2 || out > 0.4)) {
    const back = GOAL.deep - RADIUS,
      edge = GOAL.half - RADIUS;
    let soft = false;
    if (out > back) ((b.x = side * (LONG + back)), (soft = true));
    if (abs(b.z) > edge) ((b.z = sign(b.z) * edge), (soft = true));
    if (b.y > GOAL.high - RADIUS) ((b.y = GOAL.high - RADIUS), (soft = true));
    if (soft) {
      if (hypot(b.vx, b.vz) > 3) hit = HIT.NET;
      b.vx *= -0.08;
      b.vz *= 0.15;
      b.vy = min(b.vy, 0);
    }
    return hit;
  }
  // The frame of the goal.
  if (abs(out) < 0.6 && abs(b.z) < GOAL.half + 0.6) {
    const reach = RADIUS + POST,
      px = b.x - side * LONG;
    for (const s of [-1, 1]) {
      const pz = b.z - s * GOAL.half,
        d = hypot(px, pz);
      if (d < reach && b.y < GOAL.high && d > 1e-6) {
        b.x += (px / d) * (reach - d);
        b.z += (pz / d) * (reach - d);
        if (bounce(b, px / d, 0, pz / d, 0.62)) hit = HIT.POST;
      }
    }
    const py = b.y - GOAL.high,
      d = hypot(px, py);
    if (d < reach && abs(b.z) < GOAL.half && d > 1e-6) {
      b.x += (px / d) * (reach - d);
      b.y += (py / d) * (reach - d);
      if (bounce(b, px / d, py / d, 0, 0.62)) hit = HIT.POST;
    }
  }
  if (abs(b.x) > LONG - RADIUS && !inMouth(b)) {
    b.x = side * (LONG - RADIUS);
    if (bounce(b, -side, 0, 0, 0.6)) hit ||= HIT.BOARD;
  }
  if (abs(b.z) > WIDE - RADIUS) {
    b.z = sign(b.z) * (WIDE - RADIUS);
    if (bounce(b, 0, 0, -sign(b.z), 0.6)) hit ||= HIT.BOARD;
  }
  const over =
    (abs(b.x) + abs(b.z) - (LONG + WIDE - CUT)) / Math.SQRT2 + RADIUS;
  if (over > 0) {
    const nx = -side / Math.SQRT2,
      nz = -sign(b.z) / Math.SQRT2;
    b.x += nx * over;
    b.z += nz * over;
    if (bounce(b, nx, 0, nz, 0.6)) hit ||= HIT.BOARD;
  }
  return hit;
}
export const isGoal = (b) =>
  abs(b.x) > LONG + RADIUS && abs(b.z) < GOAL.half ? (b.x > 0 ? 0 : 1) : -1;

// What a contestant does -------------------------------------------------------
// Runs on both ends before step(): sprinting, the run-up of a shot, and which
// buttons mean something else with the ball at your feet. `still` is a kick-off.
export function footwork(p, i, still = false, dt = DT) {
  p.shot = 0;
  p.wind ??= 1;
  if (still) {
    p.charge = 0;
    p.pace = 1;
    return { x: 0, z: 0, jump: false, dive: false };
  }
  const run = !!i.burst && !p.tired && hypot(i.x, i.z) > 0.3;
  p.wind = clamp(p.wind + (run ? -dt / 2.8 : dt / 5), 0, 1);
  if (p.wind <= 0) p.tired = 1;
  else if (p.wind > 0.3) p.tired = 0;
  if (i.kick) p.charge = min(FULL, (p.charge || 0) + 1);
  else if (p.charge) {
    p.shot = p.charge;
    p.charge = 0;
  }
  const armed = p.ball && p.charge > 6;
  p.pace = (run ? SPRINT : JOG) * (p.ball ? DRIBBLE : 1) * (armed ? 0.75 : 1);
  return {
    x: i.x,
    z: i.z,
    jump: !!i.jump && !p.ball,
    dive: !!i.dive && !p.ball,
  };
}
// Which way someone means to play it: where they steer, or where they look.
export function heading(p, i) {
  const l = hypot(i?.x || 0, i?.z || 0);
  return l > 0.25
    ? [i.x / l, i.z / l, true]
    : [Math.sin(p.yaw), Math.cos(p.yaw), false];
}
// Speed for a pass along the ground that arrives with some pace left.
const roll = (d) => clamp(4.2 + 0.58 * d, 5.5, 15);
// The velocity of a shot. `power` runs 0..1; past nine tenths it goes over.
// `to` is the spot between the posts (-1..1), or null to read the steering.
export function shotOf(p, i, power, to = null) {
  const team = teamOf(p.slot),
    gx = toward(team) * LONG,
    dx = gx - p.x,
    [hx, hz, steers] = heading(p, i),
    far = hypot(dx, p.z);
  let x, z;
  // Aimed at the goal unless the player clearly steers somewhere else.
  const aims = to !== null || (hx * dx + hz * -p.z) / (far || 1) > 0.1;
  if (aims) {
    const lean =
      to ?? (steers ? clamp(hz * 1.7, -1, 1) : clamp(hz * 2, -0.6, 0.6));
    x = dx;
    z = lean * (GOAL.half - 0.5) - p.z;
  } else {
    x = hx * 14;
    z = hz * 14;
  }
  const d = max(1.5, hypot(x, z)),
    v = 12 + 8 * power,
    t = d / (v * 0.96),
    high = power > 0.9 ? 1.9 + (power - 0.9) * 14 : 0.3 + power * 1.55;
  return {
    vx: (x / d) * v,
    vz: (z / d) * v,
    vy: clamp((high - RADIUS + 0.5 * G * t * t) / t, 0, 9),
  };
}
// How clear the way is from a to b for a ball along the grass: metres to the
// nearest rival beside it.
export function clearance(ax, az, bx, bz, rivals) {
  const dx = bx - ax,
    dz = bz - az,
    l2 = dx * dx + dz * dz || 1;
  let best = 9;
  for (const q of rivals) {
    const k = clamp(((q.x - ax) * dx + (q.z - az) * dz) / l2, 0, 1);
    if (k < 0.08) continue;
    best = min(best, hypot(q.x - ax - dx * k, q.z - az - dz * k));
  }
  return best;
}
// Who a pass is meant for. Everybody: [{slot, x, z, vx, vz}].
export function receiver(p, i, all, lob = false) {
  const team = teamOf(p.slot),
    [hx, hz, steers] = heading(p, i),
    rivals = all.filter((q) => teamOf(q.slot) !== team);
  let best = null,
    top = -Infinity;
  for (const q of all) {
    if (q === p || q.slot === p.slot || teamOf(q.slot) !== team) continue;
    const x = q.x + (q.vx || 0) * 0.35 - p.x,
      z = q.z + (q.vz || 0) * 0.35 - p.z,
      d = hypot(x, z);
    if (d < 1.6 || d > 32) continue;
    const straight = (x * hx + z * hz) / d;
    if (straight < (steers ? 0.55 : 0.1)) continue;
    const s =
      straight * 1.6 -
      abs(d - (lob ? 13 : 8)) * 0.035 +
      (lob
        ? 0
        : min(clearance(p.x, p.z, p.x + x, p.z + z, rivals), 1.4) * 0.35) +
      ((x * toward(team)) / d) * 0.15;
    if (s > top) ((top = s), (best = q));
  }
  return best;
}
// The velocity of a pass to `q`, or straight ahead when nobody is there.
export function passOf(p, i, q, lob = false) {
  const [hx, hz] = heading(p, i);
  let x = hx * (lob ? 13 : 9),
    z = hz * (lob ? 13 : 9);
  if (q) {
    x = q.x - p.x;
    z = q.z - p.z;
    // Into their stride.
    const t = lob ? 1.15 : hypot(x, z) / (roll(hypot(x, z)) * 0.8);
    x = clamp(q.x + (q.vx || 0) * t * 0.8, -LONG + 0.8, LONG - 0.8) - p.x;
    z = clamp(q.z + (q.vz || 0) * t * 0.8, -WIDE + 0.8, WIDE - 0.8) - p.z;
  }
  const d = max(1, hypot(x, z));
  if (!lob) {
    const v = roll(d);
    return { vx: (x / d) * v, vz: (z / d) * v, vy: 0.6 };
  }
  const t = 0.75 + d * 0.042;
  return { vx: x / t, vz: z / t, vy: (G * t) / 2 };
}
// Where the ball is while somebody runs with it: just ahead of their feet, or
// in the arms of a keeper.
export function carried(p, hands, out = {}) {
  const d = hands ? 0.42 : 0.55,
    s = Math.sin(p.yaw),
    c = Math.cos(p.yaw);
  out.x = p.x + s * d;
  out.z = p.z + c * d;
  out.y = hands ? 1.12 : RADIUS;
  // Never through the boards.
  const end =
    LONG + (abs(out.z) < GOAL.half - 0.25 ? GOAL.deep - 0.1 : 0) - RADIUS;
  out.x = clamp(out.x, -end, end);
  out.z = clamp(out.z, -WIDE + RADIUS, WIDE - RADIUS);
  return out;
}

// Line-ups ----------------------------------------------------------------------
// Field players by how many there are, in shares of half a pitch, attacking +x.
const SHAPE = {
  1: [[0.05, 0]],
  2: [
    [0.35, 0.1],
    [-0.45, -0.05],
  ],
  3: [
    [0.45, 0.25],
    [-0.05, -0.4],
    [-0.55, 0.1],
  ],
  4: [
    [0.5, 0.05],
    [0.05, -0.55],
    [0, 0.55],
    [-0.55, 0],
  ],
  5: [
    [0.5, -0.4],
    [0.45, 0.45],
    [-0.05, 0],
    [-0.55, -0.42],
    [-0.55, 0.42],
  ],
  6: [
    [0.5, -0.4],
    [0.45, 0.45],
    [0, 0],
    [-0.5, -0.5],
    [-0.5, 0.5],
    [-0.75, 0],
  ],
};
export const shape = (n, k) => SHAPE[clamp(n, 1, 6)][k % clamp(n, 1, 6)];
// Where the twelve stand before anybody has a job.
export function lineUp(slot) {
  const t = teamOf(slot),
    [x, z] = shape(6, slot % SIDE);
  return [toward(t) * (x * 8 - 10.5), z * WIDE];
}

// The match, on the server --------------------------------------------------------
const REACH = 0.72,
  HOLD = 0.72;
export class Football {
  // Everyone in `players` has a slot; `bots` are the slots a bot plays.
  constructor(
    course,
    players,
    { bots = new Set(), random = Math.random } = {},
  ) {
    this.floor = course.topY;
    this.players = players;
    this.bots = bots;
    this.random = random;
    this.score = [0, 0];
    this.tally = new Map(players.map((p) => [p.slot, { goals: 0, saves: 0 }]));
    this.keeper = [0, 1].map((t) => {
      const mine = players.filter((p) => teamOf(p.slot) === t),
        able = mine.filter((p) => bots.has(p.slot));
      return mine.length > 1 && able.length ? able.at(-1).slot : -1;
    });
    this.golden = false;
    this.winner = null;
    this.scorer = this.helper = -1;
    this.hit = this.hitAt = 0;
    this.tick = 0;
    // People before bots; between equals a coin decides.
    const [a, b] = [0, 1].map(
      (t) =>
        players.filter((p) => teamOf(p.slot) === t && !bots.has(p.slot)).length,
    );
    this.kickoff(a === b ? +(random() < 0.5) : +(b > a), 0);
  }
  on(p) {
    return !p.out && !p.gone && !(p.down > 0);
  }
  at(slot) {
    return this.players.find((p) => p.slot === slot);
  }
  side(team) {
    return this.players.filter((p) => teamOf(p.slot) === team && this.on(p));
  }
  // The field players of a side, people first: they get to play up front.
  field(team) {
    return this.side(team)
      .filter((p) => p.slot !== this.keeper[team])
      .sort(
        (a, b) =>
          this.bots.has(a.slot) - this.bots.has(b.slot) || a.slot - b.slot,
      );
  }
  kickoff(team, at) {
    this.phase = PHASE.KICKOFF;
    this.until = at;
    this.ball = newBall();
    this.owner = -1;
    this.hands = false;
    this.meant = -1;
    this.touch = [-1, -1];
    this.barred = new Map();
    this.duel = new Map();
    this.calls = new Map();
    this.kickedAt = this.gotAt = -99;
    this.shooter = -1;
    for (const t of [0, 1]) {
      const list = this.field(t),
        k = toward(t);
      list.forEach((p, i) => {
        const [x, z] = shape(list.length, i);
        this.put(
          p,
          t === team && !i ? -0.55 * k : k * (x * 7.5 - 9.5),
          t === team && !i ? 0 : z * WIDE * 0.9,
          k,
        );
      });
      const g = this.at(this.keeper[t]);
      if (g) this.put(g, -k * (LONG - 0.9), 0, k);
    }
    this.kicks = team;
    const first = this.field(team)[0] || this.side(team)[0];
    if (first) this.give(first, at);
  }
  put(p, x, z, k) {
    Object.assign(p, {
      x,
      y: this.floor,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: (k * Math.PI) / 2,
      ground: 1,
      air: 0,
      jumped: 0,
      jumpBuf: 0,
      stun: 0,
      dive: 0,
      diveCd: 0,
      safe: 0.5,
      ball: 0,
      charge: 0,
      shot: 0,
      wind: 1,
      tired: 0,
      pace: 1,
    });
  }
  say(hit, t) {
    this.hit = hit;
    this.hitAt = t;
  }
  // Nobody moves before the whistle.
  still() {
    return this.phase === PHASE.KICKOFF;
  }
  give(p, t, hands = false) {
    const old = this.at(this.owner);
    if (old) old.ball = 0;
    this.owner = p.slot;
    this.hands = hands;
    this.meant = -1;
    this.gotAt = t;
    this.duel.clear();
    p.ball = 1;
    this.touched(p.slot);
  }
  touched(slot) {
    if (this.touch[0] !== slot) this.touch = [slot, this.touch[0]];
  }
  // Lets go of the ball with a velocity of its own.
  loose(v, t, bar = 0.3) {
    const p = this.at(this.owner);
    if (p) {
      p.ball = 0;
      this.barred.set(p.slot, t + bar * TICK);
    }
    Object.assign(this.ball, v);
    this.owner = -1;
    this.hands = false;
  }
  shoot(p, i, power, t, to = null) {
    const v = shotOf(p, i, power, to);
    this.loose(v, t);
    this.kickedAt = t;
    this.shooter = p.slot;
    this.meant = -1;
    this.say(HIT.SHOT, t);
  }
  pass(p, i, t, lob = false, q = null) {
    const all = this.players.filter((x) => this.on(x));
    q ??= receiver(p, i, all, lob);
    if (this.hands) this.ball.y = 0.6;
    this.loose(passOf(p, i, q, lob), t);
    this.kickedAt = t;
    this.shooter = -1;
    this.meant = q ? q.slot : -1;
    this.say(HIT.PASS, t);
  }
  // Someone without the ball wants it. True when a team mate has it.
  call(p, t) {
    if (this.owner < 0 || this.owner === p.slot) return false;
    if (teamOf(this.owner) !== teamOf(p.slot)) return false;
    this.calls.set(p.slot, t);
    return true;
  }
  inBox(p, team) {
    return p.x * -toward(team) > LONG - BOX.deep && abs(p.z) < BOX.half;
  }
  // After everybody has moved. `asked` holds what each slot pressed.
  step(t, asked = new Map()) {
    this.tick = t;
    if (this.phase === PHASE.KICKOFF) {
      const p = this.at(this.owner);
      if (p) carried(p, false, this.ball);
      if (t >= this.until) {
        this.phase = PHASE.PLAY;
        this.gotAt = t;
      }
      return;
    }
    if (this.phase !== PHASE.PLAY) {
      if (this.owner < 0) this.note(fly(this.ball), t);
      else {
        const p = this.at(this.owner);
        if (p) carried(p, this.hands, this.ball);
      }
      if (this.phase === PHASE.GOAL && t >= this.until) {
        if (this.golden) this.finish(t, 0);
        else this.kickoff(1 - this.lastGoal, t + READY);
      }
      return;
    }
    const p = this.at(this.owner);
    if (p) this.carry(p, asked.get(p.slot), t);
    else this.owner = -1;
    if (this.owner < 0) this.free(t);
    const team = isGoal(this.ball);
    if (team >= 0) this.goal(team, t);
  }
  note(hit, t) {
    if (hit) this.say(hit, t);
  }
  carry(p, i, t) {
    const b = this.ball;
    if (!this.on(p) || p.stun > 0 || (p.dive > 0 && !this.hands)) {
      this.say(HIT.TACKLE, t);
      const v = { vx: p.vx * 0.7, vy: 2, vz: p.vz * 0.7 };
      this.loose(v, t, 0.5);
      return;
    }
    if (this.hands) p.safe = max(p.safe, 0.3);
    carried(p, this.hands, b);
    b.vx = p.vx;
    b.vz = p.vz;
    b.vy = 0;
    if (i?.shoot) return this.shoot(p, i, i.shoot.power, t, i.shoot.to);
    if (i?.give) return this.pass(p, i, t, i.give.lob, i.give.to);
    if (p.shot) return this.shoot(p, i, p.shot / FULL, t);
    if (i?.pass) return this.pass(p, i, t);
    if (i?.lob) return this.pass(p, i, t, true);
    if (this.hands || t < this.gotAt + 36) return;
    // A rival who stays on the ball for a moment has it.
    for (const q of this.players) {
      if (teamOf(q.slot) === teamOf(p.slot) || !this.on(q)) continue;
      const d = hypot(q.x - b.x, q.z - b.z);
      if (q.stun > 0 || q.y > this.floor + 0.6) continue;
      if (q.dive > 0 && d < 1.05) {
        // Head first through the ball.
        const v = hypot(q.vx, q.vz) || 1;
        this.say(HIT.TACKLE, t);
        this.loose(
          { vx: (q.vx / v) * 6.5, vy: 2, vz: (q.vz / v) * 6.5 },
          t,
          0.55,
        );
        this.touched(q.slot);
        return;
      }
      const n =
        d < HOLD ? (this.duel.get(q.slot) || 0) + (p.pace > JOG ? 1.5 : 1) : 0;
      this.duel.set(q.slot, n);
      if (n > 32) {
        this.say(HIT.TACKLE, t);
        this.barred.set(p.slot, t + 0.6 * TICK);
        this.give(q, t);
        return;
      }
    }
  }
  free(t) {
    const b = this.ball;
    this.note(fly(b), t);
    let best = null,
      near = Infinity,
      how = 0;
    for (const p of this.players) {
      if (!this.on(p) || p.stun > 0 || (this.barred.get(p.slot) || 0) > t)
        continue;
      const team = teamOf(p.slot),
        d = hypot(p.x - b.x, p.z - b.z),
        up = b.y - (p.y - this.floor),
        keeps = p.slot === this.keeper[team] && this.inBox(p, team);
      let k = 0;
      if (keeps && d < (p.dive > 0 ? 1.12 : 0.88) && up < 2.3 && up > -0.3)
        k = 4;
      else if (p.dive > 0 && d < 0.95 && up < 1.6 && up > -0.5) k = 3;
      else if (d < REACH && up < 1.05 && up > -0.4) k = 1;
      else if (d < 0.6 && up >= 1.05 && up < 2.15)
        // On the ground it is taken on the chest, in the air or in front of
        // goal it is headed.
        k =
          up < 1.75 &&
          p.ground &&
          hypot(toward(team) * LONG - p.x, p.z) > 9 &&
          hypot(b.vx - p.vx, b.vz - p.vz) < 12.5
            ? 1
            : 2;
      if (k && d < near) ((near = d), (best = p), (how = k));
    }
    if (!best) return;
    const p = best,
      team = teamOf(p.slot),
      pace = hypot(b.vx - p.vx, b.vz - p.vz),
      own = this.touch[0] >= 0 && teamOf(this.touch[0]) === team,
      // On its way into the goal this player defends?
      saves =
        this.shooter >= 0 &&
        teamOf(this.shooter) !== team &&
        b.vx * -toward(team) > 5;
    if (how === 4) {
      if (saves) this.tally.get(p.slot).saves++;
      this.shooter = -1;
      this.say(HIT.SAVE, t);
      // Too hot to hold: off to the side it goes.
      if (pace > 16 && (p.dive > 0 || this.random() < 0.35)) {
        this.touched(p.slot);
        const s = sign(b.z - p.z) || 1;
        b.vx = toward(team) * (3 + this.random() * 3);
        b.vz = s * (5 + this.random() * 3);
        b.vy = 3;
        this.barred.set(p.slot, t + 0.35 * TICK);
        return;
      }
      p.dive = min(p.dive, 0.25);
      return this.give(p, t, true);
    }
    if (how === 3) {
      // A diving header, or a last-ditch clearance.
      const v = hypot(p.vx, p.vz) || 1,
        k = toward(team),
        gx = k * LONG - p.x,
        gz = -p.z,
        far = hypot(gx, gz) || 1,
        on = (p.vx * gx + p.vz * gz) / (v * far) > 0.75 && far < 12;
      this.touched(p.slot);
      if (saves) this.tally.get(p.slot).saves++;
      const dx = on ? gx / far : p.vx / v,
        dz = on ? clamp(gz + p.vz * 0.3, -9, 9) / far : p.vz / v;
      Object.assign(b, { vx: dx * 12.5, vz: dz * 12.5, vy: 1.8 });
      this.shooter = on ? p.slot : -1;
      this.kickedAt = t;
      this.barred.set(p.slot, t + 0.5 * TICK);
      return this.say(on ? HIT.HEAD : HIT.TACKLE, t);
    }
    if (how === 2) {
      // On the head: at goal when it is near, up the pitch when it is not.
      const k = toward(team),
        gx = k * LONG - p.x,
        near = hypot(gx, p.z) < 11,
        z = near
          ? clamp(p.vz * 0.5, -1, 1) * 1.8 - p.z
          : p.vz * 1.5 - p.z * 0.2,
        d = hypot(gx, z) || 1,
        v = near ? 11.5 : 8;
      this.touched(p.slot);
      Object.assign(b, {
        vx: (gx / d) * v,
        vz: (z / d) * v,
        vy: near ? -0.5 : 3.5,
      });
      this.shooter = near ? p.slot : -1;
      this.kickedAt = t;
      this.barred.set(p.slot, t + 0.4 * TICK);
      return this.say(HIT.HEAD, t);
    }
    // A hard ball only bounces off someone it was not meant for.
    if (pace > (own ? 18.5 : 12.5)) {
      this.touched(p.slot);
      if (saves) this.tally.get(p.slot).saves++;
      this.shooter = -1;
      b.vx *= -0.22;
      b.vz = b.vz * 0.35 + (b.z - p.z) * 4;
      b.vy = 2.5;
      this.barred.set(p.slot, t + 0.12 * TICK);
      return this.say(HIT.TACKLE, t);
    }
    this.shooter = -1;
    this.give(p, t);
  }
  goal(team, t) {
    // Walked in with it.
    const p = this.at(this.owner);
    if (p) this.loose({ vx: p.vx, vy: 0, vz: p.vz }, t);
    this.score[team]++;
    this.lastGoal = team;
    const [last, before] = this.touch,
      mine = [last, before].filter((s) => s >= 0 && teamOf(s) === team);
    // The last touch of the scoring side counts, also when it was deflected in.
    this.scorer = mine.length ? mine[0] : -1;
    this.helper = mine.length > 1 && last === mine[0] ? mine[1] : -1;
    if (this.scorer >= 0) this.tally.get(this.scorer).goals++;
    this.phase = PHASE.GOAL;
    this.until = t + PAUSE;
    this.say(HIT.NET, t);
  }
  // The clock has run out. Level: one more goal decides. False while a shot is
  // still on its way.
  timeUp(t) {
    if (this.phase !== PHASE.PLAY) return 0;
    if (this.shooter >= 0 && t < this.kickedAt + 1.2 * TICK) return 0;
    const [a, b] = this.score;
    if (a === b && !this.golden) {
      this.golden = true;
      return GOLDEN;
    }
    this.finish(t, 2.6 * TICK);
    return 0;
  }
  finish(t, wait) {
    const [a, b] = this.score;
    this.winner = a === b ? -1 : +(b > a);
    this.phase = PHASE.OVER;
    this.until = t + wait;
  }
  get over() {
    return this.phase === PHASE.OVER && this.tick >= this.until;
  }
  state() {
    const { ball: b } = this,
      r = (v) => Math.round(v * 1e3) / 1e3;
    return [
      this.phase,
      this.until,
      this.owner,
      this.hands ? 1 : 0,
      ...[b.x, b.y, b.z, b.vx, b.vy, b.vz].map(r),
      ...this.score,
      this.golden ? 1 : 0,
      this.hit,
      this.hitAt,
      this.scorer,
      this.helper,
      this.winner ?? -2,
      ...this.keeper,
    ];
  }
}
export const readMatch = (g) =>
  g && {
    phase: g[0],
    until: g[1],
    owner: g[2],
    hands: !!g[3],
    ball: { x: g[4], y: g[5], z: g[6], vx: g[7], vy: g[8], vz: g[9] },
    score: [g[10], g[11]],
    golden: !!g[12],
    hit: g[13],
    hitAt: g[14],
    scorer: g[15],
    helper: g[16],
    winner: g[17] === -2 ? null : g[17],
    keeper: [g[18], g[19]],
  };
