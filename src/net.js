import { io } from "socket.io-client";
import { World, step, TICK, DT } from "../shared/sim.js";
import { buildCourse } from "../shared/courses.js";
import { footwork, teamOf } from "../shared/football.js";
import { BODY, unpack } from "../shared/wire.js";
// Client-side prediction: the local contestant runs ahead of the server by one
// trip plus a small cushion; rivals are rolled forward to the same tick, so
// everyone and every hazard on screen share one moment in time.
// A correction must not show. What is drawn keeps the place and the speed it had
// and glides over to where the body really is: a spring without a bounce, which
// starts gently, where a plain fade would start with a jerk.
const still = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }),
  // Stiffer is nearer the truth, softer is smoother; 18 suits both (measured).
  STIFF = 18,
  AXES = ["x", "y", "z"];
function carry(e, old, p, knocked) {
  for (const k of AXES) {
    e[k] += old[k] - p[k];
    // Whoever is hit changes speed at once: that is the point of a hit.
    if (!knocked) e["v" + k] += old["v" + k] - p["v" + k];
  }
}
function glide(e, dt, stiff) {
  const k = Math.exp(-stiff * dt);
  for (const a of AXES) {
    const s = (e["v" + a] + stiff * e[a]) * dt;
    e["v" + a] = (e["v" + a] - stiff * s) * k;
    e[a] = (e[a] + s) * k;
  }
}
const mark = (p) => ({
  x: p.x,
  y: p.y,
  z: p.z,
  vx: p.vx || 0,
  vy: p.vy || 0,
  vz: p.vz || 0,
});
export class Net {
  constructor() {
    this.socket = io({
      transports: ["websocket", "polling"],
      // Back in the game as fast as possible.
      reconnectionDelay: 250,
      reconnectionDelayMax: 1500,
      // Says that snapshots may come as bytes.
      auth: { wire: 1 },
    });
    this.socket.on("w", (rest, bytes) =>
      this.snapshot({ ...rest, ...unpack(bytes) }),
    );
    this.rtt = 0.06;
    this.id = 0;
    this.reset();
    setInterval(() => this.probe(), 1500);
  }
  request(event, data = {}, patience = 8000) {
    return new Promise((res) =>
      this.socket
        .timeout(patience)
        .emit(event, data, (err, r) =>
          res(
            err
              ? { error: "The server did not respond. Try again.", late: true }
              : r || { error: "Unexpected response." },
          ),
        ),
    );
  }
  probe() {
    if (!this.socket.connected) return;
    const t = performance.now();
    this.socket.emit("clock", 0, () => {
      const r = (performance.now() - t) / 1000;
      this.rtt = this.rtt * 0.7 + r * 0.3;
    });
  }
  reset() {
    this.world = null;
    this.me = null;
    this.ghosts = new Map();
    this.history = new Map();
    this.tick = 0;
    this.acc = 0;
    this.offsets = [];
    this.pending = [];
    this.err = still();
    this.endAt = 0;
    this.recent = [];
    this.latest = null;
    this.game = null;
    this.gameAt = 0;
    this.kicked = null;
    this.over = false;
  }
  // The round is over and snapshots stop: rivals must not run on blindly.
  freeze() {
    this.over = true;
    for (const g of this.ghosts.values()) g.input = { x: 0, z: 0 };
  }
  // team(id): which side somebody is on, where the rules of a course ask.
  begin(info, team = () => undefined) {
    this.team = team;
    this.reset();
    this.course = buildCourse(info.course, info.seed, info.weather, info.plain);
    this.world = new World(this.course);
    this.world.onTouch = (part) =>
      (part.pass || part.boon || part.motion?.hold) &&
      this.world.touch(part, this.tick);
    for (const [id, t] of info.touched || []) this.world.setTouched(id, t);
    this.offsets = [info.tick - (performance.now() / 1000) * TICK];
    this.tick = info.tick;
    return this.course;
  }
  get serverTick() {
    return Math.max(...this.offsets) + (performance.now() / 1000) * TICK;
  }
  snapshot(s) {
    if (!this.world) return;
    this.offsets.push(s.t - (performance.now() / 1000) * TICK);
    if (this.offsets.length > 40) this.offsets.shift();
    this.endAt = s.e;
    // The rope, in a tug of war; the ball and the score, in football.
    if (s.g && !(s.t < this.gameAt)) ((this.game = s.g), (this.gameAt = s.t));
    this.onSnapshot?.(s);
    for (const [id, t] of s.x || []) this.world.setTouched(id, t);
    // A slow device may receive several at once: only the newest matters.
    if (!this.latest || s.t > this.latest.t) this.latest = s;
  }
  apply() {
    const s = this.latest;
    this.latest = null;
    if (!s) return;
    for (const a of s.p) if (a[0] !== this.id) this.ghost(a, s.t);
    if (s.me) this.reconcile(s.me, s.t);
  }
  ghost(a, tick) {
    const f = a[8];
    let g = this.ghosts.get(a[0]);
    if (!g)
      this.ghosts.set(
        a[0],
        (g = {
          p: {
            slot: 0,
            cp: 0,
            gx: 0,
            gz: 0,
            gy: 0,
            diveCd: 0,
            jumpBuf: 0,
            safe: 0,
            air: 0,
          },
          err: still(),
          fresh: true,
          prev: null,
        }),
      );
    const p = g.p,
      sp = Math.hypot(a[5], a[7]),
      old = mark(p);
    const was = g.flags || 0;
    g.flags = f;
    g.boon = (f >> 9) & 3;
    g.guard = f & 4096;
    g.event = f & ~was;
    if (g.event) g.events = (g.events || 0) | g.event;
    Object.assign(p, {
      x: a[1],
      y: a[2],
      z: a[3],
      yaw: a[4],
      vx: a[5] + (f & 1 ? p.gx || 0 : 0),
      vy: a[6],
      vz: a[7] + (f & 1 ? p.gz || 0 : 0),
      ground: f & 1,
      stun: f & 2 ? 0.4 : 0,
      dive: f & 4 ? 0.3 : 0,
      down: f & 8 ? 1 : 0,
      out: f & 16,
      done: f & 32,
      egg: f & 64 ? 1 : 0,
      lost: f & 128 ? 1 : 0,
      rope: f & 256 ? 1 : 0,
      jumped: f & 1 ? 0 : 1,
      safe: 1,
      // Someone who runs faster than running is sprinting.
      pace:
        this.course.type === "football" ||
        f & (2048 | 4096) ||
        ((f >> 9) & 3) === 1
          ? Math.max(1, sp / 6.3)
          : 1,
      bomb: (this.course.bomb || this.course.catch) && f & 2048 ? 1 : 0,
      sit: f & 8192 ? 1 : 0,
      raid: f & 16384 ? 1 : 0,
      team: this.course.type === "kabaddi" ? this.team(a[0]) : undefined,
      crown: this.course.crown && f & 2048 ? 1 : 0,
    });
    g.input =
      sp > 0.5
        ? {
            x: (a[5] / Math.max(sp, 6.3)) * 1,
            z: (a[7] / Math.max(sp, 6.3)) * 1,
          }
        : { x: 0, z: 0 };
    if (!p.down && !p.out)
      for (let t = tick + 1, n = 0; t <= this.tick && n < 24; t++, n++)
        step(this.world, p, g.input, t, DT, true);
    if (!g.fresh) {
      const e = g.err;
      carry(e, old, p, g.event & 2);
      if (Math.hypot(e.x, e.y, e.z) > 4) g.err = still();
    }
    g.prev = { x: p.x, y: p.y, z: p.z };
    g.fresh = false;
  }
  reconcile(srv, tick) {
    const h = this.history.get(tick);
    for (const k of this.history.keys()) if (k <= tick) this.history.delete(k);
    if (!this.me) {
      this.me = { ...srv };
      this.prev = { ...srv };
      return;
    }
    if (
      h &&
      Math.abs(h.x - srv.x) + Math.abs(h.y - srv.y) + Math.abs(h.z - srv.z) <
        0.03 &&
      h.down > 0 === srv.down > 0 &&
      h.stun > 0 === srv.stun > 0 &&
      !h.out === !srv.out &&
      h.lost > 0 === srv.lost > 0 &&
      h.rope === srv.rope &&
      h.cp === srv.cp &&
      !h.ball === !srv.ball &&
      (h.boon || 0) === (srv.boon || 0) &&
      !h.bomb === !srv.bomb &&
      !h.sit === !srv.sit &&
      !h.raid === !srv.raid &&
      !h.crown === !srv.crown
    )
      return;
    if (!h && tick > this.tick) return;
    const p = this.me,
      old = mark(p),
      hurt = p.stun > 0;
    for (const f of BODY) p[f] = srv[f];
    for (let t = tick + 1; t <= this.tick; t++) {
      const rec = this.history.get(t);
      this.move(p, rec?.input || { x: 0, z: 0 }, t, true);
      if (rec) this.record(t, rec.input);
    }
    const e = this.err;
    carry(e, old, p, !hurt && p.stun > 0);
    if (Math.hypot(e.x, e.y, e.z) > 3) this.err = still();
    this.prev = { x: p.x, y: p.y, z: p.z };
  }
  record(t, input) {
    const p = this.me;
    this.history.set(t, {
      input,
      x: p.x,
      y: p.y,
      z: p.z,
      down: p.down,
      stun: p.stun,
      out: p.out,
      lost: p.lost,
      rope: p.rope,
      ball: p.ball,
      cp: p.cp,
      boon: p.boon,
      bomb: p.bomb,
      sit: p.sit,
      raid: p.raid,
      crown: p.crown,
    });
  }
  // One tick of the local player, the way the server does it.
  move(p, input, tick, dry = false) {
    if (this.course.type !== "football")
      return step(this.world, p, input, tick, DT, dry);
    const g = this.game,
      still = !g || (g[0] === 0 && tick <= g[1]);
    step(this.world, p, footwork(p, input, still), tick, DT, dry);
    const kind = p.shot
      ? "shot"
      : input.pass
        ? "pass"
        : input.lob
          ? "lob"
          : null;
    if (!p.ball || !kind || !g || g[0] !== 1) return;
    // The ball leaves at once, not when the server says so.
    p.ball = 0;
    if (!dry) this.kicked = { tick, kind, input, p: { ...p } };
  }
  // Advance to the present; `sample` returns the current input. Returns events.
  update(dt, sample) {
    if (!this.world) return 0;
    this.apply();
    let ev = 0;
    const target = this.serverTick + Math.min(30, this.rtt * TICK) + 4,
      drift = target - this.tick - this.acc;
    if (Math.abs(drift) > 25) {
      this.tick = Math.floor(target);
      this.acc = 0;
      this.history.clear();
    } else
      this.acc +=
        dt * TICK * (1 + Math.max(-0.12, Math.min(0.12, drift * 0.03)));
    let n = 0;
    while (this.acc >= 1 && n++ < 12) {
      this.acc -= 1;
      this.tick++;
      const live = this.tick > 0;
      if (this.me) {
        // Always sampled, so a jump pressed in the countdown is not saved up.
        const input = sample();
        this.prev = { x: this.me.x, y: this.me.y, z: this.me.z };
        if (live) {
          if (!(this.me.done && this.tick > this.me.done + 40))
            this.move(this.me, input, this.tick);
          else step(this.world, this.me, { x: 0, z: 0 }, this.tick);
          ev |= this.me.ev;
          this.record(this.tick, input);
          if (!this.over)
            this.pending.push([
              this.tick,
              +input.x.toFixed(3),
              +input.z.toFixed(3),
              (input.jump ? 1 : 0) |
                (input.dive ? 2 : 0) |
                (input.kick ? 4 : 0) |
                (input.pass ? 8 : 0) |
                (input.lob ? 16 : 0) |
                (input.burst ? 32 : 0),
            ]);
        }
      } else sample();
      if (live)
        for (const g of this.ghosts.values()) {
          g.prev = { x: g.p.x, y: g.p.y, z: g.p.z };
          if (!g.p.down && !g.p.out)
            step(this.world, g.p, g.input, this.tick, DT, true);
        }
    }
    // Two ticks per packet, with the previous ones repeated against loss.
    if (this.pending.length >= 2 && this.me) {
      this.recent = [...(this.recent || []), ...this.pending].slice(-6);
      this.socket.volatile.emit("in", this.recent);
      this.pending = [];
    }
    glide(this.err, dt, STIFF);
    for (const g of this.ghosts.values()) glide(g.err, dt, STIFF);
    this.world.prune(Math.floor(this.tick) - 40);
    return ev;
  }
  lerp(p, prev, err) {
    const a = prev || p,
      k = Math.min(1, this.acc),
      far =
        Math.abs(p.x - a.x) + Math.abs(p.z - a.z) + Math.abs(p.y - a.y) > 2.5;
    const s = far ? p : a;
    return {
      x: s.x + (p.x - s.x) * k + err.x,
      y: s.y + (p.y - s.y) * k + err.y,
      z: s.z + (p.z - s.z) * k + err.z,
    };
  }
}
