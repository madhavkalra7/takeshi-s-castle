// The funniest fall of a round, in slow motion. The recorder keeps every server
// snapshot; hazards need no recording, they are functions of the tick.
import { TICK, RADIUS, boundRadius, pose } from "../shared/sim.js";

const SEATS = 12,
  FIELDS = 8, // x, y, z, yaw, vx, vy, vz, flags (-1: not there)
  STEPS = 4200, // snapshots kept: three and a half minutes
  F = {
    ground: 1,
    stun: 2,
    dive: 4,
    down: 8,
    out: 16,
    done: 32,
    egg: 64,
    lost: 128,
    rope: 256,
  },
  SLOW = 0.35;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  smooth = (a, b, v) => {
    const k = clamp((v - a) / (b - a), 0, 1);
    return k * k * (3 - 2 * k);
  };

// What did it: how funny that is, and what the caption may say.
const CAUSES = {
  boulder: [6, "Meet the boulder", "Rock and roll", "Boulder wins"],
  wreck: [7, "Wrecked", "Full swing", "Special delivery"],
  ram: [6, "Return to sender", "Punch line", "Out you go"],
  shot: [6, "Direct hit", "Incoming!", "Have a ball"],
  tyre: [4, "Tyred out", "Rolled over", "Tread carefully"],
  arm: [3.5, "Clean sweep", "Swept away", "Mind the bar"],
  door: [4, "Wrong door", "Nobody home", "Try the next one"],
  tackle: [4.5, "Flying tackle", "Full contact", "Got you!"],
  shove: [2.5, "After you!", "Excuse me!", "Mind your back"],
  bump: [1.5, "Ouch!", "Oops!", "Who put that there?"],
  dive: [3, "Belly flop", "Ten out of ten", "Leap of faith"],
  tile: [1.5, "Trapdoor!", "Going down", "Now you see it"],
  tramp: [2, "Too much bounce", "Boing!", "Lift-off"],
  log: [1.5, "Log rolled", "Lost the beat", "Roll with it"],
  disc: [1.5, "Round the twist", "Dizzy yet?", "Merry-go-splash"],
  slick: [1.5, "Slip and slide", "No brakes", "Oops!"],
  slip: [0.5, "Mind the gap", "Bath time", "Not quite", "Bring a towel"],
};
const EGGS = ["Scrambled", "Omelette time", "What a yolk", "Egg drop"],
  CROWD = ["Domino day", "All together now", "Group booking"],
  CLOSE = ["So close", "Nearly there", "Just short"],
  FIRST = ["Leader overboard", "First to get wet"],
  TOWER = ["Long way down", "Mind that step"];

export class Recorder {
  constructor() {
    this.ticks = new Float64Array(STEPS);
    this.data = new Float32Array(STEPS * SEATS * FIELDS);
    this.reset(null, null);
  }
  // boost: Map id -> how much more this player's falls are worth.
  reset(course, world, { boost } = {}) {
    this.course = course;
    this.world = world;
    this.boost = boost;
    this.n = 0; // snapshots ever added; the last STEPS of them are kept
    this.seats = new Map();
    this.touches = new Map();
  }
  get bytes() {
    return this.data.byteLength + this.ticks.byteLength;
  }
  get first() {
    return Math.max(0, this.n - STEPS);
  }
  tickOf(n) {
    return this.ticks[n % STEPS];
  }
  // Where player `seat` starts in `data` for snapshot n.
  row(n, seat) {
    return ((n % STEPS) * SEATS + seat) * FIELDS;
  }
  add(s) {
    if (this.n && s.t <= this.tickOf(this.n - 1)) return;
    const i = this.n++;
    this.ticks[i % STEPS] = s.t;
    for (let k = 0; k < SEATS; k++) this.data[this.row(i, k) + 7] = -1;
    for (const a of s.p) {
      let seat = this.seats.get(a[0]);
      if (seat === undefined) {
        if (this.seats.size >= SEATS) continue;
        this.seats.set(a[0], (seat = this.seats.size));
      }
      const o = this.row(i, seat);
      for (let k = 0; k < FIELDS; k++) this.data[o + k] = a[k + 1];
    }
    for (const [id, t] of s.x || [])
      this.touches.has(id)
        ? this.touches.get(id).push(t)
        : this.touches.set(id, [t]);
  }
  best() {
    if (!this.course || this.n < 12) return null;
    const falls = [];
    for (const [id, seat] of this.seats) this.falls(id, seat, falls);
    for (const f of falls) this.judge(f, falls);
    falls.sort((a, b) => b.score - a.score);
    // The best story is no use if nothing on set gives a clear view of it.
    let best = null;
    for (const f of falls.slice(0, 7)) {
      if (f.score < 3.4 || (best && f.score <= best.score)) break;
      const clip = this.cut(f);
      clip.rig = findRig(clip, this.course, this.past());
      clip.score *= 0.2 + 0.8 * clip.rig.clear ** 2;
      if (!best || clip.score > best.score) best = clip;
    }
    return best;
  }
  // When was this tile stepped on, as seen from a past tick?
  past() {
    const { touches, world } = this;
    return (id, tick) => {
      const list = touches.get(id);
      for (let i = (list?.length || 0) - 1; i >= 0; i--)
        if (list[i] <= tick) return list[i];
      const t = list ? undefined : world.touched.get(id);
      return t <= tick ? t : undefined;
    };
  }
  // Everything that went wrong for one player, from the blow (or the last
  // step) to the splash or the landing.
  falls(id, seat, out) {
    const d = this.data;
    let was = -1,
      foot = -1, // last snapshot on the ground
      dive = -99,
      home = this.first, // last sudden change of place
      open = null;
    const shut = (n, wet) => {
      if (!open) return;
      open.end = n;
      open.wet = wet;
      out.push(open);
      open = null;
    };
    for (let n = this.first; n < this.n; n++) {
      const o = this.row(n, seat),
        f = d[o + 7];
      if (f < 0 || f & F.rope) {
        was = -1;
        open = null;
        continue;
      }
      const rose = (bit) => was >= 0 && f & bit && !(was & bit);
      if (was >= 0 && jumped(d, this.row(n - 1, seat), o)) {
        shut(n - 1, false);
        home = n;
      }
      if (rose(F.dive)) dive = n;
      if (f & (F.done | F.out) && !(was & F.down)) open = null;
      else if (rose(F.stun) || (rose(F.lost) && !open)) {
        // A second blow on the way down belongs to the same story.
        if (!open || n - open.hit > 30)
          (shut(n - 1, false),
            (open = { id, seat, hit: n, home, blow: !!rose(F.stun) }));
        open.egg ||= !!rose(F.lost);
      } else if (rose(F.lost) && open) open.egg = true;
      if (rose(F.down)) {
        if (!open || n - open.hit > 60) {
          open = {
            id,
            seat,
            hit: clamp(dive > foot ? dive : foot, home, n - 1),
            home,
            blow: false,
            dive: dive > foot,
          };
        }
        shut(n, true);
      } else if (open && n - open.hit > 5 && f & F.ground && !(f & F.stun))
        shut(n, false);
      if (f & F.ground) foot = n;
      was = f;
    }
    shut(this.n - 1, false);
  }
  judge(f, all) {
    const d = this.data,
      a = this.row(f.hit, f.seat),
      { course } = this,
      tick = this.tickOf(f.hit);
    let far = 0,
      peak = 0,
      last = a;
    for (let n = f.hit; n <= f.end; n++) {
      const o = this.row(n, f.seat);
      far = Math.max(far, Math.hypot(d[o] - d[a], d[o + 2] - d[a + 2]));
      peak = Math.max(peak, d[o + 1] - d[a + 1]);
      last = o;
    }
    const drop = Math.max(0, d[a + 1] - d[last + 1]);
    f.kind = this.cause(f);
    const [worth, ...lines] = CAUSES[f.kind],
      pick = (list) => list[(Math.round(tick) + f.id * 7) % list.length];
    let s =
      worth + Math.min(far, 12) * 0.6 + peak * 1.6 + Math.min(drop, 9) / 2;
    s = f.wet ? s + 5 : s * 0.55;
    f.title = pick(lines);
    // Only a plain slip needs a better story than its cause.
    const plain = worth < 2.5;
    if (drop > 6 && plain) f.title = pick(TOWER);
    if (!course.arena) {
      const left = d[a + 2] - course.finishZ;
      let ahead = 0,
        others = 0;
      for (const seat of this.seats.values()) {
        const o = this.row(f.hit, seat);
        if (seat === f.seat || d[o + 7] < 0) continue;
        others++;
        if (d[o + 7] & F.done || d[o + 2] < d[a + 2]) ahead++;
      }
      if (!ahead && others > 2 && tick > 6 * TICK) {
        s += 2;
        if (plain) f.title = pick(FIRST);
      }
      if (left > 0 && left < 13) {
        s += 4;
        if (plain || worth < 4) f.title = pick(CLOSE);
      }
    }
    const pals = new Set();
    for (const g of all) {
      const o = this.row(g.hit, g.seat);
      if (
        g.id !== f.id &&
        Math.abs(this.tickOf(g.hit) - tick) < TICK &&
        Math.hypot(d[o] - d[a], d[o + 2] - d[a + 2]) < 7
      )
        pals.add(g.id);
    }
    if (pals.size) s += 1.5 * Math.min(3, pals.size);
    if (pals.size > 1 && (plain || Math.round(tick) % 3 === 0))
      f.title = pick(CROWD);
    if (f.egg) {
      s += 3;
      f.title = pick(EGGS);
    }
    // Without a run-up the replay starts in the middle of things.
    if (f.hit - f.home < 8) s *= 0.6;
    f.score = s * (this.boost?.get(f.id) ?? 1);
  }
  // Whatever moving thing, rival or floor was closest when it happened.
  cause(f) {
    const d = this.data,
      { world } = this,
      a = this.row(f.hit, f.seat),
      tick = Math.round(this.tickOf(f.hit)),
      [x, y, z] = [d[a], d[a + 1], d[a + 2]],
      past = this.past();
    if (f.blow || f.egg) {
      let near = 0.75,
        kind = null;
      for (let t = tick - 4; t <= tick; t++)
        for (const p of world.around(x, z)) {
          if (!p.hit && !p.solid) continue;
          const o = pose(p, t / TICK);
          if (!o.on) continue;
          for (const h of [0.36, 0.9, 1.42]) {
            const gap = distance(p, o, x, y + h, z) - RADIUS;
            if (gap < near) ((near = gap), (kind = p.mat), (f.part = p.id));
          }
        }
      if (kind) return CAUSES[kind] ? kind : "bump";
      for (const [id, seat] of this.seats)
        if (id !== f.id)
          for (let n = Math.max(this.first, f.hit - 2); n <= f.hit; n++) {
            const o = this.row(n, seat),
              dx = x - d[o],
              dz = z - d[o + 2],
              l = Math.hypot(dx, dz);
            if (d[o + 7] < 0 || Math.abs(d[o + 1] - y) > 1.6 || l > 2.2)
              continue;
            if (d[o + 7] & F.dive && l < 1.7) return ((f.by = id), "tackle");
            if (dx * Math.sin(d[o + 3]) + dz * Math.cos(d[o + 3]) > 0.3 * l)
              f.by = id;
          }
      return f.by !== undefined ? "shove" : f.dive ? "dive" : "bump";
    }
    if (f.dive) return "dive";
    // Which floor did the last step leave from?
    let floor = null,
      top = 0.7;
    for (const p of world.around(x, z)) {
      const o = pose(p, tick / TICK, past(p.id, tick)),
        gap = distance(p, o, x, y, z);
      if (gap < top) ((top = gap), (floor = p));
    }
    if (floor?.motion?.k === "tile") return "tile";
    if (floor?.slip) return "slick";
    if (this.data[a + 5] > 8.5 || floor?.bounce) return "tramp";
    return CAUSES[floor?.mat] ? floor.mat : "slip";
  }
  // Copies the moment out, so the next round may overwrite the recording.
  cut(f) {
    const tick = (n) => this.tickOf(clamp(n, this.first, this.n - 1)),
      hit = tick(f.hit),
      end = Math.max(hit + 6, tick(f.end));
    let last = f.end;
    // The hero must not vanish to the next checkpoint before the cut.
    while (
      last + 1 < this.n &&
      last - f.end < 20 &&
      !jumped(this.data, this.row(last, f.seat), this.row(last + 1, f.seat))
    )
      last++;
    let n0 = f.hit;
    while (n0 > f.home && n0 > this.first && hit - tick(n0) < 66) n0--;
    const n1 = Math.min(this.n - 1, last + 1),
      from = tick(n0),
      to = Math.min(end + (f.wet ? 46 : 38), Math.max(tick(last), end) + 8),
      frames = [];
    for (let n = Math.max(this.first, n0 - 1); n <= n1; n++)
      frames.push({
        t: tick(n),
        d: this.data.slice(this.row(n, 0), this.row(n, SEATS)),
      });
    return {
      id: f.id,
      title: f.title,
      kind: f.kind,
      by: f.by,
      part: f.part,
      from,
      to,
      hit,
      end,
      score: f.score,
      wet: f.wet,
      frames,
      seats: new Map(this.seats),
      seat: f.seat,
      touched: this.past(),
    };
  }
}
// Farther than anyone can fly in a twentieth of a second: a respawn.
const jumped = (d, a, b) =>
  Math.hypot(d[b] - d[a], d[b + 1] - d[a + 1], d[b + 2] - d[a + 2]) > 2.6;

const q = [0, 0, 0];
// How far a point is outside a part.
function distance(part, o, x, y, z) {
  const dx = x - o.x,
    dy = y - o.y,
    dz = z - o.z,
    m = o.m;
  if (part.shape === "sphere") return Math.hypot(dx, dy, dz) - part.r;
  for (let i = 0; i < 3; i++) q[i] = m[i] * dx + m[3 + i] * dy + m[6 + i] * dz;
  if (part.shape === "box") {
    for (let i = 0; i < 3; i++) q[i] = Math.max(0, Math.abs(q[i]) - part.s[i]);
    return Math.hypot(...q);
  }
  return Math.hypot(
    Math.max(0, Math.hypot(q[0], q[2]) - part.r),
    Math.max(0, Math.abs(q[1]) - part.h / 2),
  );
}
// Does the straight line from a to b pass through a part?
function blocks(part, o, a, b) {
  const s =
      part.shape === "box"
        ? part.s
        : part.shape === "cyl"
          ? [part.r, part.h / 2, part.r]
          : [part.r, part.r, part.r],
    m = o.m,
    ax = a[0] - o.x,
    ay = a[1] - o.y,
    az = a[2] - o.z,
    bx = b[0] - a[0],
    by = b[1] - a[1],
    bz = b[2] - a[2];
  let near = 0,
    far = 1;
  for (let i = 0; i < 3; i++) {
    const p = m[i] * ax + m[3 + i] * ay + m[6 + i] * az,
      v = m[i] * bx + m[3 + i] * by + m[6 + i] * bz;
    if (Math.abs(v) < 1e-6) {
      if (Math.abs(p) > s[i]) return false;
      continue;
    }
    const u = (-s[i] - p) / v,
      w = (s[i] - p) / v;
    near = Math.max(near, Math.min(u, w));
    far = Math.min(far, Math.max(u, w));
    if (near > far) return false;
  }
  return true;
}
// Rigging the physics does not know about, as plain boxes.
function scenery(course) {
  const out = [],
    box = (x, y, z, ...s) =>
      out.push({
        shape: "box",
        s,
        p: [x, y, z],
        m: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      });
  for (const { model, p, s } of course.props) {
    const [x, y, z] = p;
    if (model === "gantry" || model === "finish") {
      for (const k of [-1, 1])
        box(x + k * (s / 2 + 0.5), y + 3, z, 0.3, 4, 0.3);
      box(x, y + 5.9, z, s / 2, 1, 0.3);
    } else if (model === "crane") {
      for (const k of [-1, 1]) box(k * 5.1, y + s / 2, z, 0.8, s / 2 + 2, 0.35);
      box(0, y + s + 0.2, z, 5, 0.35, 0.35);
    } else if (model === "cannon") box(x, y + 0.5, z, 1.5, 0.9, 1.5);
  }
  return out;
}
const SHOTS = 13;
// Tries camera positions around the fall and keeps the clearest view.
function findRig(clip, course, touched) {
  const { hit, end, seat } = clip,
    track = [];
  for (let i = 0; i < SHOTS; i++) {
    // Closely spaced around the blow, where big things swing past.
    const u = i / (SHOTS - 1),
      t = !i
        ? clip.from + 6
        : u < 0.5
          ? hit - 30 + 84 * u
          : hit + 12 + (end - hit - 8) * (2 * u - 1);
    track.push({ t, p: spot(clip, seat, Math.max(clip.from, t)) });
  }
  const at = spot(clip, seat, hit),
    fin = track[SHOTS - 1].p,
    start = track[0].p,
    run = Math.hypot(fin[0] - start[0], fin[2] - start[2]),
    head =
      run > 0.8 ? Math.atan2(fin[0] - start[0], fin[2] - start[2]) : Math.PI,
    props = scenery(course),
    sea = (t) => tideOf(course, t),
    // Everything close enough to matter, posed at each moment.
    parts = [...course.parts, ...props].filter((p) => {
      if (p.pass || p.p.length < 3) return false;
      const roam = p.motion ? 14 : 0;
      return (
        Math.hypot(p.p[0] - at[0], p.p[1] - at[1], p.p[2] - at[2]) <
        boundRadius(p) + 13 + run + roam
      );
    });
  for (const k of track) {
    k.solid = [];
    for (const p of parts) {
      const o = pose(p, k.t / TICK, touched(p.id, Math.floor(k.t))),
        r = boundRadius(p);
      if (
        o.on &&
        Math.hypot(o.x - k.p[0], o.y - k.p[1], o.z - k.p[2]) < r + 9.5
      )
        k.solid.push([p, o]);
      // The rod that pushes a ram is only drawn.
      if (p.motion?.k === "ram") {
        const [x, , z] = p.motion.a,
          l = Math.hypot(x, z),
          s = [0.3 + Math.abs(x / l) * 2.2, 0.3, 0.3 + Math.abs(z / l) * 2.2];
        k.solid.push([
          { shape: "box", s },
          { ...o, x: o.x - (x / l) * 2.4, z: o.z - (z / l) * 2.4 },
        ]);
      }
    }
    k.others = [];
    for (const s of clip.seats.values())
      if (s !== seat) {
        const o = spot(clip, s, k.t);
        if (o) k.others.push(o);
      }
  }
  let best = null;
  for (let i = 0; i < 14; i++)
    for (const [far, up] of [
      [4.4, 0.7],
      [4.6, 2.1],
      [6.2, 1.4],
      [5.6, 3.8],
    ]) {
      const yaw = head + ((i + 0.5) / 14) * Math.PI * 2,
        off = [Math.sin(yaw) * far, up, Math.cos(yaw) * far],
        side = Math.abs(Math.sin(yaw - head)),
        face = Math.cos(yaw - head);
      let clear = 0,
        all = 0,
        fault = 0;
      track.forEach((k, j) => {
        const eye = eyeAt(k.p, at, off, sea(k.t)),
          aim = [k.p[0], Math.max(k.p[1], sea(k.t) - 0.4) + 1, k.p[2]],
          feet = [aim[0], aim[1] - 0.7, aim[2]],
          // The splash is the punchline: it has to be seen.
          w = j > SHOTS - 3 ? 3 : j > 2 ? 2 : 1;
        all += w;
        if (outside(course, eye)) fault += 1;
        let seen = 1;
        for (const [p, o] of k.solid) {
          if (distance(p, o, ...eye) < 0.55) ((seen = 0), (fault += 0.7));
          else if (blocks(p, o, eye, aim)) seen = 0;
          else if (blocks(p, o, eye, feet)) seen = Math.min(seen, 0.5);
          if (!seen) break;
        }
        // Under a deck it is dark and full of poles.
        const sky = [eye[0], eye[1] + 5, eye[2]];
        if (k.solid.some(([p, o]) => blocks(p, o, eye, sky))) fault += 0.12;
        for (const o of k.others) {
          const l = beside(eye, aim, o);
          if (l < 0.8) seen *= l < 0.45 ? 0.25 : 0.65;
        }
        clear += w * seen;
      });
      clear /= all;
      const score =
        clear * 3 +
        side * 0.5 +
        face * 0.22 -
        fault -
        (far > 6 ? 0.2 : 0) -
        (up > 2 ? up * 0.05 : 0);
      if (!best || score > best.score)
        best = { score, off, clear: clamp(clear - fault * 0.4, 0, 1), at };
    }
  return best;
}
// Stands, masts and banks are out there.
const outside = (course, [x, , z]) =>
  course.arena
    ? Math.hypot(x, z) > 19.5
    : Math.abs(x) > 12.2 || z < course.endZ - 8 || z > 14;
const tideOf = ({ tide }, tick) => {
  if (!tide) return 0;
  const k = Math.max(0, tick / TICK - tide.wait);
  return Math.min(tide.top, tide.v * k + 0.5 * tide.acc * k * k);
};
// The camera travels along with most of the movement, on a level rail.
function eyeAt(p, at, off, sea) {
  return [
    at[0] + (p[0] - at[0]) * 0.7 + off[0],
    Math.max(sea + 1.4, at[1] + (p[1] - at[1]) * 0.55 + off[1]),
    at[2] + (p[2] - at[2]) * 0.7 + off[2],
  ];
}
// How close a standing person comes to the line of sight (in plan).
function beside(a, b, p) {
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    l2 = dx * dx + dz * dz || 1,
    k = ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / l2;
  if (k < 0 || k > 0.85) return 9;
  const y = a[1] + (b[1] - a[1]) * k;
  if (y < p[1] - 0.2 || y > p[1] + 2) return 9;
  return Math.hypot(a[0] + dx * k - p[0], a[2] + dz * k - p[2]);
}
function frameAt(frames, t) {
  let i = 0;
  while (i < frames.length - 2 && frames[i + 1].t <= t) i++;
  return i;
}
// Catmull-Rom keeps slow motion fluid between twenty snapshots a second.
function curve(a, b, c, d, k) {
  const m0 = (c - a) / 2,
    m1 = (d - b) / 2,
    k2 = k * k,
    k3 = k2 * k;
  return (
    (2 * k3 - 3 * k2 + 1) * b +
    (k3 - 2 * k2 + k) * m0 +
    (3 * k2 - 2 * k3) * c +
    (k3 - k2) * m1
  );
}
// Position of a seat at tick t, or null.
function spot({ frames }, seat, t, out = [0, 0, 0]) {
  const i = frameAt(frames, t),
    A = frames[i],
    B = frames[Math.min(i + 1, frames.length - 1)],
    o = seat * FIELDS,
    a = A.d,
    b = B.d;
  if (a[o + 7] < 0) return null;
  let k = B.t > A.t ? clamp((t - A.t) / (B.t - A.t), 0, 1) : 0;
  const cut = b[o + 7] < 0 || jumped2(a, b, o);
  if (cut) k = 0;
  const Z = frames[i - 1]?.d,
    C = frames[i + 2]?.d,
    // A blow is a corner in the path, not a curve.
    bend = Z && C && !cut && !((Z[o + 7] ^ C[o + 7]) & (F.stun | F.down)),
    easy =
      bend &&
      Z[o + 7] >= 0 &&
      C[o + 7] >= 0 &&
      !jumped2(Z, a, o) &&
      !jumped2(b, C, o);
  for (let j = 0; j < 3; j++)
    out[j] = easy
      ? curve(Z[o + j], a[o + j], b[o + j], C[o + j], k)
      : a[o + j] + (b[o + j] - a[o + j]) * k;
  out.k = k;
  out.i = i;
  out.cut = cut;
  return out;
}
const jumped2 = (a, b, o) =>
  Math.hypot(b[o] - a[o], b[o + 1] - a[o + 1], b[o + 2] - a[o + 2]) > 2.6;

export class Replay {
  constructor(clip, world) {
    this.clip = clip;
    this.world = world;
    this.tick = clip.from;
    this.people = new Map();
    this.slow = 1;
    this.rig = clip.rig || findRig(clip, world.course, clip.touched);
    // Tiles that floated back up and sank again since then: use the touches
    // of that time.
    const live = world.touchedAt;
    world.touchedAt = (id, tick) =>
      this.over ? live.call(world, id, tick) : clip.touched(id, tick);
    world.cache.clear();
    const flight = (clip.end - clip.hit) / TICK;
    this.rate = clamp(flight / 3.3, SLOW, 1);
    this.pose();
    const p = spot(clip, clip.seat, this.tick);
    this.look = { x: p[0], y: p[1], z: p[2] };
    this.time = 0;
  }
  speed(t) {
    const { hit, end } = this.clip;
    return (
      1 -
      (1 - this.rate) *
        smooth(hit - 12, hit - 2, t) *
        smooth(end + 8, end - 1, t)
    );
  }
  update(dt) {
    if (this.over) return false;
    const { clip } = this;
    this.slow = this.speed(this.tick);
    this.tick = Math.min(clip.to, this.tick + dt * TICK * this.slow);
    this.time += dt;
    this.world.prune(Math.floor(this.tick) - 6);
    this.pose();
    // The operator is a moment behind the action.
    const h = this.people.get(clip.id),
      l = this.look;
    if (h) {
      const k = 1 - Math.exp(-dt * (4 + 5 * this.slow)),
        sea = this.world.water(this.tick);
      l.x += (h.x - l.x) * k;
      l.y += (Math.max(h.y, sea - 0.4) - l.y) * k;
      l.z += (h.z - l.z) * k;
    }
    if (this.tick < clip.to - 1e-6) return true;
    this.stop();
    return false;
  }
  // Gives the world its own memory back; the end of the clip does it too.
  stop() {
    if (this.over) return;
    this.over = true;
    this.world.cache.clear();
  }
  pose() {
    const { clip, tick } = this;
    for (const [id, seat] of clip.seats) {
      const p = spot(clip, seat, tick);
      if (!p) {
        this.people.delete(id);
        continue;
      }
      let st = this.people.get(id);
      if (!st) this.people.set(id, (st = {}));
      const o = seat * FIELDS,
        a = clip.frames[p.i].d,
        b = p.cut
          ? a
          : clip.frames[Math.min(p.i + 1, clip.frames.length - 1)].d,
        k = p.k,
        mix = (j) => a[o + j] + (b[o + j] - a[o + j]) * k,
        f = k < 0.5 ? a[o + 7] : b[o + 7],
        turn = b[o + 3] - a[o + 3];
      [st.x, st.y, st.z] = p;
      st.yaw = a[o + 3] + Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
      st.vx = mix(4);
      st.vy = mix(5);
      st.vz = mix(6);
      for (const key in F) st[key] = f & F[key] ? 1 : 0;
    }
  }
  camera(camera, aspect) {
    const { look: l, clip, rig } = this,
      sea = this.world.water(this.tick),
      eye = eyeAt([l.x, l.y, l.z], rig.at, rig.off, sea),
      close = smooth(clip.from, clip.hit, this.tick),
      // A knock runs through the tripod.
      jolt = Math.max(0, 1 - Math.abs(this.tick - clip.hit - 5) / 7) * 0.035;
    this.fov ??= camera.fov;
    camera.position.set(
      eye[0],
      eye[1] + Math.sin(this.time * 31) * jolt,
      eye[2],
    );
    camera.fov = (aspect < 1 ? 64 : 50) - close * (aspect < 1 ? 8 : 9);
    camera.lookAt(l.x, l.y + 0.85 + Math.sin(this.time * 43) * jolt, l.z);
    camera.updateProjectionMatrix();
  }
}
