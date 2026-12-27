// The games without a finish line, on this player's screen: the trigger, what
// the server reports, the words at the top, and the camera of the stall.
import * as THREE from "three";
import { ArcadeView, COLOURS, RIDE, picture } from "./arcadeview.js";
import { TICK } from "../shared/sim.js";
import { FULL, RELOAD } from "../shared/rumble.js";
import { LOADED, aim } from "../shared/gallery.js";
import { turnAt } from "../shared/memory.js";
import { TEAMS } from "../shared/catalog.js";
import { app, member } from "./app.js";
import { $, nth } from "./ui/kit.js";
import { banner, say } from "./ui/hud.js";
import { nameOf } from "./ui/results.js";
const D = new THREE.Vector3();
const label = (el, text) =>
  el && el.textContent !== text && (el.textContent = text);
// How many of those who began the night are still in it.
export function burning() {
  const { net, lobby } = app;
  return lobby.members.filter(
    (m) =>
      !m.gone && !(m.id === net.id ? net.me : net.ghosts.get(m.id)?.p)?.out,
  ).length;
}
export class Arcade {
  // stage: {scene, camera, net, input, audio, fx, cam, commentary}
  constructor(stage) {
    Object.assign(this, stage);
    this.view = new ArcadeView(stage.scene);
    const { net } = stage,
      S = net.socket,
      on = (event, fn) =>
        S.on(event, (d) => this.course && !app.results && fn(d));
    on("fire", (d) => this.fired(d));
    on("soak", (d) => this.soaked(d));
    on("kursi", (d) => this.called(d));
    on("splat", (d) => this.splashed(d));
    // Paint may arrive while the round still loads.
    S.on("paint", (list) => {
      if (!this.view.floor) return this.early.push(...list);
      for (let i = 0; i < list.length; i += 2)
        this.view.daub(...list.slice(i, i + 2));
    });
    this.early = [];
  }
  static has(course) {
    return !!(
      course?.rumble ||
      course?.quiz ||
      course?.tops ||
      course?.stools ||
      ["gallery", "paint"].includes(course?.type)
    );
  }
  expect() {
    this.early = [];
  }
  clear() {
    this.view.clear();
    this.course = null;
  }
  build(course, tier, round) {
    if (!Arcade.has(course)) return;
    this.course = course;
    this.view.teams = !!round.teams;
    this.view.build(course, tier, round);
    if (round.mode === "mela")
      this.view.lanterns(course, app.lobby.members.length);
    for (let i = 0; i < this.early.length; i += 2)
      this.view.daub(this.early[i], this.early[i + 1]);
    this.early = [];
    this.next = 0;
    this.row = this.points = 0;
    this.turn = this.said = null;
    this.aims = new Map();
    // The floor matters more than the view.
    if (course.quiz) this.input.pitch = 0.62;
    if (course.type === "paint") this.input.pitch = 0.55;
    if (course.tops || course.stools) this.input.pitch = 0.5;
    this.faced = course.type === "gallery";
    if (course.type === "gallery")
      ((this.input.pitch = 0.16), (this.input.yaw = Math.PI));
  }
  at(id) {
    const { net } = this;
    return id === net.id ? net.me : net.ghosts.get(id)?.p;
  }
  // Holding the trigger fires as often as it loads.
  trigger(tick) {
    const { net, input, camera, audio } = this;
    if (!input.firing || tick <= 0 || tick < this.next || app.results) return;
    if (!net.me || net.me.out) return;
    if (this.course.rumble) {
      this.next = tick + RELOAD + 1;
      this.aims.set(net.id, input.yaw);
      return net.socket.emit("fire", { yaw: +input.yaw.toFixed(3) });
    }
    if (this.course.type !== "gallery") return;
    this.next = tick + LOADED;
    camera.getWorldDirection(D);
    const from = camera.position.toArray(),
      way = D.toArray(),
      // It bursts here at once; the server has the last word on the points.
      hit = aim(this.course, this.view.gone, from, way, tick / TICK);
    net.socket.emit("fire", {
      shot: [...from, ...way, tick].map((v) => +v.toFixed(3)),
    });
    audio.any(["woosh1", "woosh2"], 0.5, 1.6);
    input.rumble(0.25, 60);
    $("#aim")?.animate?.([{ scale: 1.5 }, { scale: 1 }], 140);
    if (hit) this.burst(hit);
    else this.trail(from, way);
  }
  trail(from, way, far = 14) {
    for (let i = 3; i < far; i += 1.2)
      this.fx.burst(
        {
          x: from[0] + way[0] * i,
          y: from[1] + way[1] * i - 0.12,
          z: from[2] + way[2] * i,
        },
        1,
        0xbfeaff,
        0.6,
      );
  }
  burst(q) {
    this.view.gone.add(q.id);
    this.fx.burst(
      q,
      q.kind === 1 ? 26 : 16,
      q.kind === 2 ? 0xff5a2a : q.kind ? 0xffd24a : COLOURS[(q.id >> 3) % 10],
      q.kind === 2 ? 8 : 5,
    );
    this.audio.any(
      q.kind === 2 ? ["slam02"] : ["hit01", "hit02"],
      0.7,
      q.kind === 1 ? 1.5 : 1.15,
    );
    if (q.kind === 1) this.audio.play("coin", 0.5, 1.2);
  }
  fired(d) {
    const { net, audio } = this,
      p = this.at(d.id),
      own = d.id === net.id;
    if (!p) return;
    if (this.course.rumble) {
      this.aims.set(d.id, d.yaw);
      this.view.jet(d);
      return audio.any(["woosh1", "woosh2"], own ? 0.7 : 0.35, 0.75, p);
    }
    if (this.course.type !== "gallery") return;
    p.yaw = Math.atan2(d.way[0], d.way[2]);
    if (d.target) {
      const q = this.view.pop(d.target, net.tick);
      if (q && !own) {
        this.trail(
          [p.x, p.y + 1.5, p.z],
          D.set(q.x - p.x, q.y - p.y - 1.5, q.z - p.z)
            .normalize()
            .toArray(),
          6,
        );
        this.fx.burst(q, 8, 0xffffff, 4);
      }
    }
    if (!own) return;
    if (d.target && d.kind === 2) banner("OUCH!", "Bombs cost two", 800);
    else if (d.row && d.row % 5 === 0)
      banner(`${d.row} IN A ROW`, "Each worth one more", 900);
    else if (d.kind === 1) banner(`+${d.points}`, "", 600);
  }
  soaked(d) {
    const { net, audio, fx, cam, input, commentary } = this;
    if (d.last) {
      audio.play("horn", 0.4, 1.2);
      return banner("LAST DROP!", "One more crack and any pot is gone", 1900);
    }
    const p = this.at(d.to),
      own = d.to === net.id,
      mine = d.from === net.id;
    if (!p) return;
    const at = { x: p.x, y: p.y + 1.4, z: p.z };
    if (d.ram !== undefined) {
      audio.any(["slam01", "slam02"], own || mine ? 0.9 : 0.4, 1, p);
      fx.dust(p, 8);
      if (own) ((cam.shake = 0.5), input.rumble(0.8, 240));
      return;
    }
    this.view.stop(p.x, p.z);
    fx.burst(at, d.hp < 0 ? 10 : 30, 0xbdeaff, d.hp < 0 ? 4 : 7);
    audio.any(["splash1", "splash2"], own || mine ? 0.6 : 0.25, 1.5, p);
    if (d.hp < 0) {
      if (mine && performance.now() > (this.hint || 0)) {
        this.hint = performance.now() + 9000;
        banner("BLOCKED", "Aim at the pot: from behind or the side", 1300);
      }
      return;
    }
    audio.any(["hit01", "hit02"], own || mine ? 0.8 : 0.3, 0.7, p);
    if (own) ((cam.shake = 0.6), input.rumble(0.7, 260));
    if (d.hp > 0) {
      if (own) banner("CRACK!", d.hp === 1 ? "One left" : `${d.hp} left`, 900);
      else if (mine) banner("HIT!", "", 600);
      return;
    }
    fx.burst(at, 40, 0xd0763f, 8);
    audio.play("slam03", 0.8, 1.1, p);
    audio.play("crowd_ooh", 0.4);
    say(`${nameOf(d.from)} smashed the pot of ${nameOf(d.to)}`);
    if (mine) banner("SMASHED!", member(d.to)?.name || "", 1300);
    if (own || mine) commentary.say("boom");
  }
  // Kursi: what the server says about the stools.
  called(d) {
    const { net, audio, input } = this;
    if (d.stop) {
      audio.play("gong", 0.45, 1.5);
      input.rumble(0.4, 120);
      if (!net.me?.out)
        banner("GRAB A STOOL!", d.stop === 1 ? "Only one" : "", 1000);
    } else if (d.seat !== undefined) {
      const own = d.seat === net.id;
      audio.any(["wood01", "wood02"], own ? 0.9 : 0.35, 1.1, this.at(d.seat));
      if (own) banner("SAFE!", "", 800);
    } else if (d.end) {
      audio.play("crowd_ooh", 0.5);
      if (d.end.length) say(`No stool for ${d.end.map(nameOf).join(" and ")}`);
    }
  }
  chairs(tick, g, sub) {
    const { net, view, audio } = this,
      [phase = 0, at = 0, ...rest] = g,
      list = [];
    for (let i = 0; i < rest.length; i += 3) list.push(rest.slice(i, i + 3));
    const free = view.seats(list, Math.max(0, tick - at) / TICK);
    audio.pause(phase !== 0 && net.tick > 0 && !app.results);
    if (app.results) return;
    label(
      sub,
      net.tick < 0
        ? "Listen to the music"
        : phase === 0
          ? "Keep moving…"
          : phase === 1
            ? net.me?.sit
              ? "You have one"
              : `${free} free`
            : "",
    );
    sub?.classList.toggle("low", phase === 1 && !net.me?.sit);
  }
  splashed({ id, x, z }) {
    const own = id === this.net.id,
      m = member(id),
      c = this.view.hue(app.round.teams ? m?.team : m?.slot),
      p = { x, y: this.course.topY + 0.5, z };
    this.fx.burst(p, 44, c ?? 0xffffff, 8);
    this.audio.any(["splash1", "splash2"], own ? 0.8 : 0.35, 1.3, p);
    if (own) (banner("SPLAT!", "", 700), this.input.rumble(0.5, 160));
  }
  // The driver stands in the rickshaw and looks where they aim.
  pose(st, pos, id) {
    if (!this.course) return null;
    if (this.course.rumble) {
      const own = id === this.net.id && !app.results;
      return {
        st: {
          ...st,
          vx: 0,
          vz: 0,
          gx: 0,
          gz: 0,
          dive: 0,
          stun: 0,
          yaw: own ? this.input.yaw : (this.aims.get(id) ?? st.yaw),
        },
        pos: { ...pos, y: pos.y + RIDE },
      };
    }
    if (this.course.type === "gallery" && id === this.net.id)
      return { st: { ...st, yaw: this.input.yaw }, pos };
    return null;
  }
  // bodies: [{id, st, x, y, z}] of everybody in the round.
  update(dt, tick, bodies) {
    const { course, net, view, fx } = this;
    if (!course) return;
    // Everybody starts with the middle in front of them.
    if (!this.faced && net.me) {
      this.faced = true;
      this.input.yaw = Math.atan2(-net.me.x, -net.me.z);
    }
    this.trigger(tick);
    if (view.lamps) view.glow(burning(), fx);
    const g = net.game || [],
      by = new Map(),
      me = member(net.id),
      place = $("#place"),
      sub = $("#sub");
    if (course.rumble) {
      for (let i = 0; i < g.length; i += 2) by.set(g[i], g[i + 1]);
      const cars = bodies
        .filter((b) => !b.st.out)
        .map((b) => {
          const m = member(b.id);
          return {
            ...b,
            slot: m?.slot,
            yaw: b.st.yaw,
            tint:
              app.round.teams && m?.team != null
                ? (TEAMS[m.team].hex ?? COLOURS[m.team])
                : COLOURS[(m?.slot ?? 0) % 12],
            aim:
              b.id === net.id && !app.results
                ? this.input.yaw
                : (this.aims.get(b.id) ?? b.st.yaw),
          };
        });
      view.ride(dt, cars, by, fx);
      const left = by.get(me?.slot);
      if (sub && !app.results)
        label(
          sub,
          net.tick < 0
            ? "Crack their pots, guard yours"
            : net.me && !net.me.out
              ? "●".repeat(left ?? FULL) + "○".repeat(FULL - (left ?? FULL))
              : "",
        );
      sub?.classList.toggle("low", left === 1 && !net.me?.out);
    } else if (course.type === "gallery") {
      view.drift(Math.max(0, tick));
      for (let i = 0; i < g.length; i += 2) by.set(g[i], g[i + 1]);
      if (app.results) return;
      this.standing(place, by, me?.slot, "");
      label(
        sub,
        net.tick < 0
          ? "Stars pay triple. Leave the bombs alone"
          : this.leader(by, (slot) => (m) => m.slot === slot),
      );
    } else if (course.quiz) this.remember(tick, sub);
    else if (course.tops) view.whirl(net.world, Math.max(0, tick));
    else if (course.stools) this.chairs(tick, g, sub);
    else {
      view.buckets(g);
      if (app.results) return;
      const n = view.tally();
      const own = app.round.teams ? me?.team : me?.slot;
      if (me?.slot >= 0 && !n.has(own)) n.set(own, 0);
      const mine = n.get(own);
      this.standing(
        place,
        n,
        own,
        mine === 1 ? " tile" : " tiles",
        view.hue(own),
      );
      label(
        sub,
        net.tick < 0
          ? "Paint as much as you can"
          : this.leader(
              n,
              (c) => (m) => (app.round.teams ? m.team : m.slot) === c,
            ),
      );
    }
  }
  standing(el, by, own, unit, hue) {
    if (!el) return;
    const all = [...by.values()].sort((a, b) => b - a),
      mine = by.get(own),
      html =
        mine === undefined
          ? "Watching"
          : `<b${hue === undefined ? "" : ` style="color:#${hue.toString(16).padStart(6, "0")}"`}>${mine}</b>${unit} · ${nth(all.indexOf(mine) + 1)}`;
    if (this.shown !== html) el.innerHTML = this.shown = html;
  }
  leader(by, who) {
    const [k, n] = [...by].reduce((a, b) => (b[1] > a[1] ? b : a), [-1, 0]);
    if (!n) return "";
    if (app.round.teams && this.course.type === "paint")
      return `${TEAMS[k].name} leads with ${n}`;
    const m = app.lobby.members.find(who(k));
    return !m ? "" : m.id === this.net.id ? "You lead!" : `${m.name}: ${n}`;
  }
  remember(tick, sub) {
    const { view, net, audio } = this,
      now = view.lights(net.world, Math.max(0, tick)),
      key = `${now.k}${now.part}`;
    if (app.results || !sub) return;
    if (this.turn !== key) {
      this.turn = key;
      const sign = `<img class="sign" src="${picture(now.q.ask)}" alt="">`;
      sub.innerHTML =
        now.part === "call" || now.part === "drop"
          ? `Stand on ${sign}`
          : now.part === "show"
            ? "Remember!"
            : "";
      if (now.part === "show")
        (banner("LOOK!", "", 700), audio.play("bell", 0.5, 1.2));
      if (now.part === "call") {
        banner(sign, "Where was it?", 1700);
        audio.play("gong", 0.35, 1.4);
      }
      if (now.part === "drop") audio.play("slam03", 0.6, 0.8);
    }
    const left = Math.ceil(now.q.drop - tick / TICK);
    if (now.part === "call" && left <= 3 && this.said !== key + left) {
      this.said = key + left;
      audio.play("click", 0.7, 1 + (3 - left) * 0.2);
    }
  }
  // Over the shoulder, at the stall. -> did this game place the camera?
  shoot(p, dt) {
    if (this.course?.type !== "gallery") return false;
    const { camera, input, cam } = this;
    input.yaw = Math.PI + Math.max(-1.05, Math.min(1.05, input.yaw - Math.PI));
    input.pitch = Math.max(-0.45, Math.min(0.5, input.pitch));
    const up = 0.2 - input.pitch,
      c = Math.cos(up);
    D.set(Math.sin(input.yaw) * c, Math.sin(up), Math.cos(input.yaw) * c);
    camera.position
      .set(p.x, p.y + 2.05, p.z)
      .addScaledVector(D, -2.1)
      .add({
        x: -Math.cos(input.yaw) * 0.75,
        y: 0,
        z: Math.sin(input.yaw) * 0.75,
      });
    camera.lookAt(
      camera.position.x + D.x,
      camera.position.y + D.y,
      camera.position.z + D.z,
    );
    const fov = camera.aspect < 1 ? 74 : 58;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    cam.t.set(p.x, p.y, p.z);
    cam.snap = true;
    return true;
  }
  turnAt(tick) {
    return turnAt(this.course.quiz, tick / TICK);
  }
}
