import { $, clock, esc, nth } from "./kit.js";
import { BONUS, cleanLook } from "../../shared/catalog.js";
import { courseInfo } from "../../shared/courses.js";
import { dailyChallenge, dayOf } from "../../shared/daily.js";
import { bust, icon } from "./icons.js";
import { panel } from "./panel.js";
import { many, number, streak, until } from "./rules.js";
import { file } from "../files.js";

const SKY = {
  clear: "Clear day",
  night: "Night, under floodlights",
  rain: "Rain, slippery boards",
  storm: "Storm, slippery boards",
};
const date = (day) =>
  new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

export function openDaily(app) {
  let open = true,
    state = "loading",
    board = null,
    error = "",
    starting = false,
    turn = 0,
    c = dailyChallenge(dayOf(Date.now()));
  const online = () => app.net.socket?.connected !== false;
  const box = panel(
    "daily",
    "Daily challenge",
    `<div class="today"><figure></figure>
    <p class="how">Same course and same hazards for everyone, alone against the clock. Try as often as you like: your best time counts.</p>
    <dl class="mine"></dl><div class="run"></div><p class="bad" role="alert"></p><button class="act go"></button></div>
    <section class="board" aria-label="Today's board"><h3>Today's board <small></small></h3><div class="list" tabindex="0" aria-live="polite"></div><p class="fine"></p></section>`,
    () => {
      open = false;
      clearInterval(clockwork);
    },
  );
  const play = $(".act", box),
    list = $(".list", box);

  function drawCourse() {
    const i = courseInfo(c.course);
    $("figure", box).className = c.weather;
    $("figure", box).innerHTML =
      `<img src="${file(`shots/${c.course}.webp`)}" alt=""><figcaption><small>Daily challenge, ${date(c.date)}</small><h2>${i.name}</h2><span>${icon(c.weather)}${SKY[c.weather]}</span><span class="left"></span></figcaption>`;
    // A course without a picture yet shows the painted card behind it.
    $("figure img", box).onerror = (e) => e.target.remove();
    drawTime();
  }
  const drawTime = () =>
    ($(".left", box).textContent = `Ends in ${until(c.ends - Date.now())}`);
  function drawMine() {
    const me = board?.me,
      s = streak(app.profile?.daily, c.date),
      blank = "–";
    $(".mine", box).innerHTML =
      `<div><dt>Your best</dt><dd>${me ? clock(me.time) : blank}</dd></div><div><dt>Your place</dt><dd>${me ? `${nth(me.place)} <small>of ${number(Math.max(board.count, me.place))}</small>` : blank}</dd></div><div><dt>Streak</dt><dd>${app.profile ? `${s.days} <small>${s.days === 1 ? "day" : "days"}</small>` : blank}</dd></div>`;
    $(".run", box).innerHTML = app.profile
      ? `<span class="days" aria-hidden="true">${Array.from({ length: 5 }, (_, n) => `<i class="${n < s.days ? "on" : ""}"></i>`).join("")}</span><span>${
          s.done
            ? `Done for today. Come back tomorrow for <b>+${s.next} coins</b>.`
            : s.days
              ? `Finish today to make it ${s.days + 1} in a row: <b>+${s.next} coins</b>.`
              : `Finish today for <b>+${s.next} coins</b>. Every day in a row pays ${BONUS.streak} more, up to five.`
        }</span>`
      : "";
  }
  const row = (r) =>
    `<li class="${r.me ? "me" : ""}"><b>${r.place}</b>${bust(cleanLook(r.look))}<span>${esc(r.name)}${r.me ? '<span class="sr"> (you)</span>' : ""}</span><small>Level ${+r.level || 1}</small><time>${clock(r.time)}</time></li>`;
  function drawBoard() {
    $("h3 small", box).textContent = board?.count
      ? many(board.count, "player")
      : "";
    const say = (title, text, again) =>
      `<div class="say"><b>${title}</b><p>${text}</p>${again ? '<button class="again">Try again</button>' : ""}</div>`;
    if (state === "loading")
      list.innerHTML = `<p class="sr">Loading the board.</p><ol class="ghost" aria-hidden="true">${"<li><b></b><i></i><span></span><small></small><time></time></li>".repeat(9)}</ol>`;
    else if (state === "offline")
      list.innerHTML = say(
        "You are offline",
        "The daily challenge needs the server. This page fills in by itself once you are connected.",
      );
    else if (state === "error")
      list.innerHTML = say("The board did not load", esc(error), true);
    else if (!board.rows.length)
      list.innerHTML = say("Nobody has finished today", "You could be first.");
    else {
      const mine = board.me,
        listed = board.rows.some((r) => r.me),
        p = app.profile;
      list.innerHTML = `<ol>${board.rows.map(row).join("")}${
        mine && !listed
          ? `<li class="gap" aria-hidden="true">···</li>${row({ ...mine, me: true, name: p?.name || "You", level: p?.level, look: p?.look })}`
          : ""
      }</ol>`;
    }
    $(".again", list)?.addEventListener("click", load);
    const durable = board?.durable ?? app.durable;
    $(".fine", box).textContent =
      durable === false
        ? "This server keeps no long-term records: the board starts over when it restarts."
        : "";
  }
  function drawPlay() {
    const can = online() && !starting;
    play.textContent = starting
      ? "Starting…"
      : online()
        ? board?.me
          ? "Play again"
          : "Play"
        : "Waiting for the server…";
    play.setAttribute("aria-disabled", !can);
    play.classList.toggle("go", can);
  }
  const draw = () => (drawMine(), drawBoard(), drawPlay());

  async function load() {
    const mine = ++turn;
    state = online() ? "loading" : "offline";
    draw();
    if (!online()) return;
    const r = await app.net.request("daily", {});
    if (!open || mine !== turn) return;
    if (r.error || !Array.isArray(r.rows))
      ((state = online() ? "error" : "offline"),
        (error = r.error || "Something went wrong. Try again."));
    else {
      state = "ready";
      board = r;
      // The server decides which day it is.
      if (r.date && r.date !== c.date)
        ((c = dailyChallenge(r.date)), drawCourse());
    }
    draw();
    // Your own row in the middle. It sticks to the edges, so ask its neighbour.
    const above = $(".me", list)?.previousElementSibling;
    if (above) list.scrollTop = above.offsetTop + 66 - list.clientHeight / 2;
  }
  play.onclick = async () => {
    if (play.getAttribute("aria-disabled") === "true") return;
    app.audio.play("click", 0.6);
    starting = true;
    $(".bad", box).textContent = "";
    drawPlay();
    const r = await app.playDaily();
    starting = false;
    if (!open) return;
    $(".bad", box).textContent = r?.error || "";
    drawPlay();
  };

  drawCourse();
  load();
  let profile = app.profile,
    was = online(),
    minute = 0;
  const clockwork = setInterval(() => {
    if (online() !== was) ((was = online()), was ? load() : drawPlay());
    if (app.profile !== profile) ((profile = app.profile), drawMine());
    if (++minute % 20 === 0) drawTime();
    if (Date.now() > c.ends && dayOf(Date.now()) !== c.date) {
      c = dailyChallenge(dayOf(Date.now()));
      board = null;
      drawCourse();
      load();
    }
  }, 1000);
}
