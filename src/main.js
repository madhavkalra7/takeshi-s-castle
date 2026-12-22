import * as THREE from "three";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-700.css";
import "./style.css";
import { COURSES, buildCourse, courseInfo } from "../shared/courses.js";
import { EV, TICK } from "../shared/sim.js";
import { TIERS, ORDER, detect } from "./quality.js";
import { progress } from "./assets.js";
import { Environment, uTime, uHype } from "./world.js";
import { CourseMesh } from "./coursemesh.js";
import { Person, AVATARS } from "./people.js";
import { Fx } from "./fx.js";
import { Audio } from "./audio.js";
import { Input } from "./input.js";
import { Net } from "./net.js";
import { pwa } from "./pwa.js";

const $ = (s, r = document) => r.querySelector(s),
  esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ui = $("#ui"),
  tags = $("#tags"),
  canvas = $("#view");
const store = (k, v) =>
  v === undefined
    ? localStorage.getItem("hl-" + k)
    : localStorage.setItem("hl-" + k, v);
let tierName = detect(),
  tier = TIERS[tierName];

// Renderer ----------------------------------------------------------------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: tier.msaa && !tier.post,
    powerPreference: "high-performance",
    stencil: false,
  });
} catch (e) {
  $("#cover").innerHTML =
    "<b>HEADLONG</b><p>This browser could not start WebGL 2. Turn on hardware acceleration, then reload.</p>";
  throw e;
}
// Filmic curve plus a light grade (saturation and contrast) in the same step,
// so the look costs nothing extra on weak graphics chips.
THREE.ShaderChunk.tonemapping_pars_fragment =
  THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    "vec3 CustomToneMapping( vec3 color ) { return color; }",
    `vec3 CustomToneMapping( vec3 color ) {
      vec3 c = ACESFilmicToneMapping( color );
      float l = dot( c, vec3( .2126, .7152, .0722 ) );
      c = max( mix( vec3( l ), c, 1.16 ), 0. );
      c = mix( c, c * c * ( 3. - 2. * c ), .28 );
      return c * mix( vec3( .97, 1., 1.05 ), vec3( 1.03, 1.005, .96 ), smoothstep( 0., .6, l ) );
    }`,
  );
renderer.toneMapping = THREE.CustomToneMapping;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 1500);
const env = new Environment(renderer, scene),
  mesh = new CourseMesh(scene),
  fx = new Fx(scene),
  audio = new Audio(),
  input = new Input(canvas),
  net = new Net();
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
  camera.aspect = w / h;
  camera.fov = w < h ? 78 : 62;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);
addEventListener("resize", resize);
async function applyTier() {
  renderer.shadowMap.enabled = tier.shadow > 0;
  renderer.shadowMap.type = tier.pbr
    ? THREE.PCFSoftShadowMap
    : THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = tier.pbr;
  env.shadows(tier.shadow);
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
let lobby = null,
  screen = "boot",
  building = 0,
  stage = null,
  people = new Map(),
  round = null,
  results = null,
  watching = 0,
  watchNext = 0,
  places = [],
  countdown = -99;
let avatar = Math.max(
  0,
  Math.min(
    AVATARS.length - 1,
    parseInt(store("avatar") ?? Math.floor(Math.random() * AVATARS.length)) ||
      0,
  ),
);
const member = (id) => lobby?.members.find((m) => m.id === id);
let toastTimer;
function toast(t) {
  const el = $("#toast");
  el.textContent = t;
  el.className = "on";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ""), 3200);
}
progress.on = (v) => ($("#bar").style.width = v * 100 + "%");
const cover = (on) => ($("#cover").className = on ? "" : "off");

async function setPeople(list) {
  const keep = new Set(list.map((m) => m.id));
  for (const [id, p] of people)
    if (!keep.has(id) || p.avatar !== list.find((m) => m.id === id).avatar)
      (p.dispose(), p.tag.remove(), people.delete(id));
  const jobs = [];
  for (const m of list) {
    let p = people.get(m.id);
    if (!p) {
      p = new Person(scene, m.avatar);
      p.tag = document.createElement("div");
      p.tag.className = "tag";
      tags.append(p.tag);
      p.visible = false;
      people.set(m.id, p);
      p.ready = p.load(tier.chars, tier.shadow > 0, !tier.pbr).catch(() => {});
    }
    p.tag.textContent = m.name + (m.online === false ? " · away" : "");
    p.tag.classList.toggle("me", m.id === net.id);
    jobs.push(p.ready);
  }
  await Promise.all(jobs);
}

// Scenery is built strictly one at a time; a build nobody wants is skipped.
let queue = Promise.resolve();
function construct(course, token) {
  const job = queue.then(
    () =>
      token === building &&
      Promise.all([env.build(course, tier), mesh.build(course, tier)]),
  );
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

async function startRound(info) {
  const token = ++building;
  round = info;
  results = null;
  stage = null;
  places = [];
  screen = "loading";
  closeModal();
  const first = info.round === 1;
  cover(true);
  document.exitPointerLock?.();
  const course = net.begin(info);
  try {
    await Promise.all([construct(course, token), setPeople(lobby.members)]);
  } catch (e) {
    console.error(e);
    toast("Some assets failed to load. Check your connection.");
  }
  if (token !== building) return;
  fx.reset(course);
  renderer.compile(scene, camera);
  for (const p of people.values()) p.play(null);
  input.yaw = Math.PI;
  input.pitch = 0.3;
  input.active = true;
  pwa.awake(true);
  input.jump = input.dive = false;
  watching = watchNext = 0;
  countdown = -99;
  screen = "play";
  audio.music(
    course.survival ? "survival" : course.id === "longhaul" ? "final" : "race",
  );
  audio.crowd(0.55);
  if (first) audio.play("horn", 0.5);
  hud(course);
  if (results) (net.freeze(), (input.active = false), showResults(results));
  cover(false);
}
async function toMenu(kind) {
  pwa.awake(false);
  input.active = false;
  document.exitPointerLock?.();
  net.reset();
  round = results = null;
  audio.music("menu");
  audio.crowd(0.18);
  screen = kind;
  if (kind === "home") home();
  else lobbyUI();
  await showStage();
  if (screen !== kind) return;
  for (const p of people.values()) p.play(null);
  await stageCast();
  if (screen === kind) cover(false);
}
async function stageCast() {
  if (screen === "home") await setPeople([{ id: -1, name: "", avatar }]);
  else if (screen === "lobby" && lobby) await setPeople(lobby.members);
  let i = 0;
  const n = people.size;
  for (const p of people.values()) {
    p.visible = true;
    const row = Math.floor(i / 6),
      cols = Math.min(6, n - row * 6);
    p.stage =
      screen === "home"
        ? [-1.15, 2.4, -6.4, Math.PI + 0.28]
        : [
            ((i % 6) - (cols - 1) / 2) * 1.05 + (row % 2) * 0.4,
            2.4,
            -5.4 + row * 1.5,
            Math.PI,
          ];
    i++;
  }
}

// Networking --------------------------------------------------------------
const session = (v) =>
  v === undefined
    ? JSON.parse(sessionStorage.getItem("hl-seat") || "null")
    : v
      ? sessionStorage.setItem("hl-seat", JSON.stringify(v))
      : sessionStorage.removeItem("hl-seat");
async function enter(mode, extra = {}) {
  audio.unlock();
  audio.play("click", 0.6);
  if (!net.socket.connected)
    return toast("Still connecting to the server. Try again in a second.");
  const name = ($("#name")?.value || store("name") || "Player").trim();
  store("name", name);
  const r = await net.request("enter", { mode, name, avatar, ...extra });
  if (r.error) return toast(r.error);
  accept(r);
  if (mode === "solo") {
    const s = await net.request("start");
    if (s.error) toast(s.error);
  }
}
function accept(r) {
  net.id = r.id;
  lobby = r.lobby;
  session({ code: lobby.code, token: r.token });
  history.replaceState({}, "", "?room=" + lobby.code);
  closeModal();
  if (r.round) startRound(r.round);
  else toMenu("lobby");
}
function leave() {
  net.socket.emit("leave");
  session(null);
  lobby = null;
  history.replaceState({}, "", location.pathname);
  closeModal();
  toMenu("home");
}
const S = net.socket;
S.on("connect", async () => {
  net.probe();
  document.body.classList.remove("offline");
  // An invite link to a different room wins over an old seat in this tab.
  const s = session(),
    asked = new URLSearchParams(location.search).get("room");
  if (s && (lobby || !asked || asked.toUpperCase() === s.code)) {
    const r = await net.request("enter", { mode: "resume", ...s });
    if (!r.error) return accept(r);
    session(null);
    if (lobby)
      (toast("Your seat expired while you were offline."),
        (lobby = null),
        toMenu("home"));
  }
});
for (const e of ["disconnect", "connect_error"])
  S.on(e, () => document.body.classList.add("offline"));
S.on(
  "replaced",
  () => (
    session(null),
    (lobby = null),
    toast("This seat was opened in another tab."),
    toMenu("home")
  ),
);
S.on(
  "closed",
  (m) => (session(null), (lobby = null), toast(m), toMenu("home")),
);
S.on("lobby", (l) => {
  lobby = l;
  if (screen === "lobby") (lobbyUI(), stageCast());
  else if (screen === "play") setPeople(l.members);
});
S.on("round", (r) => startRound(r));
S.on("s", (s) => net.snapshot(s));
S.on("finish", (d) => {
  const m = member(d.id);
  places[d.id] = d.place;
  say(
    `<b>${d.place}${["st", "nd", "rd"][d.place - 1] || "th"}</b> ${esc(m?.name)} <i>${clock(d.time)}</i>`,
  );
  people.get(d.id)?.play(d.place < 4 ? "cheer" : "clap", true);
  uHype.value = 1.4;
  if (d.place < 4 || d.id === net.id)
    fx.confetti(
      0,
      net.course.topY + 3,
      net.course.finishZ - 1,
      d.id === net.id ? 140 : 60,
    );
  audio.play("applause", d.id === net.id ? 0.8 : 0.35);
  if (d.id === net.id) {
    audio.play(d.place < 4 ? "fanfare" : "win", 0.6);
    const key = "best-" + net.course.id,
      best = +store(key) || Infinity,
      record = d.time < best;
    if (record) store(key, d.time);
    banner(
      d.place === 1
        ? "FIRST!"
        : `${d.place}${["st", "nd", "rd"][d.place - 1] || "th"} PLACE`,
      clock(d.time) +
        (record
          ? best < 1e9
            ? " · NEW PERSONAL BEST"
            : " · FIRST FINISH"
          : ""),
    );
  }
});
S.on("out", (d) => {
  say(`${esc(member(d.id)?.name)} is out · <b>${d.left}</b> left`);
  if (d.id === net.id) banner("SPLASHED OUT", `${d.left} still standing`);
  audio.play("crowd_ooh", 0.5);
});
S.on("shove", (d) => {
  const p = people.get(d.from);
  if (p) p.shoveT = 0.3;
  audio.any(["woosh1", "woosh2"], 1, 1, p?.root.position);
  if (d.to) audio.any(["hit01", "hit02"], 0.9, 1, p?.root.position);
});
S.on("emote", (id) => people.get(id)?.play("wave"));
S.on("results", (r) => {
  results = r;
  results.until = performance.now() + r.wait * 1000;
  net.freeze();
  input.active = false;
  document.exitPointerLock?.();
  audio.crowd(0.9);
  audio.play("applause", 0.7);
  setTimeout(() => results === r && screen === "play" && showResults(r), 1100);
});
S.on("tolobby", () => toMenu("lobby"));

// Menus -------------------------------------------------------------------
// Buttons that depend on the phone: shown only where they really work.
const phoneButtons = () =>
  (pwa.canInstall ? '<button class="install">Install</button>' : "") +
  (pwa.canFill
    ? `<button class="fill">${pwa.full ? "Exit full screen" : "Full screen"}</button>`
    : "");
function bindPhone(root = document) {
  root
    .querySelectorAll(".fill")
    .forEach((b) => (b.onclick = () => pwa.toggleFull()));
  root.querySelectorAll(".install").forEach(
    (b) =>
      (b.onclick = async () => {
        if (await pwa.install()) return;
        modal(
          "<h2>Install HEADLONG</h2><p>On iPhone and iPad this puts the game on your home screen, where it opens without the browser bars.</p><dl><dt>1</dt><dd>Tap the Share button in Safari.</dd><dt>2</dt><dd>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</dd><dt>3</dt><dd>Open HEADLONG from the home screen and turn the phone sideways.</dd></dl>",
        );
      }),
  );
}
pwa.onChange(() => {
  document
    .querySelectorAll(".phone")
    .forEach((e) => (e.innerHTML = phoneButtons()));
  bindPhone();
});
const label = (id) =>
  id === "random"
    ? "Random course"
    : id === "show"
      ? "Full show"
      : courseInfo(id).name;
function home() {
  const code = new URLSearchParams(location.search).get("room") || "";
  ui.className = "home";
  ui.innerHTML = `<section class="hero"><h1>HEADLONG</h1><p>Twelve contestants. Fourteen obstacle courses. One very cold lake.</p>
  <label for="name">Your name</label><input id="name" maxlength="16" autocomplete="nickname" value="${esc(store("name") || "")}" placeholder="Player">
  <div class="row"><button class="go" id="solo">Play vs bots</button><button id="quick">Quick match</button></div>
  <div class="row"><button id="create">Create room</button><form id="join"><input id="code" maxlength="5" placeholder="CODE" aria-label="Room code" value="${esc(code)}"><button>Join</button></form></div></section>
  <section class="wardrobe"><button id="prev" aria-label="Previous contestant">‹</button><span>Contestant ${avatar + 1} of ${AVATARS.length}</span><button id="next" aria-label="Next contestant">›</button></section>
  <nav><button id="courses">Courses</button><button id="help">How to play</button><button id="settings">Settings</button><span class="phone">${phoneButtons()}</span></nav>`;
  bindPhone(ui);
  $("#solo").onclick = soloDialog;
  $("#quick").onclick = () => enter("quick");
  $("#create").onclick = () => enter("create");
  $("#join").onsubmit = (e) => (
    e.preventDefault(),
    enter("join", { code: $("#code").value })
  );
  $("#help").onclick = help;
  $("#settings").onclick = settings;
  $("#courses").onclick = () =>
    modal(
      `<h2>Courses</h2><div class="grid">${COURSES.map((c) => card(c)).join("")}</div>`,
    );
  const turn = (d) => {
    avatar = (avatar + d + AVATARS.length) % AVATARS.length;
    store("avatar", avatar);
    audio.play("click", 0.5);
    $(".wardrobe span").textContent =
      `Contestant ${avatar + 1} of ${AVATARS.length}`;
    stageCast().then(() => [...people.values()][0]?.play("wave"));
  };
  $("#prev").onclick = () => turn(-1);
  $("#next").onclick = () => turn(1);
}
const card = (c, on, tag = "div") =>
  `<${tag} class="card ${on ? "on" : ""}" data-map="${c.id}">${c.id === "show" || c.id === "random" ? `<i class="art">${c.id === "show" ? "5" : "?"}</i>` : `<img src="/game/shots/${c.id}.webp" alt="" loading="lazy">`}<b>${c.name}</b><small>${c.type === "race" ? "Race" : c.type === "survival" ? "Last one standing" : c.type}${+store("best-" + c.id) ? ` · best ${clock(+store("best-" + c.id))}` : ""}</small><p>${c.blurb}</p></${tag}>`;
const EXTRA = [
  {
    id: "show",
    name: "Full show",
    type: "5 rounds, points add up",
    blurb: "Three races, a survival round and the finale.",
  },
  {
    id: "random",
    name: "Random course",
    type: "Surprise",
    blurb: "Let the draw decide.",
  },
];
function mapGrid(cur) {
  return `<div class="grid">${[...EXTRA, ...COURSES].map((c) => card(c, c.id === cur, "button")).join("")}</div>`;
}
const toSettings = (id) =>
  id === "show" ? { mode: "show" } : { mode: "single", map: id };
function soloDialog() {
  let level = store("level") || "normal";
  modal(
    `<h2>Play vs bots</h2><div class="seg" role="group" aria-label="Bot difficulty">${["easy", "normal", "hard"].map((d) => `<button data-d="${d}" class="${d === level ? "on" : ""}">${d}</button>`).join("")}</div>${mapGrid()}`,
  );
  document.querySelectorAll("[data-d]").forEach(
    (b) =>
      (b.onclick = () => {
        level = b.dataset.d;
        store("level", level);
        document
          .querySelectorAll("[data-d]")
          .forEach((x) => x.classList.toggle("on", x === b));
      }),
  );
  document.querySelectorAll("#modal [data-map]").forEach(
    (b) =>
      (b.onclick = () =>
        enter("solo", {
          settings: {
            ...toSettings(b.dataset.map),
            bots: 11,
            difficulty: level,
          },
        })),
  );
}
function lobbyUI() {
  const s = lobby.settings,
    host = lobby.host === net.id,
    cur = s.mode === "show" ? "show" : s.map,
    humans = lobby.members.length;
  ui.className = "lobby";
  ui.innerHTML = `<header><button id="leave">Leave</button><button id="copy" title="Copy invite link"><small>Room code · tap to copy invite</small>${lobby.code}</button><button id="settings">Settings</button></header>
  <aside><h2>${label(cur)}</h2><p>${cur === "show" ? EXTRA[0].blurb : cur === "random" ? EXTRA[1].blurb : courseInfo(cur).blurb}</p>
  ${
    host
      ? `<button id="pick">Change course</button>
  <div class="line"><span>Bots</span><button data-b="-1" aria-label="Fewer bots">−</button><b>${Math.min(s.bots, 12 - humans)}</b><button data-b="1" aria-label="More bots">+</button></div>
  <div class="seg">${["easy", "normal", "hard"].map((d) => `<button data-d="${d}" class="${d === s.difficulty ? "on" : ""}">${d}</button>`).join("")}</div>
  <label class="check"><input type="checkbox" id="pub" ${lobby.isPublic ? "checked" : ""}> Let anyone join through Quick match</label>
  <button class="go" id="start">Start</button>`
      : `<p>${esc(member(lobby.host)?.name || "The host")} picks the course and starts the match.</p>`
  }
  <small>${humans} of 12 players here${s.bots ? `, up to ${Math.min(s.bots, 12 - humans)} bots join at the start` : ""}</small></aside>`;
  $("#leave").onclick = leave;
  $("#settings").onclick = settings;
  $("#copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(
        location.origin + "/?room=" + lobby.code,
      );
      toast("Invite link copied.");
    } catch {
      toast("Share this code: " + lobby.code);
    }
  };
  if (!host) return;
  const send = (d) =>
    net.request("settings", d).then((r) => r.error && toast(r.error));
  $("#pick").onclick = () => {
    modal(`<h2>Choose a course</h2>${mapGrid(cur)}`);
    document
      .querySelectorAll("#modal [data-map]")
      .forEach(
        (b) =>
          (b.onclick = () => (send(toSettings(b.dataset.map)), closeModal())),
      );
  };
  ui.querySelectorAll("[data-b]").forEach(
    (b) =>
      (b.onclick = () =>
        send({
          bots: Math.max(
            0,
            Math.min(11, Math.min(s.bots, 12 - humans) + +b.dataset.b),
          ),
        })),
  );
  ui.querySelectorAll("[data-d]").forEach(
    (b) => (b.onclick = () => send({ difficulty: b.dataset.d })),
  );
  $("#pub").onchange = (e) => send({ isPublic: e.target.checked });
  $("#start").onclick = async (e) => {
    e.target.disabled = true;
    audio.play("gong", 0.5);
    const r = await net.request("start");
    if (r.error) (toast(r.error), (e.target.disabled = false));
  };
}
function modal(html) {
  $("#modal").innerHTML =
    `<div class="sheet" role="dialog" aria-modal="true"><button class="x" aria-label="Close">×</button>${html}</div>`;
  $("#modal").className = "on";
  $("#modal .x").onclick = closeModal;
  $("#modal").onclick = (e) => e.target.id === "modal" && closeModal();
}
function closeModal() {
  $("#modal").className = "";
  $("#modal").innerHTML = "";
}
addEventListener("keydown", (e) => e.key === "Escape" && closeModal());
function help() {
  modal(
    `<h2>How to play</h2><dl>${input.touch ? "<dt>Move</dt><dd>Left thumb stick. Drag anywhere else to turn the camera.</dd><dt>Jump, dive, shove</dt><dd>The buttons on the right. A dive stretches a jump and tackles anyone it hits. Shove works when a rival is right in front of you.</dd>" : `<dt>Move</dt><dd>WASD or arrow keys. The mouse turns the camera.</dd><dt>Jump</dt><dd>Space</dd><dt>Dive</dt><dd>Q or right click. A dive stretches a jump and tackles anyone it hits, but you slide on landing.</dd><dt>Shove</dt><dd>F or left click, when a rival is right in front of you.</dd><dt>Wave</dt><dd>T</dd><dt>Watch others</dt><dd>Tab, once you have finished or been knocked out. On a phone, tap the name.</dd>`}</dl><p>In races, fall in and you restart from your last checkpoint. In survival rounds, one splash and you are out. Gamepads and touch screens work too.</p>`,
  );
}
function settings() {
  modal(`<h2>Settings</h2><label>Graphics</label><div class="seg">${ORDER.map((q) => `<button data-q="${q}" class="${q === tierName ? "on" : ""}">${q}</button>`).join("")}</div><p>Resolution adapts on its own to hold 60 fps.</p>
  ${[
    ["music", "Music", audio.vol.music, 1],
    ["sfx", "Sound effects", audio.vol.sfx, 1],
    ["sens", "Camera speed", input.sens, 2.5],
  ]
    .map(
      ([k, n, v, m]) =>
        `<label for="r-${k}">${n}</label><input type="range" id="r-${k}" min="${k === "sens" ? 0.2 : 0}" max="${m}" step=".05" value="${v}">`,
    )
    .join("")}
  <div class="phone">${phoneButtons()}</div><label class="check"><input type="checkbox" id="fps" ${store("fps") === "1" ? "checked" : ""}> Show frame rate</label>${lobby ? '<button id="quit">Leave match</button>' : ""}`);
  document
    .querySelectorAll("[data-q]")
    .forEach(
      (b) =>
        (b.onclick = () => (store("quality", b.dataset.q), location.reload())),
    );
  $("#r-music").oninput = (e) => audio.set("music", +e.target.value);
  $("#r-sfx").oninput = (e) => audio.set("sfx", +e.target.value);
  $("#r-sens").oninput = (e) => (
    (input.sens = +e.target.value),
    store("sens", input.sens)
  );
  $("#fps").onchange = (e) => (
    store("fps", e.target.checked ? "1" : "0"),
    document.body.classList.toggle("fps", e.target.checked)
  );
  bindPhone($("#modal"));
  if (lobby) $("#quit").onclick = leave;
}
document.body.classList.toggle("fps", store("fps") === "1");
document.body.append(
  Object.assign(document.createElement("div"), { id: "fpsbox" }),
);

// HUD ---------------------------------------------------------------------
const clock = (s) =>
  s == null
    ? "–"
    : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
function hud(course) {
  ui.className = "hud";
  ui.innerHTML = `<div class="top"><div id="place"></div><div id="time"></div><button id="menu" aria-label="Settings">☰</button></div>
  ${course.survival ? "" : '<div id="track"><i></i></div>'}<div id="feed"></div><div id="banner"></div><div id="intro"><small>${round.rounds > 1 ? `Round ${round.round} of ${round.rounds}` : course.survival ? "Last one standing" : "Race"}</small><h2>${course.name}</h2><p>${course.blurb}</p></div><div id="watch"></div>
  ${input.touch ? '<div class="stick"><i></i></div><div class="pads"><button class="t-shove">Shove</button><button class="t-dive">Dive</button><button class="t-jump">Jump</button></div>' : '<div class="keys"><kbd>WASD</kbd> run <kbd>Space</kbd> jump <kbd>Q</kbd> dive <kbd>F</kbd> shove</div>'}`;
  $("#watch").onclick = () => watchNext++;
  $("#menu").onclick = () => (document.exitPointerLock?.(), settings());
  input.bindTouch(ui);
}
function say(html) {
  const f = $("#feed");
  if (!f) return;
  const d = document.createElement("div");
  d.innerHTML = html;
  f.prepend(d);
  while (f.children.length > 4) f.lastChild.remove();
  setTimeout(() => d.remove(), 5000);
}
let bannerTimer;
function banner(big, small = "", ms = 2600) {
  const b = $("#banner");
  if (!b) return;
  b.innerHTML = `<b>${big}</b><span>${small}</span>`;
  b.className = "";
  void b.offsetWidth;
  b.className = "on";
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => (b.className = ""), ms);
}
function showResults(r) {
  const next = r.final ? "Back to the lobby in" : "Next round in";
  ui.className = "results";
  ui.innerHTML = `<section><small>${r.rounds > 1 ? (r.final ? "Final standings" : `After round ${r.round} of ${r.rounds}`) : label(r.course)}</small><h2>${esc((r.rounds > 1 && r.final ? [...r.table].sort((a, b) => b.score - a.score) : r.table)[0].name)} wins${r.rounds > 1 && r.final ? " the show" : ""}</h2><table>${(r.rounds > 1 ? [...r.table].sort((a, b) => b.score - a.score) : r.table).map((m, i) => `<tr class="${m.id === net.id ? "me" : ""}"><td>${i + 1}</td><td><img src="/game/thumbs/${AVATARS[m.avatar]}.webp" alt=""></td><td>${esc(m.name)}</td><td>${r.survival ? (m.time ? "out at " + clock(m.time) : "survived") : m.time ? clock(m.time) : "did not finish"}</td><td>+${m.gained}</td>${r.rounds > 1 ? `<td><b>${m.score}</b></td>` : ""}</tr>`).join("")}</table><p>${next} <span id="wait"></span></p></section>`;
}
let hudAt = 0;
function updateHud(now) {
  if (now < hudAt || screen !== "play" || results) return;
  hudAt = now + 100;
  const t = net.serverTick,
    c = net.course,
    me = net.me;
  if (!$("#time")) return;
  const left = Math.max(0, (net.endAt - Math.max(0, t)) / TICK);
  $("#time").textContent =
    t < 0
      ? ""
      : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`;
  $("#time").classList.toggle("low", left < 15);
  const all = [...net.ghosts].map(([id, g]) => ({ id, p: g.p }));
  if (me) all.push({ id: net.id, p: me });
  if (c.survival)
    $("#place").innerHTML = `<b>${all.filter((a) => !a.p.out).length}</b> left`;
  else {
    all.sort(
      (a, b) =>
        (b.p.done ? 1 : 0) - (a.p.done ? 1 : 0) ||
        // Finishers keep the place they earned while they jog to a stop.
        (a.p.done ? (places[a.id] || 0) - (places[b.id] || 0) : 0) ||
        a.p.z - b.p.z,
    );
    const i = all.findIndex((a) => a.id === net.id);
    $("#place").innerHTML =
      i < 0 ? "Watching" : `<b>${i + 1}</b>/${all.length}`;
    const tr = $("#track");
    while (tr.children.length < all.length + 1)
      tr.append(document.createElement("s"));
    all.forEach((a, k) => {
      const e = tr.children[k + 1];
      e.style.left =
        Math.max(0, Math.min(1, (a.p.z + 6) / (c.finishZ + 6))) * 100 + "%";
      e.className = a.id === net.id ? "me" : "";
    });
  }
  const n = Math.ceil(-t / TICK);
  $("#intro").className = t < -3 * TICK ? "on" : "";
  if (n !== countdown) {
    if (n > 0 && n <= 3) (banner(n, "", 900), audio.play("bell", 0.7, 1));
    else if (n === 0 && countdown === 1) {
      banner("GO!", "", 900);
      audio.play("gong", 0.8);
      audio.play("applause", 0.35);
      uHype.value = 1.3;
    }
    countdown = n;
  }
}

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
function floorBelow(p) {
  let best = -99;
  if (!net.world) return 2.4;
  for (const q of net.world.around(p.x, p.z)) {
    if (q.hit || q.pass || q.low > p.y) continue;
    const o = net.world.poseAt(q, net.tick);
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
function drawPerson(per, st, pos, dt, id) {
  if (!per) return;
  const hidden = st.out || (st.down > 0 && pos.y < -0.6);
  per.visible = !hidden;
  if (hidden) return void (per.tag.style.display = "none");
  const rx = st.vx - (st.ground ? st.gx || 0 : 0),
    rz = st.vz - (st.ground ? st.gz || 0 : 0);
  per.yaw ??= st.yaw;
  per.yaw +=
    Math.atan2(Math.sin(st.yaw - per.yaw), Math.cos(st.yaw - per.yaw)) *
    (1 - Math.exp(-16 * dt));
  per.airT = st.ground ? 0 : (per.airT || 0) + dt;
  const speed = Math.hypot(rx, rz);
  // Distant bodies move every frame but are posed on every third.
  per.owed = (per.owed || 0) + dt;
  per.turn = ((per.turn ?? id) + 1) % 3;
  if (
    id === net.id ||
    !per.turn ||
    camera.position.distanceTo(per.root.position) < 14
  ) {
    per.update(per.owed, {
      speed: st.done ? speed * 0.8 : speed,
      air: per.airT > 0.07,
      vy: st.vy,
      dive: st.dive > 0,
      stun: st.stun > 0.05,
    });
    per.owed = 0;
  }
  if (per.shoveT > 0)
    ((per.shoveT -= dt),
      (per.tilt.rotation.x += Math.sin((per.shoveT / 0.3) * Math.PI) * 0.35));
  const fl = floorBelow(pos);
  per.place(pos.x, pos.y, pos.z, per.yaw, fl);
  // Footfalls follow the animation, so they land with the feet.
  const half = Math.floor(per.phase * 2);
  if (half !== per.half && per.airT < 0.07 && speed > 2.5) {
    const at = per.root.position;
    audio.any(
      ["step", "wood01", "wood02", "wood03"],
      id === net.id ? 0.22 : 0.16,
      0.9 + Math.random() * 0.3,
      at,
    );
    if (tier.shadow) fx.dust(at, 1);
  }
  per.half = half;
  v.set(pos.x, pos.y + 2.12, pos.z).project(camera);
  const d = camera.position.distanceTo(per.root.position),
    show =
      id !== net.id &&
      v.z < 1 &&
      Math.abs(v.x) < 1.1 &&
      d < 42 &&
      screen === "play" &&
      !results;
  per.tag.style.display = show ? "" : "none";
  if (show) {
    per.tag.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2) * innerWidth}px,${((1 - v.y) / 2) * innerHeight}px)`;
    per.tag.style.opacity = Math.min(1, (42 - d) / 12);
  }
}
function ghostEvents(g, per) {
  if (!g.events || !per) return;
  const e = g.events,
    at = per.root.position;
  g.events = 0;
  if (e & 8)
    (fx.splash(at.x, at.z),
      audio.any(["splash1", "splash2", "splash3"], 1, 1, at));
  if (e & 2)
    (audio.any(["slam01", "slam02", "hit01"], 1, 1, at), fx.dust(at, 6));
}
let wasStun = 0;
function playFrame(dt, now) {
  const ev = net.update(dt, () => input.sample()),
    me = net.me,
    tick = net.tick + net.acc;
  mesh.update(net.world, tick, dt);
  fx.hazards(net.world, net.tick, audio, camera.position);
  let focus = null;
  if (me) {
    const p = net.lerp(me, net.prev, net.err);
    drawPerson(people.get(net.id), me, p, dt, net.id);
    if (!me.out) focus = p;
    if (ev & EV.JUMP)
      me.vy > 9
        ? (audio.play("spring", 0.9), fx.dust(p, 5, 0xffffff))
        : audio.any(["woosh1", "woosh2"], 0.35);
    if (ev & EV.DIVE) audio.play("woosh1", 0.8, 0.8);
    if (ev & EV.LAND) (audio.play("thud", 0.4), fx.dust(p, 5));
    // Shoves and tackles arrive from the server, hazards from prediction.
    const struck = me.stun > 0.2 && !(wasStun > 0);
    wasStun = me.stun;
    if (ev & EV.HIT || struck)
      (audio.any(["slam01", "slam02", "slam03"], 1),
        audio.play("crowd_ooh", 0.6),
        (cam.shake = 0.5),
        (uHype.value = 1.2),
        fx.dust(p, 9));
    if (ev & EV.SPLASH)
      (audio.any(["splash1", "splash2"], 1),
        audio.play("crowd_ooh", 0.45),
        fx.splash(p.x, p.z));
    if (ev & EV.CP)
      (audio.play("bell", 0.5, 1.25), banner("CHECKPOINT", "", 1000));
  }
  // Spectators and anyone who arrived mid-round have no body on the course.
  for (const [id, per] of people)
    if (!net.ghosts.has(id) && !(me && id === net.id)) {
      per.visible = false;
      per.tag.style.display = "none";
    }
  const watch = [];
  for (const [id, g] of net.ghosts) {
    const p = net.lerp(g.p, g.prev, g.err);
    drawPerson(people.get(id), g.p, p, dt, id);
    ghostEvents(g, people.get(id));
    if (!g.p.out && !g.p.done) watch.push([id, p]);
  }
  for (const id of net.world.touched.keys())
    if (!fx.seen.has(id)) {
      fx.seen.add(id);
      const q = net.course.parts[id];
      if (q.door)
        (audio.play("slam03", 1, 1.1, { x: q.p[0], y: q.p[1], z: q.p[2] }),
          fx.dust({ x: q.p[0], y: q.p[1] - 0.8, z: q.p[2] }, 12, 0xb79a72));
    }
  const st = net.serverTick;
  // Camera: flyover, then a chase camera, then spectating.
  if (st < -3 * TICK && !results) {
    const k = Math.max(0, Math.min(1, (st + 8 * TICK) / (5 * TICK))),
      e = k * k * (3 - 2 * k),
      c = net.course;
    if (c.survival)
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
        z + 12 * e + 8 - 0 * e,
      );
      v.set(0, c.topY + (2.4 - c.topY) * e, z - 14);
    }
    camera.position.copy(v2);
    camera.lookAt(v);
    cam.snap = true;
    env.follow(v);
    return;
  }
  const meDone = !focus || (me?.done && net.tick > me.done + 150);
  if (meDone && watch.length) {
    watch.sort((a, b) => a[1].z - b[1].z);
    // Stay with one rival, even when others overtake, until asked to switch.
    let at = watch.findIndex((w) => w[0] === watching);
    if (watchNext) at = (at + watchNext) % watch.length;
    watchNext = 0;
    const w = watch[Math.max(0, at)];
    watching = w[0];
    focus = w[1];
    const el = $("#watch");
    if (el)
      el.textContent = `Watching ${member(w[0])?.name || ""}${input.touch ? " · tap for next" : " · Tab for next"}`;
  } else {
    watchNext = 0;
    if ($("#watch")) $("#watch").textContent = "";
  }
  if (!focus)
    focus = me
      ? { x: me.x, y: Math.max(1, me.y), z: me.z }
      : { x: 0, y: net.course.topY, z: 0 };
  chase(focus, dt);
}
function chase(f, dt) {
  const dist = innerWidth < innerHeight ? 6.2 : 4.9,
    cp = Math.cos(input.pitch),
    fy = Math.max(f.y, 0.3);
  if (cam.snap) (cam.t.set(f.x, fy, f.z), (cam.snap = false));
  if (cam.t.distanceTo(v.set(f.x, fy, f.z)) > 9) cam.t.copy(v);
  cam.t.x = damp(cam.t.x, f.x, 22, dt);
  cam.t.y = damp(cam.t.y, fy, 9, dt);
  cam.t.z = damp(cam.t.z, f.z, 22, dt);
  const sx = Math.sin(input.yaw),
    cz = Math.cos(input.yaw);
  camera.position.set(
    cam.t.x - sx * cp * dist - cz * 0.35,
    Math.max(0.6, cam.t.y + 1.5 + Math.sin(input.pitch) * dist),
    cam.t.z - cz * cp * dist + sx * 0.35,
  );
  cam.shake = Math.max(0, cam.shake - dt * 1.4);
  const s = cam.shake * cam.shake * 0.5;
  v.set(
    cam.t.x - cz * 0.35 + (Math.random() - 0.5) * s,
    cam.t.y + 1.35 + (Math.random() - 0.5) * s,
    cam.t.z + sx * 0.35,
  );
  camera.lookAt(v);
  env.follow(cam.t);
}
function stageFrame(dt, now) {
  mesh.update(stageWorld, (now / 16.7) % 1e6, dt);
  const lob = screen === "lobby",
    a = Math.sin(now / 9000) * 0.12,
    portrait = innerWidth < innerHeight;
  for (const p of people.values()) {
    if (!p.stage) continue;
    if (!p.act && Math.random() < dt * 0.04)
      p.play(["wave", "stretch", "clap"][Math.floor(Math.random() * 3)]);
    p.update(dt, { speed: 0, air: false, vy: 0 });
    p.place(
      p.stage[0],
      p.stage[1],
      p.stage[2],
      p.stage[3] + (lob ? 0 : 0),
      p.stage[1],
    );
    if (lob) {
      v.set(p.stage[0], p.stage[1] + 2.05, p.stage[2]).project(camera);
      p.tag.style.display = "";
      p.tag.style.opacity = 1;
      p.tag.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2) * innerWidth}px,${((1 - v.y) / 2) * innerHeight}px)`;
    } else p.tag.style.display = "none";
  }
  // Looking back down +Z from the start line, contestants face the lens.
  if (lob)
    (camera.position.set(a * 3, 4, portrait ? -14.5 : -11.2),
      // Centre the line-up in the space left of the settings panel.
      camera.lookAt(
        portrait
          ? 0
          : (-330 / innerWidth) *
              6.2 *
              camera.aspect *
              Math.tan((camera.fov * Math.PI) / 360),
        3.15,
        -5,
      ));
  else
    (camera.position.set(-0.2 + a, 3.75, portrait ? -11 : -9.7),
      camera.lookAt(portrait ? -1.15 : 0.35, portrait ? 2.9 : 3.3, -6.4));
  env.follow(v.set(0, 2.4, -6));
}
let last = performance.now(),
  slot = 0,
  frames = 0,
  fpsAt = last,
  slowFor = 0,
  patience = 4,
  raisedAt = -1e9;
const STEP = 1000 / 60;
let shadowTurn = 0,
  fps = 60,
  manual = !!store("quality");
function frame(now) {
  requestAnimationFrame(frame);
  // Hard 60 fps cap on faster displays.
  if (now < slot - 2.5) return;
  slot = Math.max(slot + STEP, now - STEP);
  const dt = Math.min(0.1, (now - last) / 1000);
  // Loading and shader stalls say nothing about steady speed: start over.
  if (now - last > 200 || document.hidden)
    ((frames = 0), (fpsAt = now), (slowFor = Math.max(0, slowFor)));
  last = now;
  if (document.hidden) return;
  // Light tiers redraw the shadow map every other frame.
  if (!renderer.shadowMap.autoUpdate)
    renderer.shadowMap.needsUpdate = ++shadowTurn % 2 === 0;
  uTime.value += dt;
  uHype.value = damp(uHype.value, screen === "play" ? 0.45 : 0.15, 0.5, dt);
  if (screen === "play" && net.world) playFrame(dt, now);
  else if (stage && (screen === "home" || screen === "lobby"))
    stageFrame(dt, now);
  else return;
  fx.update(dt, camera);
  audio.listener = {
    x: camera.position.x,
    y: camera.position.y,
    z: camera.position.z,
    yaw:
      Math.atan2(cam.t.x - camera.position.x, cam.t.z - camera.position.z) +
      Math.PI,
  };
  updateHud(now);
  if (results && $("#wait"))
    $("#wait").textContent = Math.max(
      0,
      Math.ceil((results.until - now) / 1000),
    );
  if (composer) composer.render(dt);
  else renderer.render(scene, camera);
  frames++;
  if (now - fpsAt > 1000) {
    fps = (frames * 1000) / (now - fpsAt);
    fpsAt = now;
    frames = 0;
    $("#fpsbox").textContent =
      `${Math.round(fps)} fps · ${Math.round(renderer.getPixelRatio() * 100)}% · ${renderer.info.render.calls} draws · ${Math.round(net.rtt * 1000)} ms`;
    adapt();
  }
}
function adapt() {
  if (window.__noadapt) return;
  slowFor =
    fps < 56
      ? Math.max(0, slowFor) + 1
      : Math.max(-60, Math.min(0, slowFor) - 1);
  if (slowFor >= 2 && scale > tier.floor) {
    scale = Math.max(tier.floor, scale * (fps < 40 ? 0.75 : 0.88));
    // A raise that did not hold: wait longer before trying again.
    if (performance.now() - raisedAt < 6000)
      patience = Math.min(60, patience * 2);
    slowFor = 0;
    resize();
  } else if (slowFor >= 5 && !manual && tierName !== "low") {
    // Resolution alone was not enough: remember a lighter tier for next load,
    // and drop the most expensive feature right now.
    store("quality-hint", ORDER[ORDER.indexOf(tierName) - 1]);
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
input.onShove = () =>
  screen === "play" &&
  net.serverTick > 0 &&
  !results &&
  net.socket.emit("shove");
input.onEmote = () => net.socket.emit("emote");
input.onNext = () => watchNext++;
window.__hl = {
  net,
  input,
  renderer,
  scene,
  camera,
  env,
  mesh,
  get fps() {
    return fps;
  },
  get scale() {
    return scale;
  },
  get screen() {
    return screen;
  },
  people,
};

const hint = store("quality-hint");
if (!manual && TIERS[hint] && ORDER.indexOf(hint) < ORDER.indexOf(tierName))
  ((tierName = hint), (tier = TIERS[hint]));
await applyTier();
requestAnimationFrame(frame);
if (!lobby) toMenu("home");
