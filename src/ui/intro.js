import { $, esc, store } from "./kit.js";
import { KIND, WEATHER, course } from "./labels.js";
import { progress } from "../assets.js";
import { file } from "../files.js";

// What covers the screen while something loads: the opening of the game, which
// is already in index.html, and after that a title card for the next course.
const cover = $("#cover"),
  show = $("#cover .show"),
  tip = $("#tip"),
  calm = matchMedia("(prefers-reduced-motion: reduce)");
const TIPS = [
  "A dive tackles any rival it hits.",
  "Jump first, then dive: it carries you over the widest gaps.",
  "Rain makes the boards slippery. Brake early.",
  "Crates and rocks stop cannonballs. So do other contestants.",
  "Fall in and you restart from your last checkpoint.",
  "Watch which doors the others bounce off.",
  "Every round pays coins for outfits and dances.",
  "The daily challenge is the same course for everyone.",
];
const keys = () =>
  matchMedia("(pointer: coarse)").matches
    ? []
    : ["Press Q to dive and F to shove.", "Press C to chat."];
let timer,
  from = 0,
  top = 0,
  opening = true;

// Only what this cover is waiting for counts, and the bar never runs back.
function measure() {
  const all = progress.total - from,
    part = all > 0 ? (progress.done - from) / all : 0;
  top = Math.max(top, Math.min(1, part));
  $("#bar").style.transform = `scaleX(${top.toFixed(3)})`;
  $("#percent").textContent = Math.round(top * 100);
}
progress.on = measure;

function hint(list) {
  let i = Math.floor(Math.random() * list.length);
  const next = () => {
    tip.textContent = list[i++ % list.length];
    if (!calm.matches)
      tip.animate(
        [
          { opacity: 0, transform: "translateY(6px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 350, easing: "ease-out" },
      );
  };
  clearInterval(timer);
  next();
  timer = setInterval(next, 4200);
}
// The opening: a short film cut from the game itself, which ends on the title.
// Whoever has seen it in this tab, follows an invitation, saves data or wants
// less movement goes to the title at once, and so does a slow connection.
const HIT = 3.767, // seconds into the film, where the title lands
  PATIENCE = 6000;
let film = null,
  hold = 0; // the title stays up at least until then
const stop = new AbortController(); // for a film nobody will see
let turn = 0; // counts the title cards, so a late lift() leaves a newer one be
let landed;
const titled = new Promise((ok) => (landed = ok));
// Settles when the opening is over; the menu's own sound waits for it.
let closed;
export const opened = new Promise((ok) => (closed = ok));
// Building the 3D world keeps the page too busy to start a film, so that waits
// until the film runs or is not going to, but never for long.
let begun;
export const rolling = new Promise((ok) => {
  begun = ok;
  setTimeout(ok, 2500);
});

function title(ms = 1300) {
  if (!opening || cover.dataset.act === "title") return;
  cover.dataset.act = "title";
  hold = performance.now() + ms;
  hint([...TIPS, ...keys()]);
  if (!film) stop.abort();
  landed();
  begun();
}
function skip() {
  if (!opening) return;
  if (cover.dataset.act === "title") hold = 0;
  else {
    if (film) film.currentTime = HIT;
    title(700);
  }
}
async function roll() {
  const again = sessionStorage.getItem("hl-film"),
    q = new URLSearchParams(location.search);
  if (
    again ||
    calm.matches ||
    navigator.connection?.saveData ||
    q.has("room") ||
    q.has("signin")
  )
    return title(900);
  const late = setTimeout(title, PATIENCE);
  try {
    const size = innerWidth < innerHeight ? "tall" : "wide",
      r = await fetch(file(`intro/${size}.mp4`), { signal: stop.signal });
    if (!r.ok) throw new Error("no film");
    const url = URL.createObjectURL(await r.blob());
    if (!opening || cover.dataset.act === "title") return;
    const v = document.createElement("video");
    v.playsInline = true;
    v.disableRemotePlayback = true;
    v.volume = Math.min(1, Number(store("sfx") ?? 0.8));
    v.muted = v.volume === 0;
    v.src = url;
    v.onended = v.onerror = () => title();
    // Browsers only allow sound straight away on sites they know well.
    await v.play().catch((e) => {
      if (e.name !== "NotAllowedError") throw e;
      v.muted = true;
      $("#loud").hidden = false;
      return v.play();
    });
    if (!opening || cover.dataset.act === "title") return v.pause();
    clearTimeout(late);
    film = v;
    sessionStorage.setItem("hl-film", "1");
    $("#cover .slides").append(v);
    cover.dataset.act = "film";
    begun();
    $("#skip").hidden = false;
    // A tab in the background, or a film that gets stuck, must not hold it up.
    setTimeout(title, 9000);
    const watch = () => {
      if (!opening || cover.dataset.act === "title") return;
      if (v.currentTime >= HIT) title();
      else requestAnimationFrame(watch);
    };
    watch();
  } catch {
    clearTimeout(late);
    title();
  }
}
$("#loud").onclick = (e) => {
  e.stopPropagation();
  if (film) film.muted = false;
  e.target.hidden = true;
};
cover.addEventListener("click", skip);
const key = (e) => {
  if (!opening) return removeEventListener("keydown", key);
  // On a button, Enter and Space press that button.
  const press = e.key !== "Escape" && e.target.closest?.("button");
  if (!press && !e.repeat && ["Escape", "Enter", " "].includes(e.key)) skip();
};
addEventListener("keydown", key);
function wrap() {
  opening = false;
  $("#ui").inert = false;
  $("#cover .film").hidden = true;
  const v = film;
  film = null;
  landed();
  begun();
  closed();
  if (!v) return stop.abort();
  // The last of the sound fades out under the menu.
  const from = v.volume,
    t0 = performance.now();
  const id = setInterval(() => {
    const left = 1 - (performance.now() - t0) / 700;
    v.volume = Math.max(0, from * left);
    if (left > 0) return;
    clearInterval(id);
    v.pause();
    v.remove();
    URL.revokeObjectURL(v.src);
  }, 40);
}
$("#ui").inert = true; // nothing behind the film can be reached yet
roll();

// The card for a round: its picture, name, and what to expect.
export function raise(info) {
  if (opening) wrap();
  turn++;
  delete cover.dataset.leaving;
  cover.dataset.act = "title";
  from = progress.done;
  top = 0;
  const c = info && course(info.course);
  cover.dataset.kind = c ? "course" : "plain";
  $("#cover .slides").innerHTML =
    c && c.id !== "practice"
      ? `<img src="${file(c.plan ? "intro/1-wide.webp" : `shots/${c.id}.webp`)}" alt="">`
      : '<img src="/share.jpg" alt="" class="soft">';
  if (c) {
    const line = [
      info.mode === "daily"
        ? "Daily challenge"
        : info.mode === "trial"
          ? "Time trial"
          : info.rounds > 1
            ? `Round ${info.round} of ${info.rounds}`
            : "",
      c.egg ? "Egg race" : KIND[c.type],
      info.weather && info.weather !== "clear" ? WEATHER[info.weather] : "",
    ];
    show.innerHTML = `<small>${[...new Set(line)].filter(Boolean).join(" · ")}</small><h1>${esc(c.name)}</h1><p>${esc(c.blurb)}</p>`;
  } else show.innerHTML = "<small>Get ready</small><h1>Headlong</h1>";
  measure();
  hint([...TIPS, ...keys()]);
  cover.className = "";
}
export async function lift() {
  if (cover.className === "off" || cover.dataset.leaving) return;
  if (opening) {
    const mine = turn;
    cover.dataset.leaving = "1";
    // Loaded before the film has even begun: do not wait for it.
    if (cover.dataset.act === "wait")
      await Promise.race([rolling, new Promise((ok) => setTimeout(ok, 1200))]);
    if (cover.dataset.act === "wait") title();
    await titled;
    while (mine === turn && performance.now() < hold)
      await new Promise((ok) => setTimeout(ok, 50));
    if (mine !== turn) return; // a round began in the meantime
    delete cover.dataset.leaving;
    wrap();
  }
  clearInterval(timer);
  top = 1;
  $("#bar").style.transform = "scaleX(1)";
  $("#percent").textContent = "100";
  cover.className = "off";
  // Out of sight: nothing there has to move or stay in memory any longer.
  setTimeout(() => {
    if (cover.className === "off") $("#cover .slides").innerHTML = "";
  }, 900);
}
