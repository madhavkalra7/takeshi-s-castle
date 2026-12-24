// How bots play football: a keeper, one or two on the ball, the rest in shape.
import { RUN, TICK } from "../shared/sim.js";
import {
  BOX,
  GOAL,
  JOG,
  LONG,
  PHASE,
  WIDE,
  clearance,
  fly,
  shape,
  teamOf,
  toward,
} from "../shared/football.js";

// How fast somebody gets to a ball, sprinting part of the way.
const STRIDE = RUN * JOG * 1.05;
const { abs, sign, min, max, hypot, floor } = Math,
  clamp = (v, a, b) => max(a, min(b, v));
// pace: share of full speed; think: seconds between ideas; react: seconds a
// keeper needs; miss: how far shots stray (1 is half the goal); bold: how
// often they go to ground; eye: how open a pass has to be.
const LEVEL = {
  easy: {
    pace: 0.8,
    think: 0.55,
    react: 0.42,
    miss: 0.75,
    bold: 0.05,
    range: 9,
  },
  normal: {
    pace: 0.9,
    think: 0.36,
    react: 0.26,
    miss: 0.55,
    bold: 0.12,
    range: 12,
  },
  hard: { pace: 1, think: 0.22, react: 0.2, miss: 0.22, bold: 0.22, range: 14 },
};

// Where a loose ball will be, every tenth of a second. Worked out once for all.
function forecast(game, t) {
  if (game.path?.when === t) return game.path;
  const list = [],
    b = { ...game.ball },
    held = game.at(game.owner);
  for (let i = 0; i <= 20; i++) {
    list.push([b.x, b.y, b.z]);
    if (held) {
      b.x = clamp(b.x + held.vx * 0.1, -LONG, LONG);
      b.z = clamp(b.z + held.vz * 0.1, -WIDE, WIDE);
    } else for (let k = 0; k < 6; k++) fly(b);
  }
  list.when = t;
  return (game.path = list);
}
// The first moment someone can be where the ball is: [seconds, x, z].
function meet(p, path, speed) {
  for (let i = 0; i < path.length; i++) {
    const [x, y, z] = path[i];
    if (y < 1.4 && hypot(x - p.x, z - p.z) < speed * i * 0.1 + 0.55)
      return [i * 0.1, x, z];
  }
  const [x, , z] = path.at(-1);
  return [2 + hypot(x - p.x, z - p.z) / speed, x, z];
}
// Who goes for the ball on each side, nearest first; once per tick.
function hunt(game, t) {
  if (game.hunt?.when === t) return game.hunt;
  const path = forecast(game, t),
    out = [0, 1].map((team) =>
      game
        .field(team)
        .filter((p) => !(p.stun > 0))
        .map((p) => ({
          p,
          bot: game.bots.has(p.slot),
          to: meet(p, path, STRIDE),
        }))
        .sort((a, b) => a.to[0] - b.to[0]),
    );
  out.when = t;
  return (game.hunt = out);
}
function go(p, x, z, pace, near = 0.25) {
  const dx = x - p.x,
    dz = z - p.z,
    d = hypot(dx, dz);
  if (d < near) return { x: 0, z: 0 };
  const k = (min(1, d / 0.9) * pace) / d;
  return { x: dx * k, z: dz * k };
}

export function footInput(game, p, brain, t, level = "normal") {
  const L = LEVEL[level] || LEVEL.normal,
    f = (brain.foot ||= { next: 0 }),
    team = teamOf(p.slot);
  if (game.phase !== PHASE.PLAY) {
    f.next = t + 20 + floor(game.random() * 30);
    f.act = null;
    // The scorer turns away to celebrate, the others follow.
    const s = game.at(game.scorer);
    if (
      game.phase === PHASE.GOAL &&
      s &&
      teamOf(s.slot) === team &&
      p.slot !== game.keeper[team] &&
      t < game.until - 4 * TICK
    )
      return s === p
        ? go(p, p.x * 0.8, sign(p.z || 1) * (WIDE - 2), 0.9)
        : go(p, s.x, s.z, 0.9, 1.6);
    return { x: 0, z: 0 };
  }
  const think = t >= f.next;
  if (think) f.next = t + floor(L.think * (0.7 + game.random() * 0.6) * TICK);
  if (p.slot === game.keeper[team]) return keep(game, p, f, t, L, think);
  const mine = game.owner === p.slot;
  if (!mine) f.held = 0;
  // Between ideas a new course every third tick is plenty.
  if (!think && f.way && f.mine === mine && (t + p.slot) % 3) return f.way;
  f.mine = mine;
  const i = (mine ? carry : run)(game, p, f, t, L, think);
  f.way = { x: i.x, z: i.z, burst: i.burst };
  return i;
}

// Goalkeeper ----------------------------------------------------------------------
function keep(game, p, f, t, L, think) {
  const team = teamOf(p.slot),
    k = -toward(team),
    home = k * LONG,
    b = game.ball,
    path = forecast(game, t);
  if (game.owner === p.slot) {
    if (t < game.gotAt + 0.8 * TICK)
      return go(p, home - k * 3.5, p.z * 0.6, 0.6);
    const mate = best(game, p, -0.4),
      far = mate && hypot(mate.p.x - p.x, mate.p.z - p.z) > 11;
    if (!mate && t < game.gotAt + 2 * TICK) return { x: -k * 0.3, z: 0 };
    return {
      x: -k,
      z: 0,
      give: { to: mate?.p, lob: !mate || far || mate.clear < 1.2 },
    };
  }
  // A ball on its way in: where does it cross the line, and when?
  const quick = game.owner < 0 && b.vx * k > 4;
  if (quick) {
    if (f.shot !== game.kickedAt) {
      f.shot = game.kickedAt;
      f.see = t + L.react * TICK * (0.75 + game.random() * 0.5);
    }
    if (t >= f.see) {
      const line = p.x * k + 0.2,
        s = (line - b.x * k) / (b.vx * k),
        z = b.z + b.vz * s;
      if (s > 0 && s < 1.4 && abs(z) < GOAL.half + 0.9) {
        const dz = z - p.z;
        if (abs(dz) > 0.75 && s < 0.5 && p.diveCd <= 0)
          return { x: 0, z: sign(dz), dive: true };
        return go(p, p.x, z, 1, 0.08);
      }
    }
  }
  // A loose ball in the box is theirs when they get there first.
  const [when, x, z] = meet(p, path, STRIDE);
  if (
    game.owner < 0 &&
    x * k > LONG - BOX.deep + 0.6 &&
    abs(z) < BOX.half - 0.4 &&
    abs(b.vx) < 10
  ) {
    const rival = hunt(game, t)[1 - team][0];
    if (!rival || when < rival.to[0] + 0.1) return go(p, x, z, 1, 0.05);
  }
  // One against one: come out and make the goal small.
  const dist = hypot(b.x - home, b.z),
    out = clamp(4.6 - dist * 0.2, 0.7, 3),
    rush = dist < 7 && game.owner >= 0 ? 1.1 : 0,
    a = Math.atan2(b.z, (home - b.x) * k || 0.01);
  if (think) f.sway = (game.random() - 0.5) * 0.5;
  const tx = home - k * (out + rush) * Math.cos(a),
    tz = clamp(
      (out + rush) * Math.sin(a) * 1.25 + (f.sway || 0),
      -GOAL.half,
      GOAL.half,
    ),
    move = go(p, tx, tz, 0.85, 0.15);
  // Stands facing the ball.
  if (!move.x && !move.z) {
    const d = hypot(b.x - p.x, b.z - p.z) || 1;
    return { x: ((b.x - p.x) / d) * 0.12, z: ((b.z - p.z) / d) * 0.12 };
  }
  return move;
}

// The best team mate to pass to.
function best(game, p, least = 0.1) {
  const team = teamOf(p.slot),
    k = toward(team),
    rivals = game.side(1 - team);
  let top = least,
    out = null;
  for (const q of game.field(team)) {
    if (q === p || q.stun > 0) continue;
    const x = q.x + q.vx * 0.4,
      z = q.z + q.vz * 0.4,
      d = hypot(x - p.x, z - p.z);
    if (d < 3 || d > 24) continue;
    const clear = clearance(p.x, p.z, x, z, rivals),
      room = min(...rivals.map((r) => hypot(r.x - x, r.z - z)), 6),
      asked = game.calls.get(q.slot) > game.tick - 1.5 * TICK,
      s =
        min(clear, 2) * 0.45 +
        room * 0.1 +
        (x - p.x) * k * 0.045 -
        abs(d - 8) * 0.03 -
        0.75 +
        (asked ? 0.8 : 0) +
        (game.bots.has(q.slot) ? 0 : 0.18);
    if (s > top) ((top = s), (out = { p: q, clear, asked, s }));
  }
  return out;
}

// With the ball ---------------------------------------------------------------------
function carry(game, p, f, t, L, think) {
  const team = teamOf(p.slot),
    k = toward(team),
    rivals = game.side(1 - team),
    guard = game.keeper[1 - team],
    field = rivals.filter((q) => q.slot !== guard),
    gx = k * LONG,
    dist = hypot(gx - p.x, p.z),
    close = min(...field.map((q) => hypot(q.x - p.x, q.z - p.z)), 20);
  f.held = f.held || t;
  if (think && t > f.held + 0.45 * TICK) {
    // A narrow angle is no chance at all.
    const open = abs(gx - p.x) > 1.6 || abs(p.z) < GOAL.half,
      keeper = game.at(guard),
      want = -(sign((keeper?.z ?? 0) + (game.random() - 0.5) * 0.8) || 1),
      lane = clearance(p.x, p.z, gx, want * 1.8, field);
    if (
      open &&
      dist < L.range &&
      (dist < 5.5 || (lane > 0.75 && game.random() < 0.75))
    ) {
      const off = (game.random() + game.random() - 1) * L.miss * 1.6;
      return {
        x: 0,
        z: 0,
        shoot: {
          to: clamp(want * 0.85 + off, -1.7, 1.7),
          power: clamp(
            0.35 + dist * 0.032 + (game.random() - 0.4) * L.miss * 0.45,
            0.2,
            1,
          ),
        },
      };
    }
    const mate = best(game, p, close < 2.4 ? 0.15 : 0.62);
    if (mate && (mate.asked || close < 2.6 || game.random() < 0.45))
      return {
        x: 0,
        z: 0,
        give: { to: mate.p, lob: mate.clear < 0.8 },
      };
  }
  // Toward the goal, round whoever is in the way, off the boards.
  let x = gx - k * 3 - p.x,
    z = -p.z * (dist < 14 ? 0.8 : 0.25);
  const l = hypot(x, z) || 1;
  x /= l;
  z /= l;
  for (const q of field) {
    const dx = p.x - q.x,
      dz = p.z - q.z,
      d = hypot(dx, dz) || 0.1;
    if (d > 4 || dx * k > 1) continue;
    const s = ((4 - d) / 4) * 1.5;
    // Sidestep rather than back off.
    z += (sign(dz) || (p.slot % 2 ? 1 : -1)) * s;
    x += (dx / d) * s * 0.35;
  }
  if (abs(p.z) > WIDE - 1.8) z -= sign(p.z) * 0.9;
  const m = hypot(x, z) || 1;
  return {
    x: (x / m) * L.pace,
    z: (z / m) * L.pace,
    burst: close > 1.5 && close < 5 && p.wind > 0.4 && dist > 8,
  };
}

// Without the ball ---------------------------------------------------------------------
function run(game, p, f, t, L, think) {
  const team = teamOf(p.slot),
    k = toward(team),
    b = game.ball,
    ours = game.owner >= 0 ? teamOf(game.owner) === team : null,
    order = hunt(game, t)[team],
    mine = order.findIndex((q) => q.p === p),
    bots = order.filter((q) => q.bot),
    rank = bots.findIndex((q) => q.p === p),
    me = order[mine];
  if (game.meant === p.slot && game.owner < 0 && me)
    return { ...go(p, me.to[1], me.to[2], 1, 0.05) };
  if (!ours && me && rank >= 0) {
    // One bot goes, unless a person of their own side is clearly nearer; a
    // second one helps when the ball is near their goal.
    const person = order.find((q) => !q.bot),
      left = person && person.to[0] < me.to[0] - 0.35,
      danger = (b.x * -k - 2) / LONG > 0.35;
    if ((rank === 0 && !left) || (rank === 1 && danger && ours === false)) {
      let [, x, z] = me.to;
      const holder = game.at(game.owner);
      if (holder) {
        // Get between the ball and the goal, then in.
        const d = hypot(b.x - p.x, b.z - p.z),
          behind = (p.x - b.x) * k > 0.3 ? 1.1 : 0;
        x = b.x + holder.vx * min(0.3, d * 0.07) - k * behind;
        z = b.z + holder.vz * min(0.3, d * 0.07);
        const ahead =
          d < 2.3 &&
          d > 0.9 &&
          ((b.x - p.x) * p.vx + (b.z - p.z) * p.vz) / (d * 5) > 0.75;
        if (
          think &&
          ahead &&
          !game.hands &&
          p.diveCd <= 0 &&
          game.random() < L.bold * 2
        )
          return { x: (b.x - p.x) / d, z: (b.z - p.z) / d, dive: true };
      }
      return {
        ...go(p, x, z, L.pace, 0.05),
        burst: p.wind > 0.5 && hypot(x - p.x, z - p.z) > 4,
      };
    }
  }
  // Everybody else keeps the shape, which moves with the ball.
  const list = game.field(team),
    [sx, sz] = shape(list.length, max(0, list.indexOf(p)));
  if (think) {
    f.dx = (game.random() - 0.5) * 3;
    f.dz = (game.random() - 0.5) * 3;
  }
  let x =
      k * (sx * LONG * 0.62) +
      b.x * 0.5 +
      k * (ours ? 3.2 : -2.4) +
      (f.dx || 0),
    z = sz * WIDE * 1.15 + b.z * 0.28 + (f.dz || 0);
  if (ours === false) {
    // Pick up the nearest rival, on the side of the goal.
    let near = null,
      d = 6;
    for (const q of game.field(1 - team)) {
      const e = hypot(q.x - x, q.z - z);
      if (q.slot !== game.owner && e < d) ((d = e), (near = q));
    }
    if (near) {
      x = x * 0.35 + (near.x - k * 1.5) * 0.65;
      z = z * 0.35 + near.z * 0.9 * 0.65;
    }
  } else if (ours)
    // Room for the one with the ball, and a way to be found.
    for (const q of game.side(1 - team)) {
      const dx = x - q.x,
        dz = z - q.z,
        d = hypot(dx, dz) || 0.1;
      if (d < 3) ((x += (dx / d) * (3 - d)), (z += (dz / d) * (3 - d)));
    }
  for (const q of list)
    if (q !== p) {
      const d = hypot(p.x - q.x, p.z - q.z) || 0.1;
      if (d < 2.4)
        ((x += ((p.x - q.x) / d) * 1.5), (z += ((p.z - q.z) / d) * 1.5));
    }
  x = clamp(x, -LONG + 1.4, LONG - 1.4);
  z = clamp(z, -WIDE + 1.1, WIDE - 1.1);
  return go(p, x, z, L.pace * 0.95, 0.7);
}
