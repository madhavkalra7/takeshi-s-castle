// Deterministic obstacle-course simulation shared by the server, the bots and
// the client's prediction. Every hazard is a pure function of the round tick,
// so only players (and the few touch-activated tiles) travel over the network.
import { drive } from "./drive.js";
export const TICK = 60,
  DT = 1 / TICK;
export const RADIUS = 0.36,
  HEIGHT = 1.78;
export const RUN = 6.3,
  JUMP = 7.4,
  GRAVITY = 20,
  // Grip on rain-wet boards (46 when dry, 11 on grease).
  WET = 20,
  // Footballers weigh something: they need a stride or two to get going, to
  // stop and to turn. A dive after the ball is shorter than one on a course.
  TURF = 22,
  LUNGE = 7,
  // Landing faster than this breaks an egg: about a metre's drop from a jump.
  EGG_DROP = -9.8;
// Power-ups, by the number a contestant carries: faster legs, a higher jump, and
// a shield that takes one hit. Seconds they last, and until the next one appears.
export const BOONS = [null, "rush", "spring", "shield"],
  BOON_TIME = [0, 4, 7, 14],
  BOON_BACK = 3;
const RUSH = 1,
  SPRING = 2,
  SHIELD = 3;
const SPHERES = [RADIUS, 0.9, HEIGHT - RADIUS];
const mod = (a, b) => ((a % b) + b) % b;

export function euler(x, y, z) {
  const a = Math.cos(x),
    b = Math.sin(x),
    c = Math.cos(y),
    d = Math.sin(y),
    e = Math.cos(z),
    f = Math.sin(z);
  return [
    c * e + d * f * b,
    d * e * b - c * f,
    a * d,
    a * f,
    a * e,
    -b,
    c * f * b - d * e,
    d * f + c * e * b,
    a * c,
  ];
}
function mul(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      o[r * 3 + c] =
        a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6];
  return o;
}
const rotX = (a) => euler(a, 0, 0),
  rotY = (a) => euler(0, a, 0),
  rotZ = (a) => euler(0, 0, a);

export function spinAngle(m, t) {
  if (!m.acc) return m.ph + m.w * t;
  const k = Math.max(0, t),
    ramp = Math.min(k, m.until || 60);
  return (
    m.ph +
    m.w * t +
    Math.sign(m.w) * (0.5 * m.acc * ramp * ramp + m.acc * ramp * (k - ramp))
  );
}

// Pose of a part at time t (seconds since GO). `touched` is the tick a tile was
// first stepped on, or undefined.
export function pose(part, t, touched) {
  const m = part.motion,
    p = part.p;
  const o = { x: p[0], y: p[1], z: p[2], m: part.m, on: true };
  if (!m) return o;
  switch (m.k) {
    case "spin": {
      const a = spinAngle(m, t),
        c = Math.cos(a),
        s = Math.sin(a),
        dx = p[0] - m.c[0],
        dz = p[2] - m.c[1];
      o.x = m.c[0] + dx * c + dz * s;
      o.z = m.c[1] - dx * s + dz * c;
      o.m = mul(rotY(a), part.m);
      break;
    }
    case "slide": {
      const s = Math.sin((t / m.per + m.ph) * Math.PI * 2);
      o.x += m.a[0] * s;
      o.y += m.a[1] * s;
      o.z += m.a[2] * s;
      break;
    }
    case "pend": {
      const a = m.amp * Math.sin((t / m.per + m.ph) * Math.PI * 2);
      o.x = p[0] + m.len * Math.sin(a);
      o.y = p[1] - m.len * Math.cos(a);
      o.m = mul(rotZ(a), part.m);
      break;
    }
    case "log":
      o.m = mul(part.m, rotY(m.w * t));
      if (m.bob) o.y += Math.sin(t * 1.7 + m.ph) * m.bob;
      break;
    case "path": {
      let s = mod(t + m.ph, m.per) * m.v,
        i = 0;
      const total = s;
      while (i < m.seg.length && s > m.seg[i]) s -= m.seg[i++];
      if (i >= m.seg.length) {
        o.on = false;
        i = m.seg.length - 1;
        s = m.seg[i];
      }
      const a = m.pts[i],
        b = m.pts[i + 1],
        k = s / m.seg[i];
      o.x = a[0] + (b[0] - a[0]) * k;
      o.y = a[1] + (b[1] - a[1]) * k;
      o.z = a[2] + (b[2] - a[2]) * k;
      o.m = mul(rotX(total / m.r), part.m);
      break;
    }
    case "orbit": {
      // Round a level axle along X, always the right way up.
      const a = spinAngle(m, t);
      o.y = p[1] + m.r * Math.sin(a);
      o.z = p[2] + m.r * Math.cos(a);
      break;
    }
    case "float": {
      // Rests on its stand until the tide lifts it, up to its stop.
      const lift = Math.min(m.stop, tideAt(m.tide, t) + m.trim) - p[1];
      if (lift > 0) o.y += lift + Math.sin(t * 1.5 + m.ph) * m.bob;
      break;
    }
    case "shot": {
      const k = mod(t + m.ph, m.per);
      // Only shots fired after the start count, so none appear in mid-air.
      o.on = k < m.life && t - k > -0.5;
      o.x += m.v[0] * k;
      o.y += m.v[1] * k - 4.9 * k * k * (m.g ?? 1);
      o.z += m.v[2] * k;
      break;
    }
    case "ram": {
      // Rest, twitch as a warning, punch out, hold, then draw back slowly.
      const k = mod(t / m.per + m.ph, 1) * m.per;
      let e = 0;
      if (k < 0.45) e = 0.05 * Math.sin(k * 42);
      else if (k < 0.6) e = (k - 0.45) / 0.15;
      else if (k < 0.95) e = 1;
      else if (k < 1.95) e = 1 - (k - 0.95);
      o.x += m.a[0] * e;
      o.z += m.a[2] * e;
      break;
    }
    // Moved by a pressure plate: a gate drops away while somebody stands on it, a
    // bridge comes up. Both stay for `hold` seconds after the last step.
    case "gate":
    case "rise": {
      const k = touched === undefined ? 99 : t - touched / TICK,
        active = k >= 0 && k < m.hold;
      if (active !== (m.k === "rise")) {
        o.y -= m.drop;
        o.on = false;
      }
      break;
    }
    // Memory Floor: gone from the first to the second time of each pair.
    case "quiz": {
      const gap = m.off.find((g) => t >= g[0] && t < g[1]);
      if (gap) {
        const k = t - gap[0],
          up = Math.max(0, 1 - (gap[1] - t) / 0.7);
        o.y -= Math.min(5, k * k * 9) * (1 - up * up);
        o.on = k < 0.12;
      }
      break;
    }
    case "tile": {
      if (m.bob) o.y += Math.sin(t * 1.4 + m.ph) * m.bob;
      if (m.at !== undefined && t > m.at) {
        const k = t - m.at;
        o.y -= k * k * 6;
        o.on = k < 0.25;
      } else if (touched !== undefined) {
        const k = t - touched / TICK - m.delay;
        if (k > 0 && (!m.back || k < m.back)) {
          // Sinks away, then floats back up shortly before it is solid again.
          const up = m.back ? Math.max(0, 1 - (m.back - k) / 0.6) : 0;
          o.y -= Math.min(m.back ? 3 : 30, k * k * 8) * (1 - up * up);
          o.on = k < 0.12;
        }
      }
      break;
    }
  }
  return o;
}

// Height of rising water, t seconds after GO: a pause, then ever faster.
export function tideAt(m, t) {
  const k = Math.max(0, t - m.wait);
  return Math.min(m.top, m.v * k + 0.5 * m.acc * k * k);
}
// The clear walls of the tank. The only way out is over the far one.
function contain(p, { x, z0, z1 }) {
  if (p.z < z1) return;
  if (Math.abs(p.x) > x - RADIUS) {
    p.x = Math.sign(p.x) * (x - RADIUS);
    p.vx = 0;
  }
  if (p.z > z0 - RADIUS) {
    p.z = z0 - RADIUS;
    p.vz = 0;
  }
}
// Nobody gets over these walls. In Kabaddi nobody leaves their own half either,
// but for the raider.
function confine(p, course) {
  const [long, wide] = course.court,
    x = long - 0.4,
    z = wide - 0.4;
  let lo = -x,
    hi = x;
  if (course.type === "kabaddi" && p.team !== undefined && !p.raid)
    p.team ? (lo = 0.45) : (hi = -0.45);
  if (p.x < lo || p.x > hi) {
    p.x = Math.max(lo, Math.min(hi, p.x));
    p.vx = 0;
  }
  if (Math.abs(p.z) > z) {
    p.z = Math.sign(p.z) * z;
    p.vz = 0;
  }
}
export function boundRadius(part) {
  return part.shape === "box"
    ? Math.hypot(...part.s)
    : part.shape === "cyl"
      ? Math.hypot(part.r, part.h / 2)
      : part.r;
}

// The box around a part that stays where it is (tiles only bob and logs only
// turn), grown by the size of a body. Nobody outside it can touch the part.
function fence(part) {
  const { motion, m, p } = part;
  if (
    motion &&
    !(
      motion.k === "tile" ||
      motion.k === "quiz" ||
      (motion.k === "log" && part.shape === "cyl")
    )
  )
    return null;
  const s =
      part.shape === "box"
        ? part.s
        : part.shape === "cyl"
          ? [part.r, part.h / 2, part.r]
          : null,
    grow = RADIUS + 1e-6,
    half = (r) =>
      (s
        ? Math.abs(m[r]) * s[0] +
          Math.abs(m[r + 1]) * s[1] +
          Math.abs(m[r + 2]) * s[2]
        : part.r) + grow,
    x = half(0),
    y = half(3),
    z = half(6);
  return {
    x0: p[0] - x,
    x1: p[0] + x,
    z0: p[2] - z,
    z1: p[2] + z,
    // Measured at the feet: the lowest and highest ball of a body.
    y0: motion ? -Infinity : p[1] - y - SPHERES[2],
    y1: motion ? Infinity : p[1] + y - SPHERES[0],
  };
}

const CELL = 5,
  GRID = 3,
  NONE = [];
export class World {
  constructor(course) {
    this.course = course;
    this.touched = new Map();
    this.cache = new Map();
    this.cells = new Map();
    this.grid = new Map();
    this.colliders = course.parts.filter((p) => !p.deco);
    this.gifts = course.gifts || NONE;
    // Door posts, wall by wall, for `usher`.
    this.walls = new Map();
    for (const p of this.colliders)
      if (p.jamb) {
        if (!this.walls.has(p.p[2])) this.walls.set(p.p[2], []);
        this.walls.get(p.p[2]).push(p);
      }
    for (const part of this.colliders) {
      part.br = boundRadius(part);
      const [x, y, z] = part.p;
      let lo = z,
        hi = z,
        left = x,
        right = x,
        low = y,
        high = y;
      if (part.motion?.k === "tile" || part.motion?.k === "quiz") {
        // Tiles only bob and sink; they stop being solid after a short drop.
        const bob = part.motion.bob || 0;
        low -= bob + 0.6;
        high += bob;
      } else if (part.motion?.hold) low -= part.motion.drop;
      else if (part.motion?.k === "float")
        // The tide may take a minute or more to reach it.
        high = Math.max(y, part.motion.stop) + part.motion.bob;
      else if (part.motion)
        for (let t = 0; t < 40; t += 0.1) {
          const o = pose(part, t);
          if (!o.on) continue;
          lo = Math.min(lo, o.z);
          hi = Math.max(hi, o.z);
          left = Math.min(left, o.x);
          right = Math.max(right, o.x);
          low = Math.min(low, o.y);
          high = Math.max(high, o.y);
        }
      const room = part.br + (part.motion ? 2.5 : 1.5);
      part.fence = fence(part);
      part.low = low - room - 0.9;
      part.high = high + room;
      const f = part.fence,
        spare = 0.5,
        x0 = f ? f.x0 - spare : left - room,
        x1 = f ? f.x1 + spare : right + room,
        z0 = f ? f.z0 - spare : lo - room,
        z1 = f ? f.z1 + spare : hi + room;
      for (let i = Math.floor(x0 / GRID); i <= Math.floor(x1 / GRID); i++)
        for (let j = Math.floor(z0 / GRID); j <= Math.floor(z1 / GRID); j++) {
          const key = i * 4096 + j;
          if (!this.grid.has(key)) this.grid.set(key, []);
          this.grid.get(key).push(part);
        }
      for (
        let c = Math.floor((lo - part.br - 1) / CELL);
        c <= Math.floor((hi + part.br + 1) / CELL);
        c++
      ) {
        if (!this.cells.has(c)) this.cells.set(c, []);
        this.cells.get(c).push(part);
      }
    }
  }
  // The surface people splash into. Only High Tide's ever moves.
  water(tick) {
    const { tide } = this.course;
    return tide ? tideAt(tide, tick * DT) : 0;
  }
  near(z) {
    return this.cells.get(Math.floor(z / CELL)) || [];
  }
  // Only what could touch someone at (x, z); keeps big arenas cheap.
  around(x, z) {
    return (
      this.grid.get(Math.floor(x / GRID) * 4096 + Math.floor(z / GRID)) || NONE
    );
  }
  poseAt(part, tick) {
    if (!part.motion) return (part.still ||= pose(part, 0));
    let row = this.cache.get(tick);
    if (!row) this.cache.set(tick, (row = []));
    return (row[part.id] ||= pose(
      part,
      tick * DT,
      this.touchedAt(part.id, tick),
    ));
  }
  touchedAt(id, tick) {
    const t = this.touched.get(id);
    return t !== undefined && t <= tick ? t : undefined;
  }
  touch(part, tick) {
    const old = this.touched.get(part.id);
    if (old !== undefined) {
      const m = part.motion;
      // Whoever stands on a plate keeps it down.
      if (m?.hold) {
        if (tick - old < 12) return false;
      } else if (!m?.back || tick * DT < old * DT + m.delay + m.back)
        return false;
    }
    this.setTouched(part.id, tick);
    return true;
  }
  setTouched(id, tick) {
    this.touched.set(id, tick);
    for (const [k, row] of this.cache) if (k >= tick) row[id] = undefined;
  }
  prune(tick) {
    for (const k of this.cache.keys()) if (k < tick) this.cache.delete(k);
  }
}

export function newPlayer(course, slot, cp = 0) {
  const s = spawnPoint(course, cp, slot);
  return {
    x: s[0],
    y: s[1],
    z: s[2],
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.PI,
    ground: 1,
    air: 0,
    stun: 0,
    safe: 0,
    dive: 0,
    diveCd: 0,
    jumpBuf: 0,
    down: 0,
    cp,
    done: 0,
    out: 0,
    egg: course.egg ? 1 : 0,
    lost: 0,
    rope: 0,
    slot,
    ev: 0,
    // Velocity and grip of the floor underfoot.
    gx: 0,
    gy: 0,
    gz: 0,
    slip: 0,
    jumped: 0,
    boon: 0,
    boonFor: 0,
  };
}
function respawn(course, p) {
  const s = spawnPoint(course, p.cp, p.slot);
  p.x = s[0];
  p.y = s[1];
  p.z = s[2];
  p.vx = p.vy = p.vz = 0;
  p.yaw = Math.PI;
  p.down = p.stun = p.dive = p.jumpBuf = p.lost = 0;
  p.gx = p.gy = p.gz = p.slip = p.air = p.jumped = 0;
  p.safe = 1.5;
  p.ground = 1;
  p.boon = p.boonFor = 0;
  p.egg = course.egg ? 1 : 0;
}
// Egg Run: the egg breaks, and after a moment of regret its carrier starts
// again from the last nest with a new one.
export function crack(p) {
  if (!p.egg || p.done) return;
  p.egg = 0;
  p.lost = 1.5;
  p.ev |= EV.EGG;
}
export function spawnPoint(course, cp, slot) {
  const c = course.checkpoints[cp],
    cols = c.cols || 4;
  if (c.spots) return [...c.spots[slot % c.spots.length]];
  if (c.ring) {
    const a = (slot / 12) * Math.PI * 2;
    return [
      c.p[0] + Math.sin(a) * c.ring,
      c.p[1] + 0.05,
      c.p[2] + Math.cos(a) * c.ring,
    ];
  }
  const w = c.w || 9;
  return [
    c.p[0] + (((slot % cols) + 0.5) / cols - 0.5) * w,
    c.p[1] + 0.05,
    c.p[2] + Math.floor(slot / cols) * 1.5,
  ];
}
export const EV = {
  JUMP: 1,
  HIT: 2,
  SPLASH: 4,
  LAND: 8,
  DIVE: 16,
  CP: 32,
  EGG: 64,
  GIFT: 128,
  SAVED: 256,
};

// Math.hypot is many times slower than this.
const len = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);
const lp = [0, 0, 0],
  cp = [0, 0, 0];
// Closest point on a part to a sphere centre. Returns penetration depth and
// writes the world normal to `n` and world contact to `w`.
const n = [0, 0, 0],
  w = [0, 0, 0];
function contact(part, o, x, y, z) {
  const dx = x - o.x,
    dy = y - o.y,
    dz = z - o.z,
    reach = part.br + RADIUS + 0.05;
  if (dx * dx + dy * dy + dz * dz > reach * reach) return 0;
  if (part.shape === "sphere") {
    const d = len(dx, dy, dz) || 1e-6;
    n[0] = dx / d;
    n[1] = dy / d;
    n[2] = dz / d;
    w[0] = o.x + n[0] * part.r;
    w[1] = o.y + n[1] * part.r;
    w[2] = o.z + n[2] * part.r;
    return part.r + RADIUS - d;
  }
  const m = o.m;
  lp[0] = m[0] * dx + m[3] * dy + m[6] * dz;
  lp[1] = m[1] * dx + m[4] * dy + m[7] * dz;
  lp[2] = m[2] * dx + m[5] * dy + m[8] * dz;
  let nx = 0,
    ny = 0,
    nz = 0,
    d;
  if (part.shape === "box") {
    const s = part.s;
    for (let i = 0; i < 3; i++) cp[i] = Math.max(-s[i], Math.min(s[i], lp[i]));
    nx = lp[0] - cp[0];
    ny = lp[1] - cp[1];
    nz = lp[2] - cp[2];
    d = len(nx, ny, nz);
    if (d > RADIUS) return 0;
    if (d < 1e-6) {
      let best = 0,
        bd = Infinity;
      for (let i = 0; i < 3; i++) {
        const q = s[i] - Math.abs(lp[i]);
        if (q < bd) {
          bd = q;
          best = i;
        }
      }
      const sg = lp[best] < 0 ? -1 : 1;
      nx = best === 0 ? sg : 0;
      ny = best === 1 ? sg : 0;
      nz = best === 2 ? sg : 0;
      d = -bd;
    } else {
      nx /= d;
      ny /= d;
      nz /= d;
    }
  } else {
    const hh = part.h / 2,
      rad = len(lp[0], lp[2]) || 1e-6,
      ux = lp[0] / rad,
      uz = lp[2] / rad;
    const cr = Math.min(rad, part.r),
      cy = Math.max(-hh, Math.min(hh, lp[1]));
    cp[0] = ux * cr;
    cp[1] = cy;
    cp[2] = uz * cr;
    const er = rad - cr,
      ey = lp[1] - cy;
    d = len(er, ey);
    if (d > RADIUS) return 0;
    if (d < 1e-6) {
      if (part.r - rad < hh - Math.abs(lp[1])) {
        nx = ux;
        nz = uz;
        d = rad - part.r;
      } else {
        ny = lp[1] < 0 ? -1 : 1;
        d = Math.abs(lp[1]) - hh;
      }
    } else {
      nx = (ux * er) / d;
      ny = ey / d;
      nz = (uz * er) / d;
    }
  }
  n[0] = m[0] * nx + m[1] * ny + m[2] * nz;
  n[1] = m[3] * nx + m[4] * ny + m[5] * nz;
  n[2] = m[6] * nx + m[7] * ny + m[8] * nz;
  w[0] = o.x + m[0] * cp[0] + m[1] * cp[1] + m[2] * cp[2];
  w[1] = o.y + m[3] * cp[0] + m[4] * cp[1] + m[5] * cp[2];
  w[2] = o.z + m[6] * cp[0] + m[7] * cp[1] + m[8] * cp[2];
  return RADIUS - d;
}
const sv = [0, 0, 0];
function surfaceVelocity(world, part, o, tick) {
  sv[0] = sv[1] = sv[2] = 0;
  if (part.belt) {
    sv[0] = part.belt[0];
    sv[2] = part.belt[1];
    return;
  }
  if (!part.motion) return;
  const q = world.poseAt(part, tick - 1);
  if (!q.on) return;
  const dx = w[0] - o.x,
    dy = w[1] - o.y,
    dz = w[2] - o.z,
    a = o.m,
    b = q.m;
  const lx = a[0] * dx + a[3] * dy + a[6] * dz,
    ly = a[1] * dx + a[4] * dy + a[7] * dz,
    lz = a[2] * dx + a[5] * dy + a[8] * dz;
  sv[0] = (w[0] - q.x - b[0] * lx - b[1] * ly - b[2] * lz) * TICK;
  sv[1] = (w[1] - q.y - b[3] * lx - b[4] * ly - b[5] * lz) * TICK;
  sv[2] = (w[2] - q.z - b[6] * lx - b[7] * ly - b[8] * lz) * TICK;
  if (len(sv[0], sv[1], sv[2]) > 45) sv[0] = sv[1] = sv[2] = 0;
}

// Advance one player by one tick. input: {x, z, jump, dive} with x/z in world
// space, |xz| <= 1. `dry` rollouts (bots) never touch shared tiles.
// How far a guard may go from their post, onwards and back.
const LEASH = [7, 12];
export function step(world, p, input, tick, dt = DT, dry = false) {
  const course = world.course;
  p.ev = 0;
  // Someone holding the tug-of-war rope goes where the rope goes.
  if (p.out || p.rope || p.sit) return;
  if (course.type === "gallery") return;
  if (course.rumble) {
    if (drive(course, p, input, dt)) p.ev |= EV.DIVE;
    return;
  }
  if (p.down > 0) {
    p.down -= dt;
    if (p.down <= 0) {
      // A flooded checkpoint is no use to anyone: that climber is out. So is
      // whoever the rope dragged in.
      const flooded =
        course.tide && course.checkpoints[p.cp].p[1] < world.water(tick) + 0.4;
      if (
        (course.arena && !course.crown && !course.boss && !course.stay) ||
        flooded
      )
        p.out = tick;
      else respawn(course, p);
    }
    return;
  }
  if (p.lost > 0) {
    p.lost -= dt;
    if (p.lost <= 0) return respawn(course, p);
  }
  p.stun = Math.max(0, p.stun - dt);
  p.safe = Math.max(0, p.safe - dt);
  p.diveCd = Math.max(0, p.diveCd - dt);
  p.dive = Math.max(0, p.dive - dt);
  if (p.boon) {
    p.boonFor -= dt;
    if (p.boonFor <= 0) p.boon = p.boonFor = 0;
  }
  p.jumpBuf = input.jump ? 0.12 : Math.max(0, p.jumpBuf - dt);
  const free = p.stun <= 0 && p.dive <= 0 && !(p.lost > 0);
  let ix = free ? input.x : 0,
    iz = free ? input.z : 0;
  const il = len(ix, iz);
  if (il > 1) {
    ix /= il;
    iz /= il;
  }
  const slip = p.slip || 0,
    grounded = p.ground > 0;
  // In the air momentum carries on unless the player steers against it.
  const acc = !free
    ? grounded
      ? 7
      : 0.6
    : grounded
      ? slip
        ? 11
        : course.wet
          ? WET
          : course.type === "football"
            ? TURF
            : 46
      : il > 0.1
        ? 17
        : 4;
  const bx = p.gx || 0,
    bz = p.gz || 0;
  // Footballers sprint, and run a little slower with the ball.
  const run = RUN * (p.pace || 1) * (p.boon === RUSH ? 1.3 : 1),
    wind = course.winds?.length
      ? windAt(course, p.x, p.y + 0.9, p.z, tick * DT)
      : NONE,
    tx = ix * run + bx + (wind[0] || 0),
    tz = iz * run + bz + (wind[2] || 0);
  let ax = tx - p.vx,
    az = tz - p.vz;
  if (!free && !grounded) ax = az = 0;
  const al = len(ax, az),
    mx = acc * dt;
  if (al > mx) {
    ax *= mx / al;
    az *= mx / al;
  }
  p.vx += ax;
  p.vz += az;
  if (free && il > 0.1) {
    const want = Math.atan2(ix, iz);
    const dy = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
    p.yaw += Math.max(-14 * dt, Math.min(14 * dt, dy));
  }
  if (free && p.jumpBuf > 0 && (grounded || p.air < 0.1) && !p.jumped) {
    p.vy = JUMP * (p.boon === SPRING ? 1.24 : 1) + Math.max(0, p.gy || 0);
    p.ground = 0;
    p.jumped = 1;
    p.jumpBuf = 0;
    p.ev |= EV.JUMP;
  }
  if (free && input.dive && p.diveCd <= 0) {
    const dx = il > 0.1 ? ix / Math.max(il, 1) : Math.sin(p.yaw),
      dz = il > 0.1 ? iz / Math.max(il, 1) : Math.cos(p.yaw);
    const leap = course.type === "football" ? LUNGE : 8.6;
    p.vx = dx * leap + bx;
    p.vz = dz * leap + bz;
    p.vy = Math.max(p.vy, 3.4);
    p.dive = 0.75;
    p.diveCd = 1.5;
    p.ground = 0;
    p.jumped = 1;
    p.ev |= EV.DIVE;
    crack(p);
  }
  if (world.walls.size && p.stun <= 0) usher(world, p, tick, dt);
  const was = p.ground > 0;
  p.vy -= GRAVITY * dt;
  // An updraft carries whoever is in it, up to a gentle climb.
  if (wind[1] && p.vy < 5) p.vy = Math.min(5, p.vy + wind[1] * dt);
  if (p.vy < -24) p.vy = -24;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;
  p.ground = 0;
  const fall = p.vy;
  resolve(world, p, tick, dt, dry, false);
  if (!p.ground && was && !p.jumped && p.stun <= 0 && p.vy < 1) {
    // Stick to descending slopes and small steps.
    const y = p.y,
      vy = p.vy;
    p.y -= 0.2;
    resolve(world, p, tick, dt, dry, true);
    if (!p.ground) {
      p.y = y;
      p.vy = vy;
    }
  }
  if (p.ground) {
    if (!was && fall < -4) p.ev |= EV.LAND;
    if (fall < EGG_DROP) crack(p);
    p.air = 0;
    if (p.vy <= 0.5 + Math.max(0, p.gy || 0)) p.jumped = 0;
  } else {
    p.air += dt;
    if (p.air > 0.12) {
      p.slip = 0;
      const k = Math.max(0, 1 - dt * 1.2);
      p.gx = (p.gx || 0) * k;
      p.gz = (p.gz || 0) * k;
    }
  }
  if (world.gifts.length && !p.done) gather(world, p, tick, dry);
  if (course.tide) contain(p, course.tide);
  if (course.court) confine(p, course);
  if (course.plates && p.ground && !dry)
    for (const q of course.plates)
      if (
        Math.hypot(p.x - q.p[0], p.z - q.p[2]) < q.r &&
        Math.abs(p.y - q.p[1]) < 0.7
      )
        for (const id of q.opens) world.onTouch?.(course.parts[id], p);
  // A guard stays near the landing that is theirs.
  if (p.guard) {
    const post = course.checkpoints[p.cp].p[2],
      z = Math.max(post - LEASH[0], Math.min(post + LEASH[1], p.z));
    if (z !== p.z) ((p.z = z), (p.vz = 0));
  }
  if (p.y < world.water(tick) + course.killY) {
    p.down = 1.3;
    p.ev |= EV.SPLASH;
    p.vx = p.vz = 0;
    return;
  }
  if (!course.survival && p.ground && !p.done && !(p.lost > 0) && !p.guard) {
    const next = course.checkpoints[p.cp + 1];
    if (next && p.z < next.at) {
      p.cp++;
      p.ev |= EV.CP;
    }
    if (p.z < course.finishZ) p.done = tick;
  }
}
// Air that moves: a fan blows sideways in gusts, an updraft lifts. How hard a wind
// blows t seconds after GO, 0 to 1: it swells, holds and dies down.
export function gust(w, t) {
  if (!w.per) return 1;
  const k = mod(t / w.per + w.ph, 1) * w.per,
    { on } = w;
  if (k > on) return 0;
  return Math.min(1, k / 0.5, (on - k) / 0.5);
}
const air = [0, 0, 0];
export function windAt(course, x, y, z, t) {
  air[0] = air[1] = air[2] = 0;
  for (const w of course.winds) {
    if (Math.abs(x - w.p[0]) > w.s[0] || Math.abs(z - w.p[2]) > w.s[2])
      continue;
    if (Math.abs(y - w.p[1]) > w.s[1]) continue;
    const k = gust(w, t);
    for (let i = 0; i < 3; i++) air[i] += w.v[i] * k;
  }
  return air;
}
// Runs through a power-up. Like a door it is shared: the first one there takes
// it, and a replay of the same tick (`dry`) takes it again.
function gather(world, p, tick, dry) {
  for (const g of world.gifts) {
    const dx = p.x - g.p[0],
      dz = p.z - g.p[2];
    if (dx * dx + dz * dz > 0.9 || Math.abs(p.y + 0.9 - g.p[1]) > 1.3) continue;
    if (world.touched.get(g.id) !== tick) {
      if (dry) continue;
      world.onTouch?.(g, p);
      if (world.touched.get(g.id) !== tick) continue;
    }
    p.boon = g.boon;
    p.boonFor = BOON_TIME[g.boon];
    p.ev |= EV.GIFT;
  }
}
// The shield takes a blow, and is gone.
function saved(p) {
  if (p.boon !== SHIELD) return false;
  p.boon = p.boonFor = 0;
  p.safe = Math.max(p.safe, 1.1);
  p.ev |= EV.SAVED;
  return true;
}
// Shoulders past a door post: whoever is about to run into one drifts into the
// doorway on their side during the last strides, instead of being stopped by it
// and thrown sideways. It treats every closed door alike, so it gives nothing
// away about which of them are real.
const USHER = 1.7;
function usher(world, p, tick, dt) {
  if (Math.abs(p.vz) < 2) return;
  for (const [z, posts] of world.walls) {
    const gap = (p.z - z) * -Math.sign(p.vz);
    if (gap < -0.3 || gap > USHER) continue;
    for (const post of posts) {
      if (Math.abs(p.y - post.p[1]) > post.s[1] + 0.5) continue;
      const dx = p.x - post.p[0],
        room = post.s[0] + RADIUS + 0.03;
      if (Math.abs(dx) >= room) continue;
      // Until the front of the body is level with the post.
      const left = Math.max(0.04, (gap - post.s[2] - RADIUS) / Math.abs(p.vz)),
        way = aside(world, post, p, tick),
        [, right] = post.jamb,
        // Where they would pass the post if nobody helped.
        own = dx + p.vx * left < 0 ? -1 : 1,
        ends = post.jamb.includes(undefined),
        // Into the open doorway while that is still within reach.
        side = ends
          ? right === undefined
            ? -1
            : 1
          : Math.abs(way) === 2 && (room - dx * Math.sign(way)) / left < 10
            ? Math.sign(way)
            : own,
        want = Math.min(5, (room - dx * side) / left);
      if (p.vx * side < want)
        p.vx += side * Math.min(want - p.vx * side, 75 * dt);
      return;
    }
  }
}
// Which way round a door post: into an open doorway if there is one next to it,
// otherwise the way they were going, or the shorter one. 2 instead of 1 means
// that the way is open.
function aside(world, part, p, tick) {
  const [left, right] = part.jamb,
    open = (id) =>
      id !== undefined &&
      world.course.parts[id].pass &&
      world.touchedAt(id, tick) !== undefined,
    a = open(left),
    b = open(right);
  if (a !== b) return a ? -2 : 2;
  if (left === undefined) return 1;
  if (right === undefined) return -1;
  return (
    ((Math.abs(p.vx) > 1 ? p.vx : p.x - part.p[0]) < 0 ? -1 : 1) * (a ? 2 : 1)
  );
}
function resolve(world, p, tick, dt, dry, probe) {
  const list = world.around(p.x, p.z);
  for (let i = 0; i < list.length; i++) {
    const part = list[i];
    if ((probe && part.hit) || p.y < part.low || p.y > part.high) continue;
    const f = part.fence;
    if (
      f &&
      (p.x < f.x0 ||
        p.x > f.x1 ||
        p.z < f.z0 ||
        p.z > f.z1 ||
        p.y < f.y0 ||
        p.y > f.y1)
    )
      continue;
    const o = world.poseAt(part, tick);
    if (!o.on) continue;
    const ry = p.y + 0.9 - o.y,
      rr = part.br + 1.4;
    const qx = p.x - o.x,
      qz = p.z - o.z;
    if (qx * qx + qz * qz + ry * ry > rr * rr) continue;
    for (let k = 0; k < (probe ? 1 : 3); k++) {
      const depth = contact(part, o, p.x, p.y + SPHERES[k], p.z);
      if (depth <= 0) continue;
      if (part.pass) {
        if (!dry) world.onTouch?.(part, p);
        break;
      }
      surfaceVelocity(world, part, o, tick);
      const sp = len(sv[0], sv[2]);
      if (part.hit && p.safe <= 0 && (sp > 1.2 || part.always) && !saved(p)) {
        const nh = len(n[0], n[2]) || 1;
        let hx = n[0] / nh,
          hz = n[2] / nh;
        if (sp > 1.2) {
          hx = hx * 0.45 + (sv[0] / sp) * 0.55;
          hz = hz * 0.45 + (sv[2] / sp) * 0.55;
        }
        p.vx = hx * part.hit;
        p.vz = hz * part.hit;
        p.vy = 3 + part.hit * 0.22;
        p.stun = 0.95;
        p.safe = 1.25;
        p.dive = 0;
        p.ground = 0;
        p.jumped = 1;
        p.ev |= EV.HIT;
        crack(p);
        p.x += n[0] * depth;
        p.y += Math.max(0, n[1]) * depth;
        p.z += n[2] * depth;
        return;
      }
      if (n[1] > 0.6 && k === 0) {
        if (p.vy > sv[1] + 2.5 && !probe) continue;
        p.y += depth / n[1];
        const slope =
          -(n[0] * (p.vx - sv[0]) + n[2] * (p.vz - sv[2])) / n[1] + sv[1];
        if (p.vy < slope || probe) p.vy = Math.min(slope, 6);
        p.ground = 1;
        p.gx = sv[0];
        p.gy = sv[1];
        p.gz = sv[2];
        p.slip = part.slip || 0;
        if (part.slip) {
          p.vx += n[0] * GRAVITY * part.slip * dt;
          p.vz += n[2] * GRAVITY * part.slip * dt;
        }
        if (part.bounce && !probe) {
          p.vy = part.bounce;
          p.ground = 0;
          p.jumped = 1;
          p.ev |= EV.JUMP;
        }
        if (part.motion?.k === "tile" && part.motion.at === undefined && !dry)
          world.onTouch?.(part, p);
      } else if (!probe) {
        // Beside an open doorway a post only turns people aside: they keep their
        // speed, dive or not, even when they lean on its far corner.
        const side =
          part.jamb && Math.abs(n[2]) > 0.2 && aside(world, part, p, tick);
        if (Math.abs(side) === 2 && p.vz * n[2] < 0 && p.vx * side > -10) {
          p.z += (n[2] < 0 ? -1 : 1) * depth;
          p.vx = side * 2;
          continue;
        }
        p.x += n[0] * depth;
        p.y += n[1] * depth;
        p.z += n[2] * depth;
        const vn =
          (p.vx - sv[0]) * n[0] + (p.vy - sv[1]) * n[1] + (p.vz - sv[2]) * n[2];
        if (part.solid && vn < -4.5 && p.safe <= 0) {
          // Ran flat out into something that does not give.
          p.vx = n[0] * 3.6;
          p.vz = n[2] * 3.6;
          p.vy = 2.2;
          p.stun = 0.45;
          p.safe = 0.9;
          p.dive = 0;
          p.ground = 0;
          p.jumped = 1;
          p.ev |= EV.HIT;
          crack(p);
          return;
        }
        // Nobody hangs on a door post: whoever leans on it slips past.
        const slips =
          vn < 0 && k === 0 && Math.abs(n[2]) > 0.5 && Math.abs(side) === 1
            ? side
            : 0;
        if (vn < 0) {
          p.vx -= vn * n[0];
          p.vy -= vn * n[1];
          p.vz -= vn * n[2];
          // A step to the side, so that they do not lean straight back on it.
          if (slips) p.vx = slips * 4;
        }
      }
    }
  }
}

// Contact between contestants (server only): bodies push apart, trade momentum,
// and a dive tackles whoever is in the way.
const BODY = 0.66;
export function separate(players) {
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    if (a.out || a.down > 0 || a.gone || a.rope || a.sit) continue;
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      if (b.out || b.down > 0 || b.gone || b.rope || b.sit) continue;
      if (Math.abs(a.y - b.y) > 1.5) continue;
      const dx = b.x - a.x,
        dz = b.z - a.z,
        d = len(dx, dz);
      if (d > BODY) continue;
      const ux = d > 0.01 ? dx / d : 1,
        uz = d > 0.01 ? dz / d : 0,
        k = (BODY - d) * 0.3;
      a.x -= ux * k;
      a.z -= uz * k;
      b.x += ux * k;
      b.z += uz * k;
      if (tackle(a, b, ux, uz) || tackle(b, a, -ux, -uz)) continue;
      const closing = (b.vx - a.vx) * ux + (b.vz - a.vz) * uz;
      if (closing < 0) {
        const m = closing * 0.35;
        a.vx += ux * m;
        a.vz += uz * m;
        b.vx -= ux * m;
        b.vz -= uz * m;
      }
    }
  }
}
// Team mates never knock each other about.
const mates = (a, b) => a.team !== undefined && a.team === b.team;
function tackle(a, b, ux, uz) {
  if (mates(a, b)) return false;
  if (a.dive < 0.1 || b.safe > 0 || b.done || a.vx * ux + a.vz * uz < 4)
    return false;
  if (saved(b)) return false;
  b.vx = a.vx * 0.75;
  b.vz = a.vz * 0.75;
  b.vy = 3;
  b.stun = 0.75;
  b.safe = 1.3;
  b.dive = 0;
  b.ground = 0;
  b.jumped = 1;
  crack(b);
  a.vx *= 0.45;
  a.vz *= 0.45;
  return true;
}
export function shove(players, a) {
  if (a.stun > 0 || a.down > 0 || a.out || a.rope || a.lost > 0) return null;
  let best = null,
    bd = 1.9;
  for (const b of players) {
    if (b === a || b.out || b.down > 0 || b.gone || b.safe > 0 || mates(a, b))
      continue;
    const dx = b.x - a.x,
      dz = b.z - a.z,
      d = len(dx, dz);
    if (d < bd && Math.abs(b.y - a.y) < 1.2) {
      const f = (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / (d || 1);
      if (f > 0.3) {
        bd = d;
        best = b;
      }
    }
  }
  if (!best || saved(best)) return null;
  // A guard means it.
  const k = a.guard ? 9.5 : 6.5;
  best.vx += Math.sin(a.yaw) * k;
  best.vz += Math.cos(a.yaw) * k;
  best.vy = Math.max(best.vy, 2.6);
  best.ground = 0;
  best.jumped = 1;
  best.stun = Math.max(best.stun, 0.4);
  best.ev |= EV.HIT;
  crack(best);
  return best;
}
