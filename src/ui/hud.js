import { SOLO, app, member } from "../app.js";
import { MEDALS, NAMES, bestTrial } from "../trial.js";
import { account } from "../account.js";
import { $, clock, nth } from "./kit.js";
import { ICON, KIND, WEATHER } from "./labels.js";
import { bindTalk, talkButton } from "./talk.js";
import { TICK } from "../../shared/sim.js";
import { TEAMS } from "../../shared/catalog.js";
// Everything on screen while a round is running.
export const mode = () => app.round?.mode;
const alone = () => SOLO.includes(mode());

// actions: {menu, again, watch}
export function hud(course, actions) {
  const { round, input } = app,
    ui = $("#ui"),
    kind =
      mode() === "daily"
        ? "Daily challenge"
        : mode() === "trial"
          ? "Time trial"
          : round.rounds > 1
            ? `Round ${round.round} of ${round.rounds}`
            : KIND[course.type],
    sky = course.weather === "clear" ? "" : ` · ${WEATHER[course.weather]}`,
    rope = course.type === "tug",
    kick = course.type === "football",
    raid = course.type === "kabaddi",
    guard = member(app.net.id)?.guard,
    ride = course.rumble,
    stall = course.type === "gallery";
  lesson = null;
  countdown = -99;
  ui.className = `hud ${course.type}`;
  ui.innerHTML = `<div class="top"><div id="place"></div><div class="mid"><div id="time"></div>${course.boss || raid ? '<div id="hp"><i></i></div>' : ""}<div id="sub"></div></div><div class="corner">${alone() ? `<button id="again" aria-label="Start over">${ICON.again}</button>` : talkButton()}<button id="menu" aria-label="Settings">${ICON.menu}</button></div></div>
  ${course.arena || mode() === "practice" ? "" : '<div id="track"><i></i></div>'}${mode() === "mela" ? `<div id="lamps">${"<i></i>".repeat(app.lobby.members.length)}</div>` : ""}<div id="feed"></div><div id="boon"></div><div id="coach" aria-live="polite"></div><div id="banner"></div><div id="intro"><small>${kind}${sky}</small><h2>${guard ? "You are a guard" : course.name}</h2><p>${guard ? "Wait on your landing and shove back whoever comes. You cannot finish, and you do not have to." : course.blurb}</p></div><div id="watch"></div>
  ${rope ? '<div id="rope"></div>' : ""}${kick ? '<div id="pitch"></div>' : ""}
  ${stall || ride ? '<div id="aim"></div>' : ""}
  ${stall ? (input.touch ? '<div class="pads gun"><button class="t-shove">Shoot</button></div>' : '<div class="keys"><kbd>Mouse</kbd> aim <kbd>Click</kbd> or <kbd>Space</kbd> shoot <kbd>C</kbd> chat</div>') : ride ? (input.touch ? '<div class="reach"></div><div class="stick"><i></i></div><div class="pads gun"><button class="t-shove">Splash</button><button class="t-dive">Boost</button></div>' : '<div class="keys"><kbd>WASD</kbd> drive <kbd>Mouse</kbd> aim <kbd>Click</kbd> or <kbd>F</kbd> splash <kbd>Space</kbd> boost</div>') : input.touch ? `<div class="reach"></div><div class="stick"><i></i></div><div class="pads">${kick ? '<button class="t-burst">Sprint</button>' : ""}<button class="t-shove">${raid ? "Grab" : "Shove"}</button><button class="t-dive">Dive</button><button class="t-jump">${rope ? "Pull" : "Jump"}</button></div>` : rope ? "" : '<div class="keys"><kbd>WASD</kbd> run <kbd>Space</kbd> jump <kbd>Q</kbd> dive <kbd>F</kbd> shove' + (alone() ? "" : " <kbd>C</kbd> chat") + "</div>"}`;
  $("#watch").onclick = actions.watch;
  $("#menu").onclick = actions.menu;
  if ($("#again")) $("#again").onclick = actions.again;
  bindTalk();
  input.bindTouch(ui);
}
export function say(html) {
  const f = $("#feed");
  if (!f) return;
  const d = document.createElement("div");
  d.innerHTML = html;
  f.prepend(d);
  while (f.children.length > 4) f.lastChild.remove();
  setTimeout(() => d.remove(), 5000);
}
let bannerTimer;
export function banner(big, small = "", ms = 2600) {
  const b = $("#banner");
  if (!b) return;
  b.innerHTML = `<b>${big}</b><span>${small}</span>`;
  b.className = "";
  void b.offsetWidth;
  b.className = "on";
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => (b.className = ""), ms);
}
// The warm-up explains one move at a time and points at its button.
let lesson = null;
const LESSONS = {
  run: [
    "Run",
    "Your left thumb steers. Drag anywhere else to look around.",
    "<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to run. The mouse looks around.",
  ],
  jump: [
    "Jump",
    "Tap Jump right at the edge.",
    "<kbd>Space</kbd> right at the edge.",
  ],
  dive: [
    "Jump, then dive",
    "Too wide for a jump. Tap Dive while you are in the air.",
    "Too wide for a jump. <kbd>Q</kbd> while you are in the air.",
  ],
  shove: [
    "Shove",
    "Someone is in your way. Get close and tap Shove.",
    "Someone is in your way. Get close, then <kbd>F</kbd>.",
  ],
  finish: ["Last bit", "Run through the finish.", "Run through the finish."],
};
function coach(course, me) {
  const at = course.steps.find((s) => me.z > s.z)?.id || "finish";
  if (me.done || at === lesson) return;
  const first = lesson === null;
  lesson = at;
  const [big, thumb, keys] = LESSONS[at],
    el = $("#coach");
  el.innerHTML = `<b>${big}</b><span>${app.input.touch ? thumb : keys}</span>`;
  el.className = "";
  void el.offsetWidth;
  el.className = "on";
  for (const k of ["jump", "dive", "shove"])
    $(".t-" + k)?.classList.toggle(
      "pulse",
      k === at || (at === "dive" && k === "jump"),
    );
  if (!first) app.audio.play("bell", 0.45, 1.3);
}
export const step = () => lesson;

let nextAt = 0,
  countdown = -99;
const mmss = (s) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
// places: finishing positions by id. onCount(n) runs as the countdown passes.
export function updateHud(now, places, onCount) {
  if (now < nextAt || app.screen !== "play" || app.results) return;
  const el = $("#time"),
    { net } = app;
  if (!el) return;
  nextAt = now + 100;
  const t = net.serverTick,
    c = net.course,
    me = net.me,
    teams = app.round.teams,
    left = Math.max(0, (net.endAt - Math.max(0, t)) / TICK);
  if (mode() === "trial") {
    const best = bestTrial(c.id),
      ran = me?.done ? me.done / TICK : Math.max(0, t / TICK),
      goal = (MEDALS[c.id] || []).findLastIndex((s) => !best || s < best);
    el.textContent = t < 0 ? "" : clock(ran);
    $("#sub").textContent = [
      app.trial.rival &&
        `${app.trial.rival.name} ${clock(app.trial.rival.time)}`,
      best && `Your best ${clock(best)}`,
      goal >= 0 && `${NAMES[goal]} ${clock(MEDALS[c.id][goal])}`,
    ]
      .filter(Boolean)
      .join(" · ");
  } else if (mode() === "daily") {
    const best = account.profile?.daily,
      ran = me?.done ? me.done / TICK : Math.max(0, t / TICK);
    el.textContent = t < 0 ? "" : clock(ran);
    $("#sub").textContent =
      best?.last === app.round.date && best.best
        ? `Your best ${clock(best.best)}`
        : "";
  } else if (mode() === "practice") {
    if (me && t > 0) coach(c, me);
  } else {
    el.textContent = t < 0 ? "" : mmss(left);
    el.classList.toggle("low", left < 15);
  }
  const all = [...net.ghosts]
    .filter(([, g]) => !g.guard)
    .map(([id, g]) => ({ id, p: g.p }));
  if (me && !me.guard) all.push({ id: net.id, p: me });
  const place = $("#place"),
    inside = all.filter((a) => !a.p.out);
  if (alone() || c.type === "tug" || c.type === "football")
    place.textContent = "";
  // main.js writes the seconds.
  else if (
    c.crown ||
    c.boss ||
    c.duo ||
    c.catch ||
    c.court ||
    c.type === "gallery"
  );
  else if (me?.guard) place.innerHTML = `<b>${app.knocks || 0}</b> stopped`;
  else if (c.survival)
    place.innerHTML = teams
      ? [0, 1]
          .map(
            (s) =>
              `<b style="color:${TEAMS[s].css}">${inside.filter((a) => member(a.id)?.team === s).length}</b>`,
          )
          .join(" – ") + " left"
      : `<b>${inside.length}</b> left`;
  else {
    all.sort(
      (a, b) =>
        (b.p.done ? 1 : 0) - (a.p.done ? 1 : 0) ||
        // Finishers keep the place they earned while they jog to a stop.
        (a.p.done ? (places[a.id] || 0) - (places[b.id] || 0) : 0) ||
        (a.p.out ? 1 : 0) - (b.p.out ? 1 : 0) ||
        a.p.z - b.p.z,
    );
    const i = all.findIndex((a) => a.id === net.id);
    place.innerHTML = i < 0 ? "Watching" : `<b>${i + 1}</b>/${all.length}`;
    // Knockout: is this good enough?
    const { keep } = app.round,
      inn = all.filter((a) => a.p.done).length;
    place.classList.toggle("bad", keep > 0 && i >= keep);
    if (keep > 0 && t > 0 && !c.tide)
      $("#sub").textContent = me?.done
        ? "You are through"
        : `First ${keep} go through${inn ? ` · ${keep - inn} left` : ""}`;
  }
  const lamps = $("#lamps");
  if (lamps) {
    const on = app.lobby.members.filter(
      (m) => !m.gone && !all.find((a) => a.id === m.id)?.p.out,
    ).length;
    [...lamps.children].forEach((e, k) => (e.className = k < on ? "" : "off"));
  }
  const track = $("#track");
  if (track) {
    while (track.children.length < all.length + 1)
      track.append(document.createElement("s"));
    all.forEach((a, k) => {
      const e = track.children[k + 1],
        team = member(a.id)?.team;
      e.style.left =
        Math.max(0, Math.min(1, (a.p.z + 6) / (c.finishZ + 6))) * 100 + "%";
      e.className = a.id === net.id ? "me" : a.p.out ? "gone" : "";
      e.style.background =
        teams && team != null && a.id !== net.id ? TEAMS[team].css : "";
    });
  }
  if (c.tide && me && !me.out && t > 0) {
    const over = me.y - net.world.water(net.tick);
    $("#sub").textContent = me.done
      ? "Safe and dry"
      : `Water ${Math.max(0, over).toFixed(1)} m below you`;
    $("#sub").classList.toggle("low", over < 1.6 && !me.done);
  }
  const n = Math.ceil(-t / TICK);
  $("#intro").className = t < -3 * TICK ? "on" : "";
  if (n !== countdown) {
    if (n >= 0 && n <= 3) onCount(n, countdown);
    countdown = n;
  }
}
export const placeBanner = (d, small) =>
  banner(d.place === 1 ? "FIRST!" : `${nth(d.place)} PLACE`, small);
