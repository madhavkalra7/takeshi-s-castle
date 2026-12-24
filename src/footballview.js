// Lake Football on screen: the ball between two snapshots, markers, the score,
// the side-on camera and the slow-motion replay after a goal.
import * as THREE from "three";
import { TEAMS } from "../shared/catalog.js";
import { TICK, DT } from "../shared/sim.js";
import {
  FULL,
  GOAL,
  HIT,
  LONG,
  PAUSE,
  PHASE,
  RADIUS,
  WIDE,
  carried,
  fly,
  passOf,
  readMatch,
  receiver,
  shotOf,
  teamOf,
  toward,
} from "../shared/football.js";
import { uBulge } from "./pitch.js";
import "./ui/football.css";

const { min, max, abs, sign, hypot, exp, sin, cos, PI } = Math,
  clamp = (v, a = 0, b = 1) => max(a, min(b, v)),
  lerp = (a, b, k) => a + (b - a) * k,
  smooth = (a, b, v) => {
    const k = clamp((v - a) / (b - a));
    return k * k * (3 - 2 * k);
  },
  damp = (a, b, r, dt) => a + (b - a) * (1 - exp(-r * dt)),
  V = new THREE.Vector3(),
  Q = new THREE.Quaternion();
// The replay shows this stretch round the goal, at half speed or so.
const BEFORE = 1.75 * TICK,
  AFTER = 0.35 * TICK,
  CHEER = 1.7 * TICK,
  FRAMES = 300,
  SEATS = 12,
  WIDTH = 11;

// Twelve dark pentagons and the seams between twenty hexagons.
function leather(size) {
  const c = document.createElement("canvas"),
    w = (c.width = size),
    h = (c.height = size / 2),
    x = c.getContext("2d"),
    img = x.createImageData(w, h),
    f = (1 + Math.sqrt(5)) / 2,
    five = [],
    six = [],
    unit = (...v) => {
      const l = hypot(...v);
      return v.map((q) => q / l);
    };
  for (const a of [-1, 1])
    for (const b of [-f, f])
      five.push(unit(0, a, b), unit(a, b, 0), unit(b, 0, a));
  const g = 1 / f;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      for (const d of [-1, 1]) six.push(unit(a, b, d));
      six.push(
        unit(0, a * g, b * f),
        unit(a * g, b * f, 0),
        unit(a * f, 0, b * g),
      );
    }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const t = ((j + 0.5) / h) * PI,
        p = ((i + 0.5) / w) * 2 * PI,
        d = [-cos(p) * sin(t), cos(t), sin(p) * sin(t)],
        dot = (q) => q[0] * d[0] + q[1] * d[1] + q[2] * d[2];
      // Panels are the nearest centre; a hexagon reaches a little further.
      let a = -1,
        b = -1,
        black = false;
      for (const [list, k, dark] of [
        [five, 1, true],
        [six, 1.0195, false],
      ])
        for (const q of list) {
          const v = dot(q) * k;
          if (v > a) ((b = a), (a = v), (black = dark));
          else if (v > b) b = v;
        }
      const seam = smooth(0.004, 0.016, a - b),
        o = (j * w + i) * 4,
        ink = black ? [22, 40, 46] : [240, 238, 230];
      for (let k = 0; k < 3; k++)
        img.data[o + k] = ink[k] * (0.45 + 0.55 * seam);
      img.data[o + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const ringGeo = (r, w) => new THREE.RingGeometry(r - w, r, 40).rotateX(-PI / 2);

export class FootballView {
  constructor(scene) {
    this.scene = scene;
    this.group = null;
  }
  build(course, tier) {
    this.dispose();
    this.course = course;
    this.floor = course.topY;
    this.tier = tier;
    this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const g = (this.group = new THREE.Group()),
      own = (this.owned = []),
      add = (geo, mat, order = 0) => {
        const m = new THREE.Mesh(geo, mat);
        m.renderOrder = order;
        g.add(m);
        own.push(geo, mat);
        return m;
      },
      flatMat = (color, opacity) =>
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
          side: THREE.DoubleSide,
        }),
      skin = leather(tier.shadow ? 512 : 256);
    own.push(skin);
    this.ball = add(
      new THREE.SphereGeometry(RADIUS * 1.12, 28, 18),
      tier.pbr
        ? new THREE.MeshStandardMaterial({ map: skin, roughness: 0.45 })
        : new THREE.MeshLambertMaterial({ map: skin }),
    );
    this.ball.castShadow = tier.shadow > 0;
    // A soft contact shadow: it shows how high the ball is.
    this.shade = add(
      new THREE.CircleGeometry(0.26, 24).rotateX(-PI / 2),
      flatMat(0x000000, 0.42),
      2,
    );
    // A trail behind a hard shot.
    this.trail = Array.from({ length: 7 }, (_, i) => {
      const m = add(
        this.ball.geometry,
        flatMat(0xffffff, 0.16 * (1 - i / 7)),
        7,
      );
      m.visible = false;
      return m;
    });
    this.mine = add(ringGeo(0.62, 0.085), flatMat(0xffd23c, 0.95), 2);
    this.arrow = add(
      new THREE.ConeGeometry(0.16, 0.24, 4).rotateX(PI),
      new THREE.MeshBasicMaterial({ color: 0xffd23c }),
    );
    this.mate = add(ringGeo(0.55, 0.05), flatMat(0xffffff, 0.8), 2);
    this.carrier = add(ringGeo(0.52, 0.06), flatMat(0xffffff, 0.75), 2);
    for (const o of [this.mine, this.arrow, this.mate, this.carrier])
      o.visible = false;
    this.scene.add(g);
    this.at = { x: 0, y: RADIUS, z: 0 };
    this.err = { x: 0, y: 0, z: 0 };
    this.last = null;
    this.track = null;
    this.guess = null;
    this.seen = null;
    this.state = null;
    this.heard = 0;
    this.phase = null;
    this.golden = false;
    this.shake = 0;
    this.cam = null;
    this.goalAt = -1e9;
    this.film = new Float32Array(FRAMES * (5 + SEATS * WIDTH));
    this.filmed = 0;
    this.warned = false;
    uBulge.value.set(0, 0, 0, 0);
  }
  hud(root) {
    if (!root) return;
    root.innerHTML = `<div class="score"><b style="--c:${TEAMS[0].css}">${TEAMS[0].name}<i>0</i></b><b style="--c:${TEAMS[1].css}"><i>0</i>${TEAMS[1].name}</b></div><div class="power"><i></i></div><div class="wind"><i></i></div><div class="reel">Replay</div>`;
    this.dom = {
      root,
      score: [...root.querySelectorAll(".score i")],
      power: root.querySelector(".power"),
      fill: root.querySelector(".power i"),
      wind: root.querySelector(".wind"),
      breath: root.querySelector(".wind i"),
      reel: root.querySelector(".reel"),
      keys: document.querySelector("#ui .keys"),
      pads: ["jump", "dive", "shove"].map((k) =>
        document.querySelector("#ui .t-" + k),
      ),
    };
    this.mode = null;
  }
  // The slow motion between a goal and the restart.
  showing(tick) {
    return (
      !!this.group &&
      this.state?.phase === PHASE.GOAL &&
      tick > this.goalAt + CHEER &&
      tick < this.state.until - 4 &&
      this.reel() !== null
    );
  }
  // Which moment of the recording belongs on screen now.
  reel() {
    if (!this.filmed) return null;
    const k = (this.clock - this.goalAt - CHEER) / (PAUSE - CHEER);
    return lerp(this.goalAt - BEFORE, this.goalAt + AFTER, clamp(k));
  }
  // net: the state of play; bodies: [{id, slot, name, person, st, x, z, me}].
  update(dt, { net, tick, bodies, input, audio, fx, camera, banner }) {
    if (!this.group) return;
    this.clock = tick;
    const now = Math.floor(tick);
    if (net.kicked) this.predict(net.kicked, bodies, audio);
    net.kicked = null;
    if (net.game && net.game !== this.seen) {
      this.seen = net.game;
      const s = readMatch(net.game);
      if (s.phase === PHASE.GOAL && this.state?.phase !== PHASE.GOAL)
        this.scored(s, bodies, { audio, fx, banner, me: net.me });
      if (s.phase === PHASE.PLAY && this.phase === PHASE.KICKOFF)
        audio.play("whistle", 0.4);
      if (
        s.phase === PHASE.OVER &&
        this.phase !== PHASE.OVER &&
        this.phase !== null
      )
        this.ended(s, { audio, banner, me: net.me });
      if (s.golden && !this.golden && s.phase === PHASE.PLAY) {
        banner("GOLDEN GOAL", "The next one wins it", 2600);
        audio.play("horn", 0.45);
      }
      this.golden = s.golden;
      this.phase = s.phase;
      this.state = s;
      this.marks();
      if (!this.guess || net.gameAt > this.guess.tick) {
        this.guess = null;
        this.track =
          s.owner >= 0
            ? { owner: s.owner, hands: s.hands }
            : { owner: -1, b: { ...s.ball }, tick: net.gameAt };
      }
      this.sounds(s, audio, camera, fx);
    }
    const T = this.track,
      s = this.state;
    if (!T || !s) return;
    const was = { ...this.at };
    let speed = 0;
    if (T.owner >= 0) {
      const o = bodies.find((b) => b.slot === T.owner);
      if (o) {
        carried(
          { x: o.x, z: o.z, yaw: o.person?.yaw ?? o.st.yaw },
          T.hands,
          this.at,
        );
        // Touched on, stride by stride.
        const run = hypot(o.st.vx, o.st.vz);
        if (!T.hands && run > 1.5) {
          const k =
            0.13 * abs(sin((o.person?.phase ?? 0) * PI * 2)) * min(1, run / 6);
          this.at.x += sin(o.person?.yaw ?? o.st.yaw) * k;
          this.at.z += cos(o.person?.yaw ?? o.st.yaw) * k;
        }
        if (T.hands) this.at.y += o.st.y - this.floor;
      }
    } else {
      for (let n = 0; T.tick < now && n < 40; n++) {
        T.tick++;
        // Do not guess through somebody who is about to have it.
        if (
          !T.stop &&
          T.b.y < 1 &&
          hypot(T.b.vx, T.b.vz) < 14 &&
          now - (this.guess?.tick ?? s.hitAt) > 18 &&
          bodies.some((o) => hypot(o.x - T.b.x, o.z - T.b.z) < 0.5)
        )
          T.stop = true;
        if (!T.stop) fly(T.b);
      }
      const k = (tick - now) * DT * (T.stop ? 0 : 1);
      this.at.x = T.b.x + T.b.vx * k;
      this.at.y = max(RADIUS, T.b.y + T.b.vy * k);
      this.at.z = T.b.z + T.b.vz * k;
      speed = hypot(T.b.vx, T.b.vz);
    }
    // Whatever changes about the truth is blended in over a few frames.
    if (this.last !== T) {
      if (this.last) {
        const e = this.err;
        e.x = was.x + this.shift.x - this.at.x;
        e.y = was.y + this.shift.y - this.at.y;
        e.z = was.z + this.shift.z - this.at.z;
        if (hypot(e.x, e.z) > 6) e.x = e.y = e.z = 0;
      }
      this.last = T;
    }
    const k = exp(-dt * 13);
    for (const a of ["x", "y", "z"]) this.err[a] *= k;
    this.shift = { ...this.err };
    const x = this.at.x + this.err.x,
      y = max(RADIUS, this.at.y + this.err.y),
      z = this.at.z + this.err.z;
    this.show(x, y, z, dt, speed);
    this.markers(bodies, input, dt);
    this.record(tick, x, y, z, bodies);
    this.meters(net, input, camera);
  }
  predict({ tick, p, input, kind }, bodies, audio) {
    const all = bodies
        .filter((b) => !(b.st.down > 0))
        .map((b) => ({
          slot: b.slot,
          x: b.x,
          z: b.z,
          vx: b.st.vx,
          vz: b.st.vz,
        })),
      v =
        kind === "shot"
          ? shotOf(p, input, p.shot / FULL)
          : passOf(
              p,
              input,
              receiver(p, input, all, kind === "lob"),
              kind === "lob",
            );
    this.guess = { tick };
    this.track = { owner: -1, b: { ...carried(p, false), ...v }, tick };
    const me = bodies.find((b) => b.me);
    if (me?.person) me.person.kickT = 0.34;
    audio.play(
      "kick",
      kind === "shot" ? 1 : 0.6,
      kind === "shot" ? 0.95 : 1.15,
    );
  }
  // Sounds a little nearer than the camera really is.
  near(camera) {
    V.set(this.at.x, this.floor + this.at.y, this.at.z).sub(camera.position);
    const d = V.length();
    return V.multiplyScalar(min(1, 5 / d)).add(camera.position);
  }
  sounds(s, audio, camera) {
    if (s.hitAt === this.heard) return;
    this.heard = s.hitAt;
    if (!this.warned) return void (this.warned = true);
    const at = this.near(camera),
      mine = this.guess && abs(s.hitAt - this.guess.tick) < 25;
    if (s.hit === HIT.SHOT || s.hit === HIT.PASS) {
      const p = this.kicker;
      if (mine) return;
      if (p) p.kickT = 0.34;
      audio.play(
        "kick",
        s.hit === HIT.SHOT ? 1.4 : 0.8,
        s.hit === HIT.SHOT ? 0.95 : 1.15,
        at,
      );
    } else if (s.hit === HIT.POST) {
      audio.play("post", 1.6, 1, at);
      audio.play("crowd_ooh", 0.7);
      this.shake = 0.25;
    } else if (s.hit === HIT.SAVE) {
      audio.play("thud", 1.6, 1.1, at);
      audio.play("applause", 0.25);
    } else if (s.hit === HIT.BOARD) audio.play("wood02", 1, 0.8, at);
    else if (s.hit === HIT.HEAD) audio.play("kick", 0.9, 1.35, at);
    else if (s.hit === HIT.TACKLE) audio.any(["hit01", "hit02"], 0.9, 1, at);
    else if (s.hit === HIT.NET) audio.play("net", 1.4, 1, at);
  }
  scored(s, bodies, { audio, fx, banner }) {
    // The view runs ahead of the server; the goal belongs on its clock.
    this.goalAt = s.until - PAUSE;
    const team = s.score[0] > (this.state?.score[0] ?? 0) ? 0 : 1,
      who = bodies.find((b) => b.slot === s.scorer),
      help = bodies.find((b) => b.slot === s.helper),
      own = s.scorer < 0,
      name = (b) => b.name.replace(/[<>&]/g, "");
    banner(
      "GOAL!",
      own
        ? `Own goal · ${TEAMS[team].name}`
        : `${who ? name(who) : TEAMS[team].name}${help ? `, set up by ${name(help)}` : ""}`,
      2000,
    );
    audio.play("horn", 0.5);
    audio.play("applause", 0.9);
    audio.play("net", 1);
    this.shake = 0.35;
    const x = toward(team) * (LONG - 1);
    if (!this.calm)
      for (const z of [-4, 4]) fx.confetti(x, this.floor + 3, z, 70);
    for (const b of bodies)
      b.person?.play(
        b.slot === s.scorer && !own
          ? b.dance || "cheer"
          : teamOf(b.slot) === team
            ? "cheer"
            : "sad",
      );
    this.bulge(team);
  }
  bulge(team) {
    const b = this.at;
    uBulge.value.set(
      toward(team) * (LONG + 1.2),
      clamp(b.y, 0.3, 1.6),
      clamp(b.z, -GOAL.half + 0.4, GOAL.half - 0.4),
      0.55,
    );
  }
  ended(s, { audio, banner, me }) {
    audio.play("fulltime", 0.5);
    const team = me ? teamOf(me.slot) : null;
    banner(
      s.winner < 0
        ? "A DRAW"
        : team === null
          ? `${TEAMS[s.winner].name.toUpperCase()} WIN`
          : team === s.winner
            ? "YOU WIN!"
            : "FULL TIME",
      `${TEAMS[0].name} ${s.score[0]} – ${s.score[1]} ${TEAMS[1].name}`,
      2600,
    );
  }
  marks() {
    const { score } = this.state;
    this.dom?.score.forEach((el, i) => {
      if (el.textContent === String(score[i])) return;
      el.textContent = score[i];
      el.parentNode.classList.remove("up");
      void el.offsetWidth;
      if (score[i]) el.parentNode.classList.add("up");
    });
  }
  // The ball itself: it rolls the way it goes.
  show(x, y, z, dt, speed = 0) {
    const o = this.ball,
      dx = x - o.position.x,
      dz = z - o.position.z,
      d = hypot(dx, dz);
    if (d > 1e-4 && d < 3) {
      V.set(dz / d, 0, -dx / d);
      o.quaternion.premultiply(Q.setFromAxisAngle(V, d / RADIUS));
    }
    const fast = speed > 15 && !this.calm;
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const t = this.trail[i];
      if (i) t.position.copy(this.trail[i - 1].position);
      else t.position.copy(o.position);
      t.visible = fast && t.position.distanceTo(o.position) < 5;
      t.scale.setScalar(0.95 - i * 0.09);
    }
    o.position.set(x, this.floor + y + RADIUS * 0.12, z);
    this.shade.position.set(x, this.floor + 0.02, z);
    this.shade.scale.setScalar(1 + y * 0.35);
    this.shade.material.opacity = 0.42 / (1 + y * 0.9);
    uBulge.value.w = damp(uBulge.value.w, 0, 2.4, dt);
  }
  markers(bodies, input, dt) {
    const me = bodies.find((b) => b.me),
      T = this.track,
      up = this.floor + 0.03,
      put = (o, b) => {
        o.visible = !!b;
        if (b) o.position.set(b.x, up, b.z);
      };
    put(this.mine, me);
    this.arrow.visible = !!me;
    this.beat = (this.beat || 0) + dt;
    if (me) {
      this.arrow.position.set(
        me.x,
        me.st.y + 2.2 + (this.calm ? 0 : sin(this.beat * 4) * 0.05),
        me.z,
      );
      this.arrow.rotation.y = this.beat * 1.5;
    }
    const has = me && T.owner === me.slot,
      o = T.owner >= 0 && !has ? bodies.find((b) => b.slot === T.owner) : null;
    put(this.carrier, o);
    if (o)
      this.carrier.material.color
        .set(TEAMS[teamOf(o.slot)].hex)
        .offsetHSL(0, 0, 0.15);
    this.kicker =
      (T.owner >= 0 && bodies.find((b) => b.slot === T.owner)?.person) ||
      this.kicker;
    // Who a pass would go to.
    let to = null;
    if (has) {
      const all = bodies.map((b) => ({
        slot: b.slot,
        x: b.x,
        z: b.z,
        vx: b.st.vx,
        vz: b.st.vz,
        b,
      }));
      to = receiver(
        { slot: me.slot, x: me.x, z: me.z, yaw: me.st.yaw },
        input.steer || {},
        all,
      )?.b;
    }
    put(this.mate, to);
  }
  meters(net, input, camera) {
    const { dom } = this,
      me = net.me;
    if (!dom) return;
    const power = me?.charge > 4 ? me.charge / FULL : 0;
    dom.power.classList.toggle("on", power > 0 && !!me.ball);
    if (power) {
      dom.fill.style.transform = `scaleX(${power.toFixed(3)})`;
      dom.fill.classList.toggle("hot", power > 0.9);
    }
    const wind = me ? (me.wind ?? 1) : 1;
    dom.wind.classList.toggle("on", wind < 0.99);
    dom.wind.classList.toggle("low", !!me?.tired);
    dom.breath.style.transform = `scaleX(${wind.toFixed(3)})`;
    if (me && (power || wind < 0.99)) {
      const b = this.mine.position;
      V.set(b.x, this.floor, b.z).project(camera);
      const x = ((V.x + 1) / 2) * dom.root.clientWidth,
        y = ((1 - V.y) / 2) * dom.root.clientHeight + 14;
      for (const e of [dom.power, dom.wind])
        e.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    }
    // What the buttons do right now.
    const own = this.track?.owner,
      mode = me?.ball
        ? "ball"
        : me && own >= 0 && teamOf(own) === teamOf(me.slot)
          ? "ours"
          : "free";
    if (mode === this.mode) return;
    this.mode = mode;
    const [a, b, c] =
      mode === "ball"
        ? ["Shoot", "Lob", "Pass"]
        : ["Jump", "Dive", mode === "ours" ? "Call" : "Shove"];
    [a, b, c].forEach((t, i) => dom.pads[i] && (dom.pads[i].textContent = t));
    if (dom.keys)
      dom.keys.innerHTML =
        "<kbd>WASD</kbd> run <kbd>Shift</kbd> sprint " +
        (mode === "ball"
          ? "<kbd>Space</kbd> shoot, hold for power <kbd>F</kbd> pass <kbd>Q</kbd> lob"
          : `<kbd>Space</kbd> jump <kbd>Q</kbd> dive in <kbd>F</kbd> ${mode === "ours" ? "ask for the ball" : "shove"}`);
  }

  // Replay ----------------------------------------------------------------------
  record(tick, x, y, z, bodies) {
    const size = 5 + SEATS * WIDTH;
    let o = (this.filmed % FRAMES) * size;
    const F = this.film;
    // Relative to the start, so that single precision lasts.
    F[o] = tick;
    F[o + 1] = x;
    F[o + 2] = y;
    F[o + 3] = z;
    F[o + 4] = min(SEATS, bodies.length);
    o += 5;
    for (const { id, st, x, z } of bodies.slice(0, SEATS)) {
      F[o] = id;
      F[o + 1] = x;
      F[o + 2] = st.y;
      F[o + 3] = z;
      F[o + 4] = st.yaw;
      F[o + 5] = st.vx;
      F[o + 6] = st.vy;
      F[o + 7] = st.vz;
      F[o + 8] = st.ground ? 1 : 0;
      F[o + 9] = st.stun > 0 ? 1 : 0;
      F[o + 10] = st.dive > 0 ? 1 : 0;
      o += WIDTH;
    }
    this.filmed++;
  }
  // Draws the recorded moment through draw(id, state, seconds).
  play(dt, tick, draw) {
    this.clock = tick;
    this.filming = true;
    const at = this.reel(),
      size = 5 + SEATS * WIDTH,
      F = this.film,
      from = max(0, this.filmed - FRAMES);
    let i = this.filmed - 1;
    while (i > from && F[(i % FRAMES) * size] > at) i--;
    const a = (i % FRAMES) * size,
      b = (min(this.filmed - 1, i + 1) % FRAMES) * size,
      k = b === a ? 0 : clamp((at - F[a]) / (F[b] - F[a] || 1)),
      slow = dt * ((BEFORE + AFTER) / (PAUSE - CHEER)),
      mix = (n) => lerp(F[a + n], F[b + n], k);
    for (let j = 0; j < F[a + 4]; j++) {
      const p = a + 5 + j * WIDTH,
        q = b + 5 + j * WIDTH,
        same =
          F[p] === F[q] && hypot(F[p + 1] - F[q + 1], F[p + 3] - F[q + 3]) < 2,
        m = (n) => (same ? lerp(F[p + n], F[q + n], k) : F[p + n]);
      draw(
        F[p],
        {
          x: m(1),
          y: m(2),
          z: m(3),
          yaw: F[p + 4],
          vx: m(5),
          vy: m(6),
          vz: m(7),
          ground: F[p + 8],
          stun: F[p + 9],
          dive: F[p + 10],
        },
        slow,
      );
    }
    const x = mix(1),
      y = mix(2),
      z = mix(3),
      deep = abs(x) > LONG + 0.9;
    this.show(x, y, z, slow, 0);
    if (deep && !this.rippled) {
      this.rippled = true;
      this.bulge(x > 0 ? 0 : 1);
    }
    for (const o of [this.mine, this.arrow, this.mate, this.carrier])
      o.visible = false;
    this.dom?.power.classList.remove("on");
    this.dom?.wind.classList.remove("on");
    this.dom?.reel.classList.add("on");
    this.aim = {
      x,
      y,
      z,
      k: clamp((at - this.goalAt + BEFORE) / (BEFORE + AFTER)),
    };
  }

  // Camera ----------------------------------------------------------------------
  camera(camera, dt, me) {
    const wide = camera.aspect,
      tall = wide < 1;
    let px, py, pz, tx, ty, tz, fov;
    if (this.filming) {
      // Low and beside the goal, turning with the ball.
      const { x, y, z, k } = this.aim,
        s = sign(this.state.score && x) || 1,
        // Always from the open side, with the crowd behind the goal.
        q = 1;
      px = s * (LONG - 5.2 + k * 1.6);
      py = 1.5 + 0.5 * k;
      pz = q * (6.6 - k * 1.1);
      tx = lerp(x, s * LONG, 0.35);
      ty = max(0.6, y * 0.7);
      tz = z * 0.8;
      fov = tall ? 72 : 46;
      camera.position.set(px, this.floor + py, pz);
      V.set(tx, this.floor + ty, tz);
      if (!this.aimed) this.aimed = V.clone();
      this.aimed.lerp(V, 1 - exp(-9 * dt));
      camera.lookAt(this.aimed);
      this.cam = null;
    } else {
      this.aimed = null;
      this.rippled = false;
      this.dom?.reel.classList.remove("on");
      const b = this.ball.position,
        fx = me ? lerp(b.x, me.x, 0.38) : b.x,
        fz = me ? lerp(b.z, me.z, 0.4) : b.z,
        // Step back when the ball and the player are far apart.
        apart = me ? abs(b.x - me.x) : 0,
        back = tall
          ? 19 + max(0, apart - 7) * 0.5
          : clamp(18.5 + max(0, apart - 14) * 0.7, 18.5, 27) *
            clamp(1.5 / wide, 0.85, 1.3);
      const want = {
        x: clamp(fx, -LONG + 6, LONG - 6),
        z: clamp(fz, -WIDE, WIDE) * 0.55,
        back,
      };
      const c = (this.cam ||= { ...want });
      if (abs(c.x - want.x) > 26) Object.assign(c, want);
      c.x = damp(c.x, want.x, 4.5, dt);
      c.z = damp(c.z, want.z, 4, dt);
      c.back = damp(c.back, want.back, 2, dt);
      fov = tall ? 58 : wide > 1.9 ? 35 : 40;
      const s = this.calm ? 0 : this.shake * this.shake * 0.8;
      camera.position.set(
        c.x * 0.94 + (Math.random() - 0.5) * s,
        this.floor + c.back * 0.53 + (Math.random() - 0.5) * s,
        c.z + c.back,
      );
      V.set(c.x, this.floor + 0.6, c.z - 0.8);
      camera.lookAt(V);
    }
    this.filming = false;
    this.shake = max(0, this.shake - dt);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }
  // Along the pitch before the start, k from 0 to 1.
  flight(camera, k) {
    const a = lerp(-1.15, 0, k),
      d = lerp(27, 21, k);
    camera.position.set(
      sin(a) * d * 0.92,
      this.floor + lerp(3.4, 10.5, k),
      cos(a) * d * 0.92,
    );
    camera.lookAt(V.set(lerp(6, 0, k), this.floor + lerp(1.4, 0.4, k), -1));
    this.cam = null;
  }
  dispose() {
    if (!this.group) return;
    this.scene.remove(this.group);
    for (const o of this.owned) o.dispose();
    this.group = null;
    this.state = this.track = this.dom = this.kicker = null;
  }
}
