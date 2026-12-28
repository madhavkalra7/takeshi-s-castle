import * as THREE from "three";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow/latin-700.css";
import "./style.css";
import { buildCourse, courseInfo } from "../shared/courses.js";
import { BOONS, BOON_TIME, EV, TICK } from "../shared/sim.js";
import { readState } from "../shared/tug.js";
import { TEAMS } from "../shared/catalog.js";
import { TIERS, ORDER, detect, rateFor, refresh } from "./quality.js";
import { lift, opened, raise, rolling } from "./ui/intro.js";
import { Environment, uTime, uHype } from "./world.js";
import { CourseMesh } from "./coursemesh.js";
import { Weather } from "./weather.js";
import { Person } from "./people.js";
import { makeEgg } from "./egg.js";
import { TugView } from "./tugview.js";
import { FootballView } from "./footballview.js";
import { Arcade } from "./arcade.js";
import { Recorder, Replay } from "./replay.js";
import { Podium, podiumSpot } from "./podium.js";
import { Fx } from "./fx.js";
import { BOON, GiftView } from "./gifts.js";
import { BombView } from "./bombview.js";
import { CrownView } from "./crownview.js";
import { BossView } from "./bossview.js";
import { DuoView } from "./duoview.js";
import { advice } from "./advice.js";
import { WindView } from "./windview.js";
import { StageView } from "./stageview.js";
import { Scenes } from "./scenes.js";
import { BREATH } from "../shared/kabaddi.js";
import { WARN, music } from "../shared/statue.js";
import { GOAL_TIME } from "../shared/crown.js";
import { NAMES, Trial, medal } from "./trial.js";
import { pwa } from "./pwa.js";
import { createRenderer, applyShadows } from "./renderer.js";
import { SOLO, app, member } from "./app.js";
import { tuneFor } from "./tunes.js";
import { Clip, canFilm } from "./clip.js";
import { commentary } from "./commentary.js";
import { count as note, upTo } from "./count.js";
import { register } from "../shared/courses.js";
import { festivalOn } from "../shared/festival.js";
import { dayOf } from "../shared/daily.js";
import { account } from "./account.js";
import { $, clock, closeModal, esc, nth, store, toast } from "./ui/kit.js";
import { banner, hud, placeBanner, say, updateHud } from "./ui/hud.js";
import { bubble, closeTalk, emote, said } from "./ui/talk.js";
import {
  home,
  lobbyUI,
  refreshChip,
  settings,
  soloDialog,
  trialDialog,
} from "./ui/menus.js";
import {
  clearGain,
  nameOf,
  onGain,
  onRanked,
  onVotes,
  placeOf,
  showResults,
  standings,
  updateWait,
  winners,
} from "./ui/results.js";
import { boast, film } from "./ui/share.js";
import { dare, openRace } from "./ui/dare.js";
import {
  befriend,
  callWaiting,
  invited,
  lateInvite,
  openFriends,
} from "./ui/friends.js";
import { openCourse } from "./ui/build.js";
import { openDaily } from "./ui/daily.js";
import { clearRating, onRating, onStarts } from "./ui/ranked.js";
import { openClub } from "./ui/clubs.js";
import { push } from "./push.js";
import { stageView } from "./ui/wardrobe.js";
// After every other sheet: the look of buttons, panels and the menu.
import "./skin.css";
import { lookForUpdate } from "./update.js";

const { audio, input, net, people } = app,
  tags = $("#tags"),
  canvas = $("#view");
audio.hold(true);
opened.then(() => audio.hold(false));
let tier = TIERS[(app.quality = detect())];

let renderer;
try {
  renderer = createRenderer(canvas, tier);
} catch (e) {
  $("#cover").dataset.act = "title";
  $("#cover").innerHTML =
    '<div class="show"><h1>HEADLONG</h1><p>This browser could not start WebGL 2. Turn on hardware acceleration, then reload.</p></div>';
  throw e;
}
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1500);
const env = new Environment(renderer, scene),
  mesh = new CourseMesh(scene),
  weather = new Weather(scene),
  fx = new Fx(scene),
  gifts = new GiftView(scene),
  bombs = new BombView(scene),
  crowns = new CrownView(scene),
  grinder = new BossView(scene),
  plates = new DuoView(scene),
  winds = new WindView(scene),
  scenery = new StageView(scene),
  scenes = new Scenes(scene),
  rope = new TugView(scene),
  foot = new FootballView(scene),
  podium = new Podium(scene),
  recorder = new Recorder();
const view = { w: innerWidth, h: innerHeight };
let composer = null,
  scale = 1;
function resize() {
  // The canvas box is right even while a phone is still rotating or hiding
  // its bars; the window's own numbers can lag behind.
  const w = canvas.clientWidth || innerWidth,
    h = canvas.clientHeight || innerHeight;
  renderer.setPixelRatio(
    Math.min(
      devicePixelRatio,
      w * h < 5e5 ? Math.max(1.4, tier.dpr) : tier.dpr,
    ) * scale,
  );
  renderer.setSize(w, h, false);
  composer?.setPixelRatio(renderer.getPixelRatio());
  composer?.setSize(w, h);
  Object.assign(view, { w, h });
  camera.aspect = w / h;
  lens();
}
// The rope, the replay and the podium each bring their own.
function lens() {
  camera.fov = view.w < view.h ? 78 : 62;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);
addEventListener("resize", resize);
async function applyTier() {
  document.body.classList.toggle("lite", !tier.pbr);
  applyShadows(renderer, env, tier);
  composer = null;
  if (tier.post) {
    const [
      { EffectComposer },
      { RenderPass },
      { UnrealBloomPass },
      { OutputPass },
    ] = await Promise.all([
      import("three/addons/postprocessing/EffectComposer.js"),
      import("three/addons/postprocessing/RenderPass.js"),
      import("three/addons/postprocessing/UnrealBloomPass.js"),
      import("three/addons/postprocessing/OutputPass.js"),
    ]);
    composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(4, 4, {
        type: THREE.HalfFloatType,
        samples: 4,
      }),
    );
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(
      new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.5, 0.92),
    );
    composer.addPass(new OutputPass());
  }
  resize();
}

// State -------------------------------------------------------------------
let building = 0,
  stage = null,
  watching = 0,
  watchNext = 0,
  places = [],
  replay = null,
  // Settles once the podium stands; it is built while the replay runs.
  raised = null,
  // Height of the water around the players; only High Tide moves it.
  sea = 0;
const alone = () => SOLO.includes(app.lobby?.settings.mode);
const trial = (app.trial = new Trial()),
  GHOST = -7;

// The team colour someone wears right now, or null for their own clothes.
const colours = (m) =>
  app.screen === "lobby"
    ? app.lobby.settings.teams
      ? (m.side ?? null)
      : null
    : (m.team ?? null);
// In a time trial the best run so far comes along.
const roster = (list) =>
  app.round?.mode === "trial" && trial.ghost
    ? [
        ...list,
        {
          id: GHOST,
          name: trial.rival?.name || "Your best",
          avatar: trial.rival?.avatar ?? member(net.id)?.avatar ?? app.avatar,
          look: trial.rival?.look || {
            colour: "ice",
            hat: "none",
            dance: "cheer",
          },
        },
      ]
    : list;
function fade(p) {
  p.root.traverse((o) => {
    if (!o.isMesh || o.material.ghostly) return;
    o.material = o.material.clone();
    Object.assign(o.material, {
      ghostly: true,
      transparent: true,
      opacity: 0.38,
    });
    o.castShadow = false;
  });
}
async function setPeople(list) {
  const keep = new Set(list.map((m) => m.id));
  for (const [id, p] of people)
    if (!keep.has(id) || p.avatar !== list.find((m) => m.id === id).avatar)
      (dropEgg(p), p.dispose(), p.tag.remove(), people.delete(id));
  const jobs = [];
  for (const m of list) {
    let p = people.get(m.id);
    if (!p) {
      p = new Person(scene, m.avatar);
      p.tag = document.createElement("div");
      p.tag.className = "tag";
      p.tag.innerHTML = "<q></q><span></span>";
      tags.append(p.tag);
      p.visible = false;
      p.lost = true;
      people.set(m.id, p);
    }
    // Again for anyone whose files did not arrive the last time.
    if (p.lost) {
      p.lost = false;
      p.ready = p.load(tier.chars, tier.shadow > 0, !tier.pbr).catch((e) => {
        console.error(e);
        p.lost = true;
        toast("A contestant failed to load. Check your connection.");
      });
    }
    const team = m.id < 0 ? null : colours(m);
    p.dress(m.look, team);
    p.tag.lastChild.textContent =
      m.id === net.id && ["loading", "play"].includes(app.screen)
        ? "You"
        : (m.club ? `[${m.club}] ` : "") +
          m.name +
          (m.online === false ? " · away" : "");
    p.tag.style.setProperty(
      "--c",
      team === null ? "transparent" : TEAMS[team].css,
    );
    p.tag.classList.toggle("me", m.id === net.id);
    jobs.push(p.ready);
  }
  await Promise.all(jobs);
}
// Egg Run: a nest on every head.
function giveEggs(on) {
  for (const p of people.values()) {
    if (!on) dropEgg(p);
    else if (!p.egg) {
      p.egg = makeEgg(tier);
      p.whole = true;
      p.topper(p.egg.object);
    }
  }
}
function dropEgg(p) {
  if (!p.egg) return;
  p.topper(null);
  p.egg.dispose();
  p.egg = null;
}

// For the counters: courses that players built are all one kind.
const kindOf = (r) => (r?.plan ? "built" : r?.course);

// Scenery is built strictly one at a time; a build nobody wants is skipped.
// Nothing is drawn meanwhile: without its sky a course would need every shader
// twice.
let queue = Promise.resolve(),
  half = false;
function construct(course, token) {
  const job = queue.then(async () => {
    if (token !== building) return;
    half = true;
    try {
      await Promise.all([env.build(course, tier), mesh.build(course, tier)]);
      await weather.set(course, tier, { env, mesh, renderer });
    } finally {
      half = false;
    }
  });
  queue = job.catch(() => {});
  return job;
}
// The menu is staged live on a real start deck.
let staged;
const showStage = () => (stage ? staged : (staged = buildStage()));
async function buildStage() {
  const token = ++building;
  const course = { ...buildCourse("splinter", 3), az: 2.45, sky: "lakeside" };
  stage = course;
  await construct(course, token).catch((e) => {
    console.error(e);
    toast("Some assets failed to load. Check your connection.");
  });
  if (token !== building) return;
  renderer.shadowMap.needsUpdate = true;
}
const stageWorld = {
  poseAt: (p) =>
    (p.still ||= { x: p.p[0], y: p.p[1], z: p.p[2], m: p.m, on: true }),
  touchedAt() {},
  touched: new Map(),
};

function tidyUp() {
  app.clip = null;
  commentary.clear();
  app.results = null;
  app.act = null;
  if (replay) cut();
  raised = null;
  rope.dispose();
  foot.dispose();
  podium.dispose();
  gifts.clear();
  winds.clear();
  scenery.clear();
  scenes.clear();
  audio.pause(false);
  still(false);
  bombs.clear();
  crowns.clear();
  arcade.clear();
  grinder.clear();
  plates.clear();
  app.knocks = 0;
  danger(false);
  lens();
  clearGain();
  closeTalk();
}
// Playing on the wrong scenery is worse than waiting for the right one.
async function insist(course, token) {
  for (let n = 1; token === building; n++)
    try {
      return await construct(course, token);
    } catch (e) {
      console.error(e);
      if (n > 4) throw e;
      toast("The course is slow to load. Trying again…");
      await new Promise((ok) => setTimeout(ok, 2500));
    }
}
async function startRound(info) {
  if (info.plan) register(info.plan);
  const token = ++building,
    // A retry on the course that is already standing needs no loading.
    same =
      app.screen === "play" &&
      net.course?.id === info.course &&
      net.course.seed === info.seed &&
      net.course.weather === info.weather;
  tidyUp();
  if (info.round === 1) clearRating();
  app.round = info;
  arcade.expect();
  stage = null;
  places = [];
  app.screen = "loading";
  closeModal();
  const first = info.round === 1;
  if (!same) raise(info);
  document.exitPointerLock?.();
  const course = net.begin(info, (id) => member(id)?.team ?? undefined);
  if (info.mode === "trial") trial.begin(course.id, app.rival);
  note("start:" + kindOf(info));
  commentary.clear();
  // Before the first snapshot, which may well arrive while assets load.
  recorder.reset(course, net.world, { boost: favourites() });
  if (!SOLO.includes(info.mode)) setTimeout(() => commentary.prepare(), 2500);
  try {
    await Promise.all([
      !same && insist(course, token),
      setPeople(roster(app.lobby.members)),
    ]);
  } catch {
    if (token !== building) return;
    leave();
    return toast("The course could not be loaded. Check your connection.");
  }
  if (token !== building) return;
  if (env.flags) env.flags.visible = true;
  fx.reset(course);
  gifts.build(course);
  winds.build(course);
  scenery.build(course);
  scenes.build(course, tier, env.ground);
  bombs.clear();
  if (people.has(GHOST)) fade(people.get(GHOST));
  giveEggs(course.egg);
  if (course.boss) grinder.start(course);
  if (course.duo) plates.build(course);
  if (course.type === "tug") rope.build(course, tier);
  input.football = course.type === "football";
  input.gun = course.rumble
    ? "drive"
    : course.type === "gallery"
      ? "still"
      : false;
  if (input.football) foot.build(course, tier);
  renderer.compile(scene, camera);
  for (const p of people.values()) p.play(null);
  // A guard looks at those who come.
  input.yaw =
    course.type === "kabaddi"
      ? (member(net.id)?.team ? -1 : 1) * (Math.PI / 2)
      : member(net.id)?.guard
        ? 0
        : Math.PI;
  input.pitch = 0.25;
  arcade.build(course, tier, info);
  input.follow = !course.arena || !!course.rumble;
  input.active = true;
  pwa.awake(true);
  input.jump = input.dive = false;
  watching = watchNext = 0;
  // Every round is a new chance to run at full speed.
  pace = app.rate;
  app.screen = "play";
  // Every course has a tune of its own, and takes turns with the funky ones.
  audio.music(tuneFor(course.id, info.mode));
  audio.dunk(0);
  audio.crowd(0.55);
  if (first && !same) audio.play("horn", 0.5);
  hud(course, {
    menu: () => (document.exitPointerLock?.(), settings()),
    again: retry,
    watch: () => watchNext++,
  });
  if (course.type === "tug") rope.hud($("#rope"));
  if (input.football) foot.hud($("#pitch"));
  if (app.results) (net.freeze(), (input.active = false), wrapUp(app.results));
  lift();
}
// Whose falls are the most fun to see again.
const favourites = () =>
  new Map(
    app.lobby.members.map((m) => [
      m.id,
      m.id === net.id ? 1.5 : m.bot ? 1 : 1.25,
    ]),
  );
const retry = () => net.request("again");
app.rematch = retry;

// After a round: the funniest fall, then the table or the podium.
function wrapUp(r) {
  if (r.shown) return;
  r.shown = true;
  // Everyone on the rope has just seen the only fall there was.
  // And every goal was shown when it fell.
  const clip =
    alone() || pulling() || kicking() || Arcade.has(net.course)
      ? null
      : recorder.best();
  // Somebody who went out early has no podium to look at yet.
  if (r.final && !alone() && !(r.keep > 1))
    raised = podium
      .build(net.course, tier, {
        water: sea,
        renderer,
        camera,
        people: people.values(),
      })
      .then(
        () => true,
        (e) => void console.error(e),
      );
  if (!clip) return celebrate(r);
  replay = new Replay(clip, net.world);
  replay.hero = clip.id;
  if (canFilm())
    try {
      filming = new Clip(canvas, {
        title: clip.title,
        name: member(clip.id)?.name || "",
        light: !tier.pbr,
        audio,
      });
    } catch (e) {
      console.warn("No clip:", e.message);
    }
  app.act = "replay";
  $("#ui").className = "replay";
  $("#ui").innerHTML =
    `<div class="caption"><small>Replay</small><b>${esc(clip.title)}</b><span>${nameOf(clip.id)}</span></div><button id="skip">Skip</button>`;
  $("#skip").onclick = endReplay;
  audio.play("woosh2", 0.7, 0.6);
}
let filming = null; // films the replay
function offerClip() {
  const b = $("#clip");
  if (!b || !app.clip) return;
  b.hidden = false;
  b.onclick = () => {
    note("share:clip");
    film(app.clip.file, `${app.clip.caption}! My HEADLONG moment:`);
  };
}
// Gives the world its tiles and the camera its lens back.
function cut() {
  replay?.stop();
  replay = null;
  resize();
}
function endReplay() {
  if (app.act !== "replay") return;
  const reel = filming,
    r = app.results,
    caption = replay?.clip.title;
  filming = null;
  reel?.stop().then((file) => {
    if (!file || !r || app.results !== r) return;
    app.clip = { file, caption };
    offerClip();
  });
  cut();
  cam.snap = true;
  if (app.results) celebrate(app.results);
}
function celebrate(r) {
  app.act = "table";
  if (raised) {
    const rows = winners(r)
      .slice(0, 3)
      .map((m) => ({
        person: people.get(m.id),
        name: m.name,
        place: placeOf(r, m),
        dance: member(m.id)?.look?.dance || "cheer",
        team: m.team,
      }))
      .filter((w) => w.person);
    raised.then((ok) => {
      if (app.results !== r) return;
      net.socket.emit("seen");
      if (!ok || app.act !== "table") return;
      if (env.flags) env.flags.visible = false;
      podium.show(rows, { fx, audio });
      app.act = "podium";
    });
    audio.play("fanfare", 0.55);
    audio.duck(2.5, 0.2);
    audio.music(tuneFor("podium"));
  } else net.socket.emit("seen");
  showResults(r, {
    share: () => share(r),
    again: retry,
    home: leave,
    dare: () => trial.run && dare(trial.run),
    race: () => (leave(), soloDialog()),
    trials: () => (leave(), trialDialog()),
    board: () => openDaily(app.panel),
  });
  offerClip();
  boastOf(r);
}
// What the commentator makes of the result.
function boastOf(r) {
  const [a, b] = r.table;
  if (r.boss) return r.boss.won && commentary.say("boss_won");
  if (!alone() && a?.done && b?.done && b.time - a.time < 0.3)
    commentary.say("photo");
}
async function share(r) {
  if (r.mode === "daily")
    return boast(
      `I ran today's HEADLONG challenge (${courseInfo(r.course).name}) in ${clock(r.table[0].time)}. Your turn:`,
    );
  const title = $(".results h2")?.textContent || "HEADLONG",
    lines = standings(r)
      .slice(0, 3)
      .map((m) => `${placeOf(r, m)}. ${m.name}`),
    photo =
      app.act === "podium" &&
      (await podium
        .photo(renderer, scene, camera, { title, lines })
        .catch(() => null));
  resize();
  boast(`${title} in HEADLONG. Come and beat us:`, photo);
}

async function toMenu(kind) {
  pwa.awake(false);
  input.active = false;
  document.exitPointerLock?.();
  net.reset();
  tidyUp();
  giveEggs(false);
  app.round = null;
  audio.music(tuneFor("menu"));
  audio.dunk(0);
  // The stands are empty here.
  audio.crowd(0);
  audio.hush();
  app.screen = kind;
  if (kind === "home") home();
  else lobbyUI();
  await rolling;
  if (kind === "lobby") callWaiting();
  if (app.screen !== kind) return;
  await showStage();
  if (app.screen !== kind) return;
  for (const p of people.values()) p.play(null);
  await cast();
  if (app.screen === kind)
    (lift(), kind === "home" && (arrived(), lateInvite()));
}
// The line-up on the menu stage.
let trying = null;
async function cast() {
  let list = [];
  if (app.screen === "home")
    list = [
      { id: -1, name: "", avatar: app.avatar, look: trying || account.look },
    ];
  else if (app.screen === "lobby" && app.lobby)
    // Team mates stand together.
    list = [...app.lobby.members].sort(
      (a, b) => (a.side ?? 0.5) - (b.side ?? 0.5),
    );
  await setPeople(list);
  const n = list.length;
  list.forEach((m, i) => {
    const p = people.get(m.id);
    if (!p) return;
    p.visible = true;
    const row = Math.floor(i / 6),
      cols = Math.min(6, n - row * 6);
    p.stage =
      app.screen === "home"
        ? [-1.15, 2.4, -6.4, Math.PI + 0.28]
        : [
            ((i % 6) - (cols - 1) / 2) * 1.05 + (row % 2) * 0.4,
            2.4,
            -5.4 + row * 1.5,
            Math.PI,
          ];
  });
}
const myself = () => people.get(app.screen === "home" ? -1 : net.id);

// Networking --------------------------------------------------------------
const session = (v) =>
  v === undefined
    ? JSON.parse(sessionStorage.getItem("hl-seat") || "null")
    : v
      ? sessionStorage.setItem("hl-seat", JSON.stringify(v))
      : sessionStorage.removeItem("hl-seat");
// What this device knows of its room, in case the server forgets it.
function remember() {
  const l = app.lobby;
  if (!l) return sessionStorage.removeItem("hl-room");
  sessionStorage.setItem(
    "hl-room",
    JSON.stringify({
      code: l.code,
      at: Date.now(),
      settings: l.settings,
      plan: l.plan,
      isPublic: l.isPublic,
      host: l.host === net.id,
      people: l.members.filter((m) => !m.bot).length,
      playing: l.phase !== "lobby",
    }),
  );
}
const STALE = 15 * 60e3;
function remembered(code) {
  try {
    const r = JSON.parse(sessionStorage.getItem("hl-room"));
    if (r?.code !== code || (!app.lobby && Date.now() - r.at > STALE))
      return undefined;
    return { ...r, name: store("name") || "Player", avatar: app.avatar };
  } catch {
    return undefined;
  }
}
// These start by themselves: there is no lobby to look at.
const DIRECT = ["solo", ...SOLO];
let entering = false;
async function enter(mode, extra) {
  // One door at a time, however often it is clicked.
  if (entering) return;
  entering = true;
  await knock(mode, extra).finally(() => (entering = false));
}
async function knock(mode, extra = {}) {
  audio.unlock();
  audio.play("click", 0.6);
  if (!net.socket.connected)
    return toast("Still connecting to the server. Try again in a second.");
  const name = ($("#name")?.value || store("name") || "Player").trim();
  store("name", name);
  const r = await net.request("enter", {
    mode,
    name,
    avatar: app.avatar,
    ...extra,
  });
  if (r.error) return toast(r.error);
  note("enter:" + (extra.plan ? "built" : mode));
  if (mode !== "trial") app.rival = null;
  accept(r, DIRECT.includes(mode));
  if (mode === "solo") {
    const s = await net.request("start");
    if (s.error && app.screen === "loading" && !app.round)
      (toast(s.error), toMenu("lobby"));
  }
}
function accept(r, direct) {
  net.id = r.id;
  if (r.lobby.plan) register(r.lobby.plan);
  app.lobby = r.lobby;
  session({ code: r.lobby.code, token: r.token });
  remember();
  history.replaceState(
    {},
    "",
    alone() ? location.pathname : "?room=" + r.lobby.code,
  );
  closeModal();
  if (r.round) return startRound(r.round);
  if (direct) {
    building++;
    stage = null;
    app.screen = "loading";
    return raise();
  }
  toMenu("lobby");
  // Back in the middle of the results: the vote is still open.
  if (r.results) finished(r.results, r.left);
}
function finished(r, left = r.wait) {
  app.results = r;
  r.until = left == null ? 0 : performance.now() + left * 1000;
  if (app.screen === "lobby") celebrate(r);
}
function leave() {
  if (app.screen === "play" && !app.results) note("quit:" + kindOf(app.round));
  app.rival = null;
  net.socket.emit("leave");
  session(null);
  app.lobby = null;
  history.replaceState({}, "", location.pathname);
  closeModal();
  toMenu("home");
}
const S = net.socket;
S.on("invited", invited);
S.on("friend", ({ name, now }) =>
  toast(now ? `${name} is your friend now.` : `${name} wants to be friends.`),
);
S.on("connect", async () => {
  net.probe();
  linked();
  // At the menu, with nothing open and nobody typing.
  lookForUpdate(
    () =>
      app.screen === "home" &&
      !app.lobby &&
      !$("#modal").classList.contains("on") &&
      !document.activeElement?.matches("input"),
  );
  account.hello().then(() => push.sync());
  // An invite link to a different room wins over an old seat in this tab.
  const s = session(),
    asked = new URLSearchParams(location.search).get("room");
  if (s && (app.lobby || !asked || asked.toUpperCase() === s.code)) {
    const back = remembered(s.code);
    let r;
    // No answer is not a no: a slow phone or a weak signal keeps its seat.
    for (let n = 0; n < 5; n++) {
      r = await net.request("enter", { mode: "resume", ...s, back });
      if (!r.late) break;
      // Connected anew, or gone through another door in the meantime.
      if (!S.connected || session()?.token !== s.token) return;
    }
    if (!r.error) {
      accept(r);
      if (!r.back) return;
      toast("The connection was lost. You are back in your room.");
      // Alone among bots: on with it, there is nobody to wait for.
      if (back.playing && back.people === 1 && !r.round)
        await net.request("start");
      return;
    }
    session(null);
    // Runs for one start over.
    if (back && SOLO.includes(back.settings.mode)) {
      app.lobby = null;
      toast("The connection was lost. Starting again.");
      return enter(back.settings.mode, {
        map: back.settings.map,
        plan: back.plan,
      });
    }
    if (app.lobby)
      (toast("Your seat expired while you were offline."),
        (app.lobby = null),
        toMenu("home"));
  }
});
// What the sign says while there is no server, by how long it has been gone.
// Free hosts put a server to sleep that nobody uses; it needs a minute to wake.
const signs = [];
function sign(title, text = "", lost = false) {
  if (S.connected) return;
  $("#link b").textContent = title;
  $("#link small").textContent = text;
  $("#link").classList.toggle("lost", lost);
  document.body.classList.add("offline");
}
function linked() {
  signs.splice(0).forEach(clearTimeout);
  document.body.classList.remove("offline");
}
function unlinked() {
  if (signs.length || S.connected) return;
  const at = (ms, ...a) => signs.push(setTimeout(() => sign(...a), ms));
  // A hiccup of a second is nobody's business.
  at(1200, "Connecting to the server…");
  at(9000, "Waking the server up…", "This can take a minute.");
  at(90000, "No connection to the server", "Check your internet.", true);
}
for (const e of ["disconnect", "connect_error"]) S.on(e, unlinked);
$("#link button").onclick = () => {
  linked();
  unlinked();
  S.disconnect().connect();
};
const thrown = (text) => (
  session(null),
  (app.lobby = null),
  toast(text),
  toMenu("home")
);
S.on("replaced", () => thrown("This seat was opened in another tab."));
S.on("closed", thrown);
S.on("lobby", (l) => {
  // News from a room this player has just left.
  if (l.code !== app.lobby?.code) return;
  if (l.plan) register(l.plan);
  app.lobby = l;
  remember();
  if (app.screen === "lobby" && !app.results) (lobbyUI(), cast());
  // When a new match is starting, startRound() brings its own cast.
  else if (app.screen === "play" && !(app.results && l.phase === "play"))
    setPeople(roster(l.members));
});
S.on("round", (r) => app.lobby && startRound(r));
net.onSnapshot = (s) => !app.results && recorder.add(s);
S.on("finish", (d) => {
  places[d.id] = d.place;
  const mine = d.id === net.id;
  if (!alone())
    say(
      `<b>${d.place}${["st", "nd", "rd"][d.place - 1] || "th"}</b> ${nameOf(d.id)} <i>${clock(d.time)}</i>`,
    );
  people
    .get(d.id)
    ?.play(d.place < 4 ? member(d.id)?.look?.dance || "cheer" : "clap", true);
  uHype.value = 1.4;
  if (!alone()) {
    if (mine) commentary.say(d.place === 1 ? "first_me" : "done_me");
    else if (d.place === 1) commentary.say("first");
  }
  if (festival?.fireworks && (d.place < 4 || mine))
    for (const k of [0, 1, 2])
      setTimeout(
        () =>
          app.screen === "play" &&
          rocket(net.course.topY, net.course.finishZ - 14),
        250 + k * 420,
      );
  if (d.place < 4 || mine)
    fx.confetti(
      0,
      net.course.topY + 3,
      net.course.finishZ - 1,
      mine ? 140 : 60,
    );
  audio.play("applause", mine ? 0.8 : 0.35);
  if (!mine) return;
  audio.play(d.place < 4 ? "fanfare" : "win", 0.6);
  if (net.course.id === "practice") {
    store("practiced", "1");
    return banner("DONE!", "That is all there is to it.");
  }
  if (app.round.mode === "trial") {
    const won = medal(net.course.id, d.time);
    trial.last = trial.finish(d.time);
    if (won >= 0) audio.play("level", 0.7);
    return banner(
      clock(d.time),
      [won >= 0 && NAMES[won].toUpperCase(), trial.last.record && "NEW BEST"]
        .filter(Boolean)
        .join(" · "),
    );
  }
  const key = "best-" + net.course.id,
    best = +store(key) || Infinity,
    record = d.time < best;
  if (record) store(key, d.time);
  const small = record
    ? best < 1e9
      ? "NEW PERSONAL BEST"
      : "FIRST FINISH"
    : "";
  if (alone()) banner(clock(d.time), small);
  else if (app.round.keep > 1 && d.place <= app.round.keep)
    banner("QUALIFIED!", `${d.place} of ${app.round.keep} · ${clock(d.time)}`);
  else placeBanner(d, clock(d.time) + (small && ` · ${small}`));
});
S.on("out", (d) => {
  const wet = net.course?.type === "climb",
    blown = net.course?.bomb;
  say(
    `${nameOf(d.id)} ${wet ? "was caught by the water" : blown ? "went up in smoke" : "is out"} · <b>${d.left}</b> left`,
  );
  if (d.id === net.id)
    banner(
      wet
        ? "TOO SLOW"
        : blown
          ? "BOOM!"
          : net.course?.stools
            ? "NO STOOL"
            : net.course?.rumble
              ? "POT SMASHED"
              : "SPLASHED OUT",
      `${d.left} still in`,
    );
  audio.play("crowd_ooh", 0.5);
  if (d.id === net.id) commentary.say("out_me");
  else if (d.left === 2) commentary.say("two");
  else commentary.say("out");
});
S.on("bomb", ({ lit, pass, boom }) => {
  if (!net.world || app.results) return;
  const where = (id) =>
    id === net.id ? net.me : net.ghosts.get(id)?.p || null;
  if (lit) {
    audio.play("gong", 0.45, 1.3);
    say("New bombs are out. Run!");
  }
  for (const [a, b] of pass) {
    const p = where(b);
    if (p) audio.any(["hit01", "hit02"], 0.8, 1.2, b === net.id ? null : p);
    if (a === net.id) {
      banner("GONE!", `${member(b)?.name || "Somebody"} has it now`, 1300);
      audio.play("bell", 0.5, 1.4);
    }
  }
  for (const id of boom) {
    const p = where(id);
    if (!p) continue;
    bombs.bang(p, fx, audio, id === net.id);
    cam.shake = Math.max(
      cam.shake,
      Math.min(1, 9 / (4 + camera.position.distanceTo(v.set(p.x, p.y, p.z)))),
    );
  }
  if (boom.length)
    (input.rumble(0.7, 300), (uHype.value = 1.4), commentary.say("boom"));
});
// Pakdam-Pakdai.
S.on("caught", ({ first, pass = [], left }) => {
  if (app.results || !net.world) return;
  if (first) {
    audio.play("gong", 0.5, 1.3);
    if (first.includes(net.id)) banner("YOU ARE IT!", "Catch somebody", 1800);
    else banner("RUN!", `${first.map(nameOf).join(" and ")} catching`, 1800);
    return;
  }
  for (const [a, b] of pass) {
    const p = b === net.id ? net.me : net.ghosts.get(b)?.p;
    if (p) fx.burst({ x: p.x, y: p.y + 1, z: p.z }, 26, 0xff4a2e, 6);
    say(`${nameOf(a)} caught ${nameOf(b)} · <b>${left}</b> free`);
    audio.any(["hit01", "hit02"], b === net.id || a === net.id ? 1 : 0.4, 1.1);
    if (b === net.id) {
      banner("CAUGHT!", "Now you catch", 1500);
      input.rumble(0.7, 240);
      commentary.say("out_me");
    } else if (a === net.id) banner("GOT ONE!", `${left} to go`, 1100);
  }
  if (left === 2) commentary.say("two");
});
// Statue!: somebody moved.
S.on("moved", ({ id, out }) => {
  if (app.results || !net.world) return;
  const p = id === net.id ? net.me : net.ghosts.get(id)?.p;
  if (p) fx.burst({ x: p.x, y: p.y + 2, z: p.z }, 22, 0xff3b1f, 5);
  if (id === net.id) {
    audio.play("whistle", 0.6);
    input.rumble(0.7, 260);
    if (!out)
      banner("YOU MOVED!", "Back you go. Once more and you are out", 1900);
  } else {
    audio.play("whistle", 0.16, 1.2);
    if (!out) say(`${nameOf(id)} moved`);
  }
});
S.on("raid", (n) => {
  if (app.results || !net.world) return;
  const mine = member(net.id)?.team,
    who = (id) => (id === net.id ? net.me : net.ghosts.get(id)?.p);
  if (n.next === net.id) banner("YOU ARE NEXT", "Get to the line", 1700);
  if (n.raid) {
    audio.play("whistle", 0.4);
    if (n.raid === net.id)
      (banner("RAID!", "Touch them and run home", 1700),
        input.rumble(0.4, 160));
    else
      banner(
        `${nameOf(n.raid)} raids`,
        member(n.raid)?.team === mine ? "" : "Hold on together",
        1200,
      );
  }
  if (n.touch) {
    const p = who(n.touch);
    if (p) fx.burst({ x: p.x, y: p.y + 1.2, z: p.z }, 18, 0xffd24a, 5);
    audio.any(["hit01", "hit02"], 0.7, 1.2, p);
  }
  if (n.grab) audio.play("heave", 0.5, 1.1, who(n.grab));
  if (n.end) {
    const team = TEAMS[n.team],
      text = n.got ? `${team.name} +${n.got}` : "Nobody touched",
      how = {
        home: n.got ? "HOME!" : "EMPTY RAID",
        tackle: "HELD!",
        breath: "OUT OF BREATH",
      }[n.end];
    banner(how, n.all >= 0 ? `${text} · all out, 2 more` : text, 1700);
    audio.play(n.got ? "bell" : "click", 0.6);
    audio.play("applause", n.got ? 0.4 : 0.15);
    if (n.got) uHype.value = 1.3;
    if (n.end === "tackle") commentary.say("knock");
  }
});
S.on("crown", ({ from, to }) => {
  if (app.results || !net.world) return;
  if (to === net.id) {
    banner("THE CROWN!", "Run. Everybody wants it.", 1400);
    audio.play("level", 0.6);
    input.rumble(0.5, 180);
  } else if (from === net.id) {
    banner("LOST IT", to ? `${member(to)?.name} has the crown` : "", 1200);
    audio.play("crowd_ooh", 0.4);
  } else if (to) audio.play("bell", 0.25, 1.5);
  if (to) commentary.say("crown");
  const p = to && (to === net.id ? net.me : net.ghosts.get(to)?.p);
  if (p) fx.burst({ x: p.x, y: p.y + 2, z: p.z }, 24, 0xffd24a, 5);
});
S.on("boss", ({ id, hp, max }) => {
  if (!net.world || app.results) return;
  const p = id === net.id ? net.me : net.ghosts.get(id)?.p,
    per = people.get(id);
  if (per) per.shoveT = 0.3;
  if (p) {
    grinder.hit(p);
    fx.burst({ x: p.x * 0.8, y: p.y + 1.1, z: p.z * 0.8 }, 24, 0x57ffb0, 6);
    audio.any(["slam02", "slam03"], id === net.id ? 1 : 0.5, 0.8, p);
  }
  if (id === net.id) {
    input.rumble(0.6, 160);
    cam.shake = Math.max(cam.shake, 0.35);
    banner("HIT!", "", 700);
  }
  if (hp === 0)
    (banner("SMASHED!", "Well done, all of you"), audio.play("fanfare", 0.6));
  else if (hp === Math.round(max / 2)) commentary.say("boss");
});
S.on("knock", ({ from }) => {
  if (app.results) return;
  commentary.say("knock");
  say(`${nameOf(from)} sent somebody swimming`);
});
S.on("shove", (d) => {
  const p = people.get(d.from);
  if (p) p.shoveT = 0.3;
  audio.any(["woosh1", "woosh2"], 1, 1, p?.root.position);
  if (d.to) audio.any(["hit01", "hit02"], 0.9, 1, p?.root.position);
  if (d.to && d.from === net.id && net.me?.guard) {
    app.knocks = (app.knocks || 0) + 1;
    banner("BACK YOU GO!", "", 700);
  }
});
// Someone without the ball asks for it.
S.on("call", ({ id }) => {
  bubble(id, "Pass!");
  audio.play("click", 0.5, 1.5);
});
S.on("emote", ({ id, e }) => people.get(id)?.play(e));
S.on("chat", said);
S.on("votes", onVotes);
S.on(
  "wait",
  ({ left }) =>
    app.results && (app.results.until = performance.now() + left * 1000),
);
S.on("gain", onGain);
S.on("rating", onRating);
S.on("starts", onStarts);
S.on("ranked", onRanked);
S.on("results", (r) => {
  if (!app.lobby) return;
  note("finish:" + kindOf(app.round));
  note(
    `fps:${app.quality}:${upTo(Math.round(fps), [15, 25, 40, 55, 60, 90, 120])}`,
  );
  clearGain();
  finished(r);
  net.freeze();
  input.active = false;
  document.exitPointerLock?.();
  audio.crowd(0.9);
  audio.play("applause", 0.7);
  setTimeout(
    () => app.results === r && app.screen === "play" && wrapUp(r),
    1100,
  );
});
S.on("tolobby", () => app.lobby && toMenu("lobby"));

// What the outfit, daily and account panels may use.
app.panel = {
  net,
  audio,
  get profile() {
    return account.profile;
  },
  get durable() {
    return account.durable;
  },
  get code() {
    return account.code;
  },
  get google() {
    return account.google;
  },
  get signedIn() {
    return account.signedIn;
  },
  signIn: account.signIn,
  signOut: account.signOut,
  set: account.set,
  tryOn(look) {
    trying = look;
    myself()?.dress(look || account.look, null);
  },
  dance(id, loop = false) {
    const p = myself();
    p?.play(null);
    p?.play(id, loop);
  },
  playDaily: () => enter("daily"),
  useCode: account.use,
  forget: account.forget,
};
Object.assign(app, { enter, leave, cast, befriend, friends: openFriends });
const festival = (app.festival = festivalOn(dayOf(Date.now())));
if (festival) {
  fx.palette = festival.colours;
  fx.powder = festival.powder;
}
// A link to a race or a course is opened once, when the menu stands.
let link = new URLSearchParams(location.search);
function arrived() {
  if (!link) return;
  const race = link.get("race"),
    course = link.get("course"),
    club = link.get("club"),
    friends = link.has("friends");
  link = null;
  note("visit");
  note("load:" + upTo(performance.now() / 1000, [3, 6, 12, 25, 99]));
  if (!race && !course && !club && !friends) return;
  history.replaceState({}, "", location.pathname);
  const go = () =>
    race
      ? openRace(race)
      : course
        ? openCourse(course)
        : club
          ? openClub(club.slice(0, 6))
          : openFriends();
  if (net.socket.connected) go();
  else net.socket.once("connect", go);
}
account.swapped = () => app.screen === "home" && (home(), cast());
account.change = () => {
  refreshChip();
  if (app.screen === "home" && !trying) myself()?.dress(account.look, null);
};
document.body.classList.toggle("fps", store("fps") === "1");
document.body.append(
  Object.assign(document.createElement("div"), { id: "fpsbox" }),
);

// Frame -------------------------------------------------------------------
const cam = {
    p: new THREE.Vector3(0, 6, 12),
    t: new THREE.Vector3(),
    snap: true,
    shake: 0,
  },
  v = new THREE.Vector3(),
  v2 = new THREE.Vector3();
const damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const hide = (per) => {
  per.visible = false;
  per.tag.style.display = "none";
};
function floorBelow(p, tick) {
  let best = -99;
  if (!net.world) return 2.4;
  for (const q of net.world.around(p.x, p.z)) {
    if (q.hit || q.pass || q.low > p.y) continue;
    const o = net.world.poseAt(q, tick);
    if (!o.on) continue;
    let top;
    if (q.shape === "cyl" && Math.abs(o.m[4]) < 0.5) {
      const along = Math.abs(q.rot[0]) > 1,
        d = along ? p.x - o.x : p.z - o.z;
      if (
        Math.abs(d) > q.r ||
        Math.abs(along ? p.z - o.z : p.x - o.x) > q.h / 2
      )
        continue;
      top = o.y + Math.sqrt(q.r * q.r - d * d);
    } else if (q.shape === "cyl") {
      if (Math.hypot(p.x - o.x, p.z - o.z) > q.r) continue;
      top = o.y + q.h / 2;
    } else if (q.shape === "box") {
      if (Math.abs(p.x - o.x) > q.s[0] || Math.abs(p.z - o.z) > q.s[2])
        continue;
      const a = q.rot[0];
      top = o.y + q.s[1] / Math.cos(a) - (p.z - o.z) * Math.tan(a);
    } else continue;
    if (top <= p.y + 0.35 && top > best) best = top;
  }
  return best;
}
// Names float over heads; over your own only before the start, in a replay and
// with what you just said.
function placeTag(per, id, pos, on) {
  v.set(pos.x, pos.y + (per.egg ? 2.5 : 2.12), pos.z).project(camera);
  const d = camera.position.distanceTo(per.root.position),
    y = ((1 - v.y) / 2) * view.h,
    // Rivals' names stay out of the way of the clock.
    clear = app.screen === "play" && id !== net.id ? (y - 80) / 30 : 1,
    here = app.act === "replay" || net.tick < 0,
    show =
      on &&
      clear > 0 &&
      v.z < 1 &&
      Math.abs(v.x) < 1.1 &&
      d < 42 &&
      (id !== net.id ||
        app.screen === "lobby" ||
        here ||
        per.tag.firstChild.className);
  per.tag.style.display = show ? "" : "none";
  if (!show) return;
  per.tag.classList.toggle("here", here);
  per.tag.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2) * view.w}px,${y}px)`;
  per.tag.style.opacity = Math.min(1, clear, (42 - d) / 12);
}
function drawPerson(per, st, pos, dt, id, tick) {
  if (!per) return;
  const other = arcade.pose(st, pos, id);
  if (other) ({ st, pos } = other);
  if (st.out || (st.down > 0 && pos.y < net.world.water(tick) - 0.6))
    return hide(per);
  per.visible = true;
  const rx = st.vx - (st.ground ? st.gx || 0 : 0),
    rz = st.vz - (st.ground ? st.gz || 0 : 0);
  per.yaw ??= st.yaw;
  per.yaw +=
    Math.atan2(Math.sin(st.yaw - per.yaw), Math.cos(st.yaw - per.yaw)) *
    (1 - Math.exp(-16 * dt));
  per.airT = st.ground ? 0 : (per.airT || 0) + dt;
  const speed = Math.hypot(rx, rz);
  // Distant bodies move every frame but are posed on every third, and those
  // nobody sees only often enough for their footsteps.
  per.owed = (per.owed || 0) + dt;
  per.turn = ((per.turn ?? id) + 1) % (!per.seen ? 6 : app.saver ? 2 : 3);
  if (
    id === net.id ||
    !per.turn ||
    (per.seen && camera.position.distanceTo(per.root.position) < 14)
  ) {
    per.update(per.owed, {
      speed: st.done ? speed * 0.8 : speed,
      air: per.airT > 0.07,
      vy: st.vy,
      dive: st.dive > 0,
      stun: st.stun > 0.05,
      back: rx * Math.sin(st.yaw) + rz * Math.cos(st.yaw) < 0,
    });
    per.owed = 0;
  }
  if (per.shoveT > 0)
    ((per.shoveT -= dt),
      (per.tilt.rotation.x += Math.sin((per.shoveT / 0.3) * Math.PI) * 0.35));
  per.place(pos.x, pos.y, pos.z, per.yaw, floorBelow(pos, tick));
  // Footfalls follow the animation, so they land with the feet.
  const half = Math.floor(per.phase * 2);
  if (half !== per.half && per.airT < 0.07 && speed > 2.5) {
    const at = per.root.position;
    audio.any(
      ["step", "wood01", "wood02", "wood03"],
      id === net.id ? 0.12 : 0.05,
      0.9 + Math.random() * 0.3,
      at,
    );
    if (tier.shadow) fx.dust(at, 1);
  }
  per.half = half;
  if (per.egg) carry(per, !!st.egg, speed, dt);
  // During a replay only its hero is named; on the pitch, people are.
  placeTag(
    per,
    id,
    pos,
    replay
      ? id === replay.hero
      : !app.results &&
          (!kicking() ||
            (!foot.filming &&
              (net.tick < 0 ||
                !member(id)?.bot ||
                per.tag.firstChild.className))),
  );
}
function carry(per, whole, speed, dt) {
  if (per.whole !== whole) {
    per.whole = whole;
    per.play(whole ? null : "sad");
    if (whole) per.egg.mend();
    else
      per.egg.crack(
        fx,
        audio,
        per.head?.getWorldPosition(v2) ?? per.root.position,
      );
  }
  per.egg.update(dt, speed);
}
// What a rival's new state sounds and looks like: 2 is a hit, 8 a splash.
function strike(events, at) {
  if (events & 8)
    (fx.splash(at.x, at.z, sea),
      audio.any(["splash1", "splash2", "splash3"], 1, 1, at));
  if (events & 2)
    (audio.any(["slam01", "slam02", "hit01"], 1, 1, at), fx.dust(at, 6));
}
const arcade = new Arcade({
  scene,
  camera,
  net,
  input,
  audio,
  fx,
  cam,
  commentary,
});
let wasStun = 0;
// Statue!: the picture cools down while nobody may move.
let frozen = false;
function still(on) {
  if (frozen === on) return;
  frozen = on;
  document.body.classList.toggle("still", on);
}
function statues(tick) {
  const m = music(net.course, Math.max(0, tick)),
    over = !!app.results || net.tick < 0 || net.me?.done || net.me?.out,
    soon = m.on && m.next - tick < WARN;
  audio.pause(!m.on && net.tick > 0 && !app.results, soon ? 0.8 : 1);
  still(!m.on && !over);
  if (!over && heard !== m.at) {
    if (!m.on) (banner("FREEZE!", "", 900), audio.play("gong", 0.4, 1.7));
    else if (m.at) banner("GO!", "", 600);
  }
  heard = m.at;
  if ($("#sub") && !app.results)
    label(
      $("#sub"),
      net.tick < 0 || over
        ? ""
        : !m.on
          ? "Do not move"
          : soon
            ? "Slow down!"
            : "Run while it plays",
    );
}
let heard = 0;
// Kabaddi: who raids, the breath that is left, and the points.
const GOLD = 0xffcf3a,
  RED = 0xff3b1f,
  WHITE = 0xffffff;
let seated = false;
function raiding(tick) {
  const [
      phase = 0,
      at = 0,
      slot = -1,
      a = 0,
      b = 0,
      grip = 0,
      holds = 0,
      hit = 0,
    ] = net.game || [],
    { me } = net,
    marked = [];
  for (const m of app.lobby.members) {
    const g = m.id === net.id ? null : net.ghosts.get(m.id),
      p = g
        ? net.lerp(g.p, g.prev, g.err)
        : me && net.lerp(me, net.prev, net.err),
      bit = 1 << m.slot;
    if (!p || (m.id !== net.id && !g) || (g?.p || me).sit) continue;
    const hex =
      m.slot === slot ? GOLD : holds & bit ? RED : hit & bit ? WHITE : null;
    if (hex !== null) marked.push({ ...p, hex, arrow: m.slot === slot });
  }
  // From the bench one looks at the mat.
  if (me && !!me.sit !== seated) {
    seated = !!me.sit;
    input.yaw = (me.team ? -1 : 1) * (Math.PI / 2);
    input.pitch = seated ? 0.4 : 0.25;
    if (seated)
      banner("ON THE BENCH", "A point for your team brings you back", 1900);
    else if (net.tick > 60) banner("BACK IN!", "", 1000);
  }
  if (app.results) return marked;
  const raider = app.lobby.members.find((m) => m.slot === slot),
    left = Math.max(0, BREATH - (tick - at) / TICK),
    own = raider?.id === net.id,
    place = $("#place"),
    bar = $("#hp i");
  if (place)
    place.innerHTML = [a, b]
      .map((n, i) => `<b style="color:${TEAMS[i].css}">${n}</b>`)
      .join(" – ");
  if (bar) {
    bar.style.transform = `scaleX(${phase === 1 ? clamp01(left / BREATH) : phase ? 0 : 1})`;
    bar.classList.toggle("low", left < 5 || grip > 50);
  }
  if ($("#sub"))
    label(
      $("#sub"),
      net.tick < 0 || !raider
        ? ""
        : phase === 0
          ? `Next raid: ${own ? "you" : raider.name}`
          : phase === 1
            ? holds
              ? own
                ? "Break free!"
                : `Held ${grip}%`
              : own
                ? hit
                  ? "Now home!"
                  : "Touch somebody"
                : `${raider.name} · ${Math.ceil(left)} s of breath`
            : "",
    );
  return marked;
}
// The edges of the screen glow for whoever holds a bomb.
let hot = false;
function danger(on) {
  if (hot === on) return;
  hot = on;
  document.body.classList.toggle("hot", on);
}
function parcels(dt, tick) {
  const bodies = [],
    holders = [];
  const add = (st, p, id, boon) => {
    if (st.out || st.down > 0) return;
    const b = { x: p.x, y: p.y, z: p.z, boon, me: id === net.id };
    b.yaw = st.yaw;
    b.fast = Math.hypot(st.vx, st.vz) > 3 || !st.ground;
    bodies.push(b);
    if (st.bomb || st.crown) holders.push(b);
  };
  if (net.me)
    add(net.me, net.lerp(net.me, net.prev, net.err), net.id, net.me.boon);
  for (const [id, g] of net.ghosts)
    add(g.p, net.lerp(g.p, g.prev, g.err), id, g.boon);
  gifts.update(performance.now() / 1000, net.world, tick, bodies, fx);
  winds.update(dt, tick, net.course, fx, camera.position);
  scenery.update(dt, net.world, tick, net.course.tubs ? bodies : [], fx);
  scenes.update(
    dt,
    tick,
    fx,
    net.course.court && net.course.type === "kabaddi"
      ? raiding(tick)
      : net.course.catch
        ? holders.map((h) => ({ ...h, hex: RED, arrow: true }))
        : [],
  );
  if (net.course.music) statues(tick);
  if (arcade.course) return arcade.update(dt, tick, crew());
  if (net.course.catch) return chased(holders);
  if (net.course.crown) return reign(dt, tick, holders);
  if (net.course.boss) return fight(dt);
  if (net.course.duo) {
    const mate = [...net.ghosts.values()][0]?.p;
    if (plates.update(dt, bodies, net.world, tick)) {
      audio.play("level", 0.35, 1.4);
      commentary.say("gate");
    }
    if ($("#sub") && !app.results)
      label($("#sub"), net.tick < 0 ? "" : advice(net.course, net.me, mate));
    return;
  }
  if (!net.course.bomb) return;
  const left = bombs.update(dt, tick, net.game, holders, fx, audio),
    mine = !!net.me?.bomb && !net.me.out && !app.results,
    sub = $("#sub");
  if (mine && !hot) {
    banner("BOMB!", "Touch somebody to get rid of it", 1500);
    audio.play("horn", 0.35, 1.5);
    input.rumble(0.6, 220);
  }
  danger(mine);
  if (sub && !app.results) {
    label(sub, left ? `Fuse ${Math.ceil(left)}` : "");
    sub.classList.toggle("low", mine || (left > 0 && left < 4));
  }
}
// Everybody who is in the round, with where they are drawn.
function crew() {
  const list = net.me
    ? [{ id: net.id, st: net.me, ...net.lerp(net.me, net.prev, net.err) }]
    : [];
  for (const [id, g] of net.ghosts)
    list.push({ id, st: g.p, ...net.lerp(g.p, g.prev, g.err) });
  return list;
}
// Pakdam-Pakdai: how many are free, and whether I am.
function chased(holders) {
  const it = holders.some((h) => h.me),
    all = app.lobby.members.filter((m) => m.slot >= 0).length;
  if (app.results) return danger(false);
  danger(it && net.tick > 0);
  if ($("#place"))
    $("#place").innerHTML = `<b>${all - holders.length}</b> free`;
  if ($("#sub"))
    label(
      $("#sub"),
      net.tick < 0 || !holders.length
        ? "Spread out!"
        : it
          ? "Catch them all"
          : "Do not get caught",
    );
}
// The Grinder: what is left of it.
function fight(dt) {
  grinder.update(dt, net.game, { fx, audio });
  const [hp = 0, max = 1] = net.game || [],
    bar = $("#hp i");
  if (!bar || app.results) return;
  bar.style.transform = `scaleX(${clamp01(hp / max)})`;
  label(
    $("#sub"),
    net.tick < 0
      ? ""
      : hp > 0
        ? "Shove a button while it glows"
        : "It is falling apart!",
  );
}
// Crown Chase: who has it, and how long everyone has had it.
function reign(dt, tick, holders) {
  const [king = -1, ...rest] = net.game || [],
    slot = (id) => member(id)?.slot,
    mine = slot(net.id),
    held = new Map();
  for (let i = 0; i < rest.length; i += 2) held.set(rest[i], rest[i + 1] / 10);
  crowns.update(dt, net.course, king < 0 ? null : holders[0], fx);
  if (app.results) return;
  const own = held.get(mine) || 0,
    order = [...held.values()].sort((a, b) => b - a),
    place = $("#place"),
    sub = $("#sub"),
    who = app.lobby.members.find((x) => x.slot === king);
  if (place)
    place.innerHTML = net.me
      ? `<b>${own.toFixed(0)}</b> s · ${nth(order.indexOf(own) + 1)}`
      : "Watching";
  if (sub) {
    label(
      sub,
      !who
        ? "The crown is in the middle"
        : `${who.id === net.id ? "You have" : `${who.name} has`} the crown · ${Math.floor(held.get(king))} of ${GOAL_TIME}`,
    );
    sub.classList.toggle("low", !!who && held.get(king) > GOAL_TIME - 5);
  }
}
// What this player carries, and for how long.
function carrying(me) {
  const el = $("#boon"),
    kind = BOONS[me?.boon || 0];
  if (!el) return;
  if (el.dataset.kind !== (kind || "")) {
    el.dataset.kind = kind || "";
    el.innerHTML = kind ? `<b>${BOON[kind].name}</b><i></i>` : "";
    if (kind) el.style.setProperty("--b", BOON[kind].css);
  }
  if (kind)
    el.lastChild.style.transform = `scaleX(${clamp01(me.boonFor / BOON_TIME[me.boon])})`;
}
function myEvents(ev, me, p) {
  if (ev & EV.JUMP)
    me.vy > 9
      ? (audio.play("spring", 0.9), fx.dust(p, 5, 0xffffff))
      : audio.any(["woosh1", "woosh2"], 0.35);
  if (ev & EV.DIVE) audio.play("woosh1", 0.8, 0.8);
  if (ev & EV.LAND) {
    audio.play("thud", 0.3);
    fx.dust(p, 9);
    cam.dip = -0.16;
  }
  if (me.dive > 0.35 && me.dive < 0.72) fx.dust(p, 1, 0xf2ece0);
  audio.dunk(me.down > 0 ? 1 : 0);
  // Shoves and tackles arrive from the server, hazards from prediction.
  const struck = me.stun > 0.2 && !(wasStun > 0);
  wasStun = me.stun;
  if (ev & EV.HIT || struck)
    (audio.any(["slam01", "slam02", "slam03"], 1),
      audio.play("crowd_ooh", 0.6),
      (cam.shake = 0.5),
      input.rumble(0.8, 260),
      audio.duck(0.5, 0.6),
      (uHype.value = 1.2),
      fx.dust(p, 9));
  if (ev & EV.SPLASH)
    (audio.any(["splash1", "splash2"], 1),
      audio.play("crowd_ooh", 0.35),
      input.rumble(0.5, 200),
      fx.splash(p.x, p.z, sea),
      commentary.fell(net.id));
  if (ev & EV.EGG)
    (audio.play("crowd_ooh", 0.5),
      banner(
        "CRACKED!",
        ev & EV.DIVE
          ? "Dives break the egg"
          : ev & EV.LAND
            ? "That was too long a drop"
            : "That was a hard knock",
        1600,
      ));
  if (ev & EV.GIFT) {
    const kind = BOON[BOONS[me.boon]];
    audio.play("coin", 0.6, 1.1);
    fx.burst({ x: p.x, y: p.y + 1, z: p.z }, 22, kind.hex, 5);
    banner(kind.name, kind.text, 1100);
  }
  if (ev & EV.SAVED) {
    audio.play("bell", 0.7, 0.7);
    fx.burst({ x: p.x, y: p.y + 1, z: p.z }, 40, 0x7ab4ff, 8);
    banner("SAVED", "The shield took it", 1100);
  }
  if (ev & EV.CP) {
    const gap =
      app.round?.mode === "trial" ? trial.split(me.cp, net.tick) : null;
    audio.play("bell", 0.5, 1.25);
    banner(
      net.course.egg ? "NEW NEST" : "CHECKPOINT",
      gap === null ? "" : `${gap < 0 ? "−" : "+"}${Math.abs(gap).toFixed(2)} s`,
      1100,
    );
  }
}
const pulling = () => net.course?.type === "tug",
  kicking = () => net.course?.type === "football";
// In a tug of war a tap answers at once, on the tick it counts for.
function sample() {
  const i = input.sample();
  if (i.jump && pulling() && net.me?.rope && net.tick > 0 && !app.results)
    rope.press(net.tick);
  return i;
}
function haul(dt, tick) {
  const crew = [];
  for (const m of app.lobby.members) {
    const p = m.id === net.id ? net.me : net.ghosts.get(m.id)?.p,
      person = people.get(m.id);
    if (!p?.rope || !person) continue;
    person.visible = true;
    crew.push({ slot: m.slot, person, me: m.id === net.id });
  }
  rope.update(dt, {
    tick,
    state: readState(net.game || [0, 0, -1, 0]),
    crew,
    audio,
    fx,
  });
}
// Everyone on the pitch, the way football wants them.
const squad = (list) =>
  app.lobby.members.flatMap((m) => {
    const q = list.get(m.id);
    return q && !q.st.out
      ? [
          {
            ...q,
            id: m.id,
            slot: m.slot,
            name: m.name,
            dance: m.look?.dance,
            me: m.id === net.id,
            person: people.get(m.id),
          },
        ]
      : [];
  });
function kickabout(dt, tick, list) {
  const showing = foot.showing(tick);
  if (showing) {
    for (const per of people.values()) {
      hide(per);
      // Nobody cheers before the ball is in.
      if (!foot.rolled) per.play(null);
    }
    foot.rolled = true;
    foot.play(dt, tick, (id, st, sec) =>
      drawPerson(people.get(id), st, st, sec, id, net.tick),
    );
  } else {
    foot.rolled = false;
    foot.update(dt, {
      net,
      tick,
      bodies: squad(list),
      input,
      audio,
      fx,
      camera,
      banner,
    });
  }
  if (net.serverTick < -3 * TICK && !app.results) return flyover();
  foot.camera(camera, dt, net.me && list.get(net.id));
  env.follow(
    v.set(showing ? foot.aim.x * 0.7 : foot.cam?.x || 0, net.course.topY, 0),
  );
}
function playFrame(dt) {
  input.steerCamera(dt, net.me);
  const ev = net.update(dt, sample),
    me = net.me,
    tick = net.tick + net.acc;
  sea = net.world.water(tick);
  mesh.update(net.world, tick, dt);
  fx.hazards(net.world, net.tick, audio, camera.position);
  if (app.act === "podium") return stand(dt);
  let focus = null;
  const pitch = kicking() ? new Map() : null,
    // The replay draws everybody a little while ago.
    then = pitch && foot.showing(tick);
  if (pulling()) haul(dt, tick);
  if (me) {
    const p = net.lerp(me, net.prev, net.err),
      per = people.get(net.id);
    pitch?.set(net.id, { st: me, x: p.x, z: p.z });
    if (then) wasStun = me.stun;
    else if (!me.rope) drawPerson(per, me, p, dt, net.id, net.tick);
    else if (per) placeTag(per, net.id, per.root.position, !app.results);
    if (!me.out) focus = p;
    myEvents(ev, me, p);
  }
  // Spectators and anyone who arrived mid-round have no body on the course.
  carrying(app.results ? null : me);
  if (app.round?.mode === "trial" && me) {
    trial.note(me, net.tick);
    const g = trial.pose(tick),
      per = people.get(GHOST);
    if (per)
      g
        ? drawPerson(per, { ...g.st, egg: 1 }, g, dt, GHOST, net.tick)
        : hide(per);
  }
  for (const [id, per] of people)
    if (id !== GHOST && !net.ghosts.has(id) && !(me && id === net.id))
      hide(per);
  const watch = [];
  for (const [id, g] of net.ghosts) {
    const p = net.lerp(g.p, g.prev, g.err),
      per = people.get(id);
    // The server decides about eggs, a rival's guessed knocks do not.
    g.p.egg = g.flags & 64;
    pitch?.set(id, { st: g.p, x: p.x, z: p.z });
    if (then) {
      g.events = 0;
      continue;
    }
    if (!g.p.rope) drawPerson(per, g.p, p, dt, id, net.tick);
    else if (per) placeTag(per, id, per.root.position, !app.results);
    if (g.events && per) strike(g.events, per.root.position);
    if (g.events & 8 && !app.results) commentary.fell(id);
    g.events = 0;
    if (!g.p.out && !g.p.done) watch.push([id, p]);
  }
  for (const id of net.world.touched.keys())
    if (!fx.seen.has(id)) {
      fx.seen.add(id);
      const q = net.course.parts[id];
      if (q?.door)
        (audio.play("slam03", 1, 1.1, { x: q.p[0], y: q.p[1], z: q.p[2] }),
          fx.dust({ x: q.p[0], y: q.p[1] - 0.8, z: q.p[2] }, 12, 0xb79a72),
          // Splinters fly.
          fx.burst({ x: q.p[0], y: q.p[1], z: q.p[2] }, 18, 0xa67c4e, 6.5));
    }
  parcels(dt, tick);
  // The last twenty seconds.
  const rest = (net.endAt - net.serverTick) / TICK;
  if (!net.course.music)
    audio.hurry(
      !alone() && !pulling() && net.tick > 0 && rest < 20 && rest > 0,
    );
  remarks(dt, rest, me);
  if (pitch) return kickabout(dt, tick, pitch);
  if (net.serverTick < -3 * TICK && !app.results) return flyover();
  if (pulling()) {
    rope.camera(camera, dt, {
      mySide: member(net.id)?.team ?? null,
      aspect: camera.aspect,
    });
    return env.follow(v.set(0, net.course.topY, 0));
  }
  const over = !focus || (me?.done && net.tick > me.done + 150),
    el = $("#watch");
  if (over && watch.length) {
    watch.sort((a, b) => a[1].z - b[1].z);
    // Stay with one rival, even when others overtake, until asked to switch.
    let at = watch.findIndex((w) => w[0] === watching);
    if (watchNext) at = (at + watchNext) % watch.length;
    const w = watch[Math.max(0, at)];
    watching = w[0];
    focus = w[1];
    if (el)
      label(
        el,
        `Watching ${member(w[0])?.name || ""}${input.touch ? " · tap for next" : " · Tab for next"}`,
      );
  } else if (el) label(el, "");
  watchNext = 0;
  if (focus && arcade.shoot(focus, dt)) return env.follow(cam.t);
  if (!focus)
    focus = me
      ? { x: me.x, y: Math.max(sea + 1, me.y), z: me.z }
      : { x: 0, y: net.course.topY, z: 0 };
  chase(focus, dt);
}
const CALM = matchMedia("(prefers-reduced-motion: reduce)").matches,
  clamp01 = (x) => Math.max(0, Math.min(1, x));
const label = (el, text) => el.textContent !== text && (el.textContent = text);
// Before the start: round an arena, or from the finish back to the line.
function flyover() {
  const st = net.serverTick,
    k = Math.max(0, Math.min(1, (st + 8 * TICK) / (5 * TICK))),
    e = k * k * (3 - 2 * k),
    c = net.course;
  if (kicking()) {
    foot.flight(camera, e);
    return env.follow(v.set(0, c.topY, 0));
  }
  if (c.arena)
    (v2.set(
      Math.sin(e * 2.4 + 0.6) * 24,
      c.topY + 9 - e * 3,
      Math.cos(e * 2.4 + 0.6) * 24,
    ),
      v.set(0, c.topY - 1, 0));
  else {
    const z = c.endZ * (1 - e) - 6 * e;
    v2.set(
      9 * (1 - e * 0.7),
      c.topY + (3 - c.topY) * e + 9 - e * 3,
      z + 12 * e + 8,
    );
    v.set(0, c.topY + (2.4 - c.topY) * e, z - 14);
  }
  camera.position.copy(v2);
  camera.lookAt(v);
  cam.snap = true;
  env.follow(v);
}
function chase(f, dt) {
  // Room for a whole rickshaw, seen over its roof.
  const far = net.course.rumble ? 3.6 : 0,
    dist = (view.w < view.h ? 6.2 : 4.9) + far,
    cp = Math.cos(input.pitch),
    fy = Math.max(f.y, sea + 0.3);
  if (cam.snap) (cam.t.set(f.x, fy, f.z), (cam.snap = false));
  if (cam.t.distanceTo(v.set(f.x, fy, f.z)) > 9) cam.t.copy(v);
  cam.t.x = damp(cam.t.x, f.x, 22, dt);
  cam.t.y = damp(cam.t.y, fy, 9, dt);
  cam.t.z = damp(cam.t.z, f.z, 22, dt);
  const sx = Math.sin(input.yaw),
    cz = Math.cos(input.yaw);
  camera.position.set(
    cam.t.x - sx * cp * dist - cz * 0.35,
    Math.max(
      sea + 0.6,
      cam.t.y + 1.5 + far * 0.5 + Math.sin(input.pitch) * dist,
    ),
    cam.t.z - cz * cp * dist + sx * 0.35,
  );
  cam.shake = Math.max(0, cam.shake - dt * 1.4);
  cam.dip = damp(cam.dip || 0, 0, 8, dt);
  // A dive, a belt or a spring pulls the view open for a moment.
  const me = net.me,
    fast = me && !me.out ? Math.hypot(me.vx, me.vz, Math.max(0, me.vy)) : 0;
  cam.rush = damp(cam.rush || 0, CALM ? 0 : clamp01((fast - 6.6) / 3), 6, dt);
  const fov = (view.w < view.h ? 78 : 62) + 7 * cam.rush;
  if (Math.abs(camera.fov - fov) > 0.02) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  if (!CALM) camera.position.y += cam.dip;
  const s = CALM ? 0 : cam.shake * cam.shake * 0.5;
  v.set(
    cam.t.x - cz * 0.35 + (Math.random() - 0.5) * s,
    cam.t.y + 1.35 + (Math.random() - 0.5) * s,
    cam.t.z + sx * 0.35,
  );
  camera.lookAt(v);
  env.follow(cam.t);
  unblock(cam.t);
}
// Nobody stands between the camera and the one it follows.
function unblock(f) {
  const { x, z } = camera.position,
    dx = f.x - x,
    dz = f.z - z,
    long = Math.hypot(dx, dz);
  for (const per of people.values()) {
    const p = per.root.position,
      k = ((p.x - x) * dx + (p.z - z) * dz) / long,
      side = Math.abs((p.x - x) * dz - (p.z - z) * dx) / long;
    if (
      per.root.visible &&
      k > -0.4 &&
      k < long - 0.7 &&
      side < 0.55 &&
      Math.abs(p.y - f.y) < 1.8
    )
      hide(per);
  }
}
// The same people and hazards, a little while ago.
function replayFrame(dt) {
  const more = replay.update(dt),
    slow = dt * replay.slow,
    { tick } = replay;
  sea = net.world.water(tick);
  mesh.update(net.world, tick, slow);
  fx.hazards(net.world, Math.floor(tick), audio, camera.position);
  for (const [id, per] of people) {
    const st = replay.people.get(id);
    if (!st) {
      hide(per);
      continue;
    }
    drawPerson(per, st, st, slow, id, tick);
    const now = (st.stun ? 2 : 0) | (st.down ? 8 : 0);
    strike(now & ~(per.was ?? now), per.root.position);
    per.was = now;
  }
  replay.camera(camera, camera.aspect);
  const hero = replay.people.get(replay.hero);
  if (hero) env.follow(v.set(hero.x, Math.max(hero.y, sea), hero.z));
  if (!more) endReplay();
}
// How much of the screen the results cover, so that the podium stays in view.
let panel = {},
  measured = 0;
function covered(now) {
  if (now < measured) return panel;
  measured = now + 400;
  const box = $("#ui section")?.getBoundingClientRect();
  panel = !box
    ? {}
    : view.w > view.h
      ? { right: Math.min(0.5, (view.w - box.left) / view.w) }
      : { bottom: Math.min(0.6, (view.h - box.top) / view.h) };
  return panel;
}
function stand(dt) {
  for (const per of people.values()) hide(per);
  podium.update(dt, { fx, audio });
  podium.camera(camera, camera.aspect, covered(performance.now()));
  env.follow(v.fromArray(podiumSpot(net.course, sea).p));
}
function stageFrame(dt, now) {
  mesh.update(stageWorld, (now / 16.7) % 1e6, dt);
  const lob = app.screen === "lobby",
    a = Math.sin(now / 9000) * 0.12,
    portrait = view.w < view.h;
  // Looking back down +Z from the start line, contestants face the lens.
  if (lob)
    (camera.position.set(a * 3, 4, portrait ? -14.5 : -11.2),
      // Centre the line-up in the space left of the settings panel.
      camera.lookAt(
        portrait
          ? 0
          : (-330 / view.w) *
              6.2 *
              camera.aspect *
              Math.tan((camera.fov * Math.PI) / 360),
        3.15,
        -5,
      ));
  else
    (camera.position.set(-0.2 + a, 3.75, portrait ? -11 : -9.7),
      camera.lookAt(portrait ? -1.15 : 0.35, portrait ? 2.9 : 3.3, -6.4));
  // An open wardrobe brings the contestant closer and turns them around.
  const turned = lob ? 0 : stageView(camera, dt);
  camera.updateMatrixWorld();
  for (const [id, p] of people) {
    if (!p.stage) continue;
    if (!p.act && !trying && Math.random() < dt * 0.04)
      p.play(["wave", "stretch", "clap"][Math.floor(Math.random() * 3)]);
    p.update(dt, { speed: 0, air: false, vy: 0 });
    const [x, y, z, yaw] = p.stage;
    p.place(x, y, z, yaw + turned, y);
    placeTag(p, id, { x, y: y - 0.07, z }, lob && !app.results);
  }
  env.follow(v.set(0, 2.4, -6));
  if (festival?.fireworks && !CALM && now > nextRocket) {
    nextRocket = now + 1600 + Math.random() * 2200;
    rocket(2, 26);
  }
}
let nextRocket = 0;
// Somewhere in the sky over there.
function rocket(y, z) {
  const p = {
    x: (Math.random() - 0.5) * 30,
    y: y + 9 + Math.random() * 7,
    z: z + (Math.random() - 0.5) * 8,
  };
  fx.firework(p.x, p.y, p.z, 1 + Math.random() * 0.5);
  audio.play("cannon", 0.16, 1.5);
}
// Who leads, and when time runs out: for the commentator.
function remarks(dt, rest, me) {
  if (alone() || app.results || net.tick < 0) return;
  if (rest < 20 && rest > 18 && !me?.done) commentary.say("hurry");
  if (net.course.type !== "race" || net.tick < 4 * TICK) return;
  if (net.course.duo) return;
  let best = me && !me.done && !me.guard ? net.id : null,
    z = best ? me.z : 1e9;
  for (const [id, g] of net.ghosts) {
    if (g.guard) continue;
    if (g.p.done) return;
    if (g.p.z < z) ((z = g.p.z), (best = id));
  }
  if (me?.done) return;
  if (best) commentary.leader(best, dt);
}
// The countdown: n seconds to go, 0 is the start.
function count(n, was) {
  if (n > 0) return (banner(n, "", 900), audio.play("bell", 0.7, 1));
  if (was !== 1) return;
  if (kicking()) {
    const team = member(net.id)?.team;
    banner(
      "KICK-OFF!",
      team == null
        ? ""
        : `You play for ${TEAMS[team].name}, ${team ? "← to the left" : "to the right →"}`,
      1500,
    );
  } else banner(pulling() ? "PULL!" : "GO!", "", 900);
  audio.play(kicking() ? "whistle" : "gong", kicking() ? 0.5 : 0.8);
  audio.play("applause", 0.35);
  commentary.say("go");
  uHype.value = 1.3;
}
let last = performance.now(),
  slot = 0,
  frames = 0,
  fpsAt = last,
  slowFor = 0,
  patience = 4,
  raisedAt = -1e9;
// Whoever is out of view is not drawn at all, and far away the round shadow
// under their feet will do. The margin leaves room for a long shadow.
const seen = new THREE.Frustum(),
  viewing = new THREE.Matrix4(),
  reach = new THREE.Sphere(new THREE.Vector3(), 4.5);
function thinOut() {
  camera.updateMatrixWorld();
  seen.setFromProjectionMatrix(
    viewing.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    ),
  );
  // Everybody during the countdown, so no shader is left for the race.
  const early = app.screen === "play" && net.tick < 0;
  for (const [id, per] of people) {
    reach.center.copy(per.root.position);
    per.tilt.visible = per.seen = early || seen.intersectsSphere(reach);
    // A little slack, so that nobody flickers on the border.
    const d = camera.position.distanceTo(per.root.position);
    per.shade(early || id === net.id || d < (per.dim ? 26 : 30));
  }
}
// What was asked for, and what this device has shown it can hold.
app.setRate = (n) => {
  if (n) store("rate", n);
  app.rate = rateFor(
    store("rate") ?? (store("saver") === "1" ? 30 : null),
    tier,
    input.touch,
  );
  pace = app.rate;
  app.saver = app.rate === 30;
};
let pace = 60,
  hz = 60,
  gaps = [],
  called = 0;
app.setRate();
let shadowTurn = 0,
  fps = 60,
  manual = !!store("quality");
function frame(now) {
  requestAnimationFrame(frame);
  // The rhythm of the screen itself, whatever is drawn.
  if (now - called > 2 && now - called < 40)
    gaps.push(now - called) > 90 && gaps.shift();
  called = now;
  // Never more than was asked for.
  if (now < slot - 2.5) return;
  const step = 1000 / pace;
  slot = Math.max(slot + step, now - step);
  const dt = Math.min(0.1, (now - last) / 1000);
  // Loading and shader stalls say nothing about steady speed: start over.
  if (now - last > 200 || document.hidden)
    ((frames = 0), (fpsAt = now), (slowFor = Math.max(0, slowFor)));
  last = now;
  if (document.hidden) return;
  // Light tiers redraw the shadow map every other frame.
  if (!renderer.shadowMap.autoUpdate)
    renderer.shadowMap.needsUpdate =
      ++shadowTurn % Math.max(1, Math.round(pace / 30)) === 0;
  uTime.value += dt;
  uHype.value = damp(uHype.value, app.screen === "play" ? 0.45 : 0.15, 0.5, dt);
  if (app.screen === "play" && net.world)
    app.act === "replay" ? replayFrame(dt) : playFrame(dt);
  else if (stage && !half && (app.screen === "home" || app.screen === "lobby"))
    stageFrame(dt, now);
  else return;
  weather.update(dt, camera, { audio, fx });
  fx.update(dt, camera);
  audio.listener = {
    x: camera.position.x,
    y: camera.position.y,
    z: camera.position.z,
    yaw:
      Math.atan2(cam.t.x - camera.position.x, cam.t.z - camera.position.z) +
      Math.PI,
  };
  if (tags.className !== app.screen) tags.className = app.screen;
  updateHud(now, places, count);
  updateWait(now);
  thinOut();
  if (composer) composer.render(dt);
  else renderer.render(scene, camera);
  filming?.frame(now);
  frames++;
  if (now - fpsAt > 1000) {
    fps = (frames * 1000) / (now - fpsAt);
    fpsAt = now;
    frames = 0;
    app.hz = hz = refresh(gaps);
    $("#fpsbox").textContent =
      `${Math.round(fps)} fps · ${Math.round(renderer.getPixelRatio() * 100)}% · ${renderer.info.render.calls} draws · ${Math.round(net.rtt * 1000)} ms`;
    adapt();
  }
}
function adapt() {
  if (window.__noadapt) return;
  const goal = Math.min(pace, hz),
    // Smoothness beyond 60 is not worth a blurry picture.
    floor = goal > 60 ? Math.max(0.85, tier.floor) : tier.floor;
  slowFor =
    fps < goal * 0.93
      ? Math.max(0, slowFor) + 1
      : Math.max(-60, Math.min(0, slowFor) - 1);
  if (slowFor >= 2 && goal > 60 && scale <= floor) {
    // Even frames at the next lower rate beat uneven ones.
    pace = goal > 90 ? 90 : 60;
    slowFor = 0;
  } else if (slowFor >= 2 && scale > floor) {
    scale = Math.max(floor, scale * (fps < goal * 0.67 ? 0.75 : 0.88));
    // A raise that did not hold: wait longer before trying again.
    if (performance.now() - raisedAt < 6000)
      patience = Math.min(60, patience * 2);
    slowFor = 0;
    resize();
  } else if (slowFor >= 5 && !manual && app.quality !== "low") {
    // Resolution alone was not enough: remember a lighter tier for next load,
    // and drop the most expensive feature right now.
    store("quality-hint", ORDER[ORDER.indexOf(app.quality) - 1]);
    if (renderer.shadowMap.enabled) {
      env.sun.castShadow = false;
      composer = null;
    }
    slowFor = -8;
  } else if (slowFor <= -patience && scale < 1) {
    scale = Math.min(1, scale * 1.1);
    slowFor = 0;
    raisedAt = performance.now();
    resize();
  }
}
input.onShove = () => {
  if (app.screen !== "play" || net.serverTick <= 0 || app.results) return;
  // Any button pulls on the rope.
  if (pulling()) input.jump = true;
  // Passes, asks for the ball or shoves: the server knows which.
  else if (kicking()) input.pass = true;
  else net.socket.emit("shove");
};
input.onEmote = () => emote();
input.onNext = () => watchNext++;
window.__hl = {
  app,
  arcade,
  net,
  input,
  renderer,
  scene,
  camera,
  env,
  mesh,
  weather,
  rope,
  foot,
  grinder,
  podium,
  recorder,
  get fps() {
    return fps;
  },
  get scale() {
    return scale;
  },
  get screen() {
    return app.screen;
  },
  people,
};

const hint = store("quality-hint");
if (!manual && TIERS[hint] && ORDER.indexOf(hint) < ORDER.indexOf(app.quality))
  tier = TIERS[(app.quality = hint)];
await applyTier();
requestAnimationFrame(frame);
if (!app.lobby) toMenu("home");
