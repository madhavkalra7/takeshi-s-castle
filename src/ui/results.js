import { app, isHost, member } from "../app.js";
import { account } from "../account.js";
import { $, $$, clock, esc, nth } from "./kit.js";
import { ICON, WEATHER, course, picture } from "./labels.js";
import { showGain } from "./rewards.js";
import { AVATARS } from "../people.js";
import { TEAMS } from "../../shared/catalog.js";
// The panel beside the podium (or the course) once a round is over.
const byScore = (table) => [...table].sort((a, b) => b.score - a.score);
// Everyone in the order that matters: the round, or the show so far.
export const standings = (r) => (r.rounds > 1 ? byScore(r.table) : r.table);
// Equal scores, or equally long in a survival round: the same place.
export const placeOf = (r, m) =>
  r.rounds > 1
    ? 1 + r.table.filter((x) => x.score > m.score).length
    : (m.place ?? 1 + r.table.indexOf(m));
const side = (v) => (v[0] === v[1] ? -1 : +(v[1] > v[0]));
export function winners(r) {
  const rows = standings(r);
  if (!r.teams && r.side === null) return rows;
  const best = r.teams
    ? side(r.rounds > 1 ? r.teams.total : r.teams.round)
    : r.side;
  return best < 0 ? rows : rows.filter((m) => m.team === best);
}
function headline(r) {
  const show = r.rounds > 1 && r.final ? " the show" : "";
  if (r.teams || r.side !== null) {
    const best = r.teams
      ? side(r.rounds > 1 ? r.teams.total : r.teams.round)
      : r.side;
    return best < 0 ? "A draw" : `${TEAMS[best].name} wins${show}`;
  }
  if (r.type === "race" && !r.table.some((m) => m.done))
    return "Nobody made it";
  const top = r.table.filter((m) => placeOf(r, m) === 1);
  if (top.length > 2)
    return `${top.length} share ${show ? "the show" : "the win"}`;
  if (top.length === 2)
    return `${top.map((m) => esc(m.name)).join(" and ")} share ${show ? "the show" : "the win"}`;
  return `${esc(top[0].name)} wins${show}`;
}
function result(r, m) {
  if (r.type === "tug") return m.gained > 5 ? "stayed dry" : "went swimming";
  if (r.type === "football") {
    const some = (n, word) => (n ? [`${n} ${word}${n > 1 ? "s" : ""}`] : []);
    return (
      [...some(m.goals, "goal"), ...some(m.saves, "save")].join(", ") || "–"
    );
  }
  if (m.done) return clock(m.time);
  if (r.type === "race") return "did not finish";
  if (m.out)
    return `${r.type === "climb" ? "caught at" : "out at"} ${clock(m.time)}`;
  return r.type === "climb" ? "still climbing" : "survived";
}
const row = (r, m) =>
  `<tr class="${m.id === app.net.id ? "me" : ""}"><td${m.team != null ? ` style="box-shadow:inset 5px 0 ${TEAMS[m.team].css}"` : ""}>${placeOf(r, m)}</td><td><img src="/game/thumbs/${AVATARS[m.avatar]}.webp" alt=""></td><td>${esc(m.name)}</td><td>${result(r, m)}</td><td>+${m.gained}</td>${r.rounds > 1 ? `<td><b>${m.score}</b></td>` : ""}</tr>`;

let gain = null,
  filed = null;
// Coins arrive a moment after the table; either may be first.
export function onGain(g) {
  gain = g;
  account.set(g.profile);
  const el = $("#gain");
  if (el) {
    showGain(app.panel, g, el);
    gain = null;
  }
}
export const clearGain = () => (gain = filed = null);
const owed = () => gain && onGain(gain);

export function showResults(r, actions) {
  if (r.mode === "practice" || r.mode === "daily") return showSolo(r, actions);
  const ui = $("#ui"),
    where = `${course(r.course).name}${r.weather === "clear" ? "" : ` · ${WEATHER[r.weather]}`}`,
    totals = r.teams && (r.rounds > 1 ? r.teams.total : r.teams.round);
  ui.className = `results${r.final ? " final" : ""}`;
  ui.innerHTML = `<section><small>${r.rounds > 1 ? (r.final ? "Final standings" : `After round ${r.round} of ${r.rounds} · ${where}`) : where}</small><h2>${headline(r)}</h2>
  ${r.goals ? `<div class="sides">${TEAMS.map((t, i) => `<b style="background:${t.css}">${t.name} ${r.goals[i]}</b>`).join("")}</div>` : ""}
  ${totals && !(r.goals && r.rounds === 1) ? `<div class="sides">${TEAMS.map((t, i) => `<b style="background:${t.css}">${t.name} ${totals[i]}</b>`).join("")}</div>` : ""}
  <div class="rows${r.table[0].team === null ? "" : " teams"}" tabindex="0" aria-label="Results"><table>${standings(
    r,
  )
    .map((m) => row(r, m))
    .join("")}</table></div><div id="gain"></div>
  ${r.final ? `<div class="votes" role="group" aria-label="Vote for the next match">${r.vote.map(ballot).join("")}</div>` : ""}
  <footer><span>${r.final ? "Vote! Next match in" : "Next round in"} <b id="wait"></b></span>${
    r.final
      ? `<button id="share" aria-label="Share">${ICON.share}</button>${isHost() ? '<button id="tolobby">Lobby</button>' : ""}`
      : '<button class="go" data-vote="0">Ready<i></i></button>'
  }</footer></section>`;
  $$("[data-vote]", ui).forEach(
    (b) =>
      (b.onclick = () => {
        app.net.socket.emit("vote", { i: +b.dataset.vote });
        app.audio.play("click", 0.6);
        $$("[data-vote]", ui).forEach((x) =>
          x.classList.toggle("mine", x === b),
        );
      }),
  );
  if ($("#share")) $("#share").onclick = actions.share;
  if ($("#tolobby"))
    $("#tolobby").onclick = () => app.net.socket.emit("lobby", {});
  // Your own row stays in view, also when the coins take some of the room.
  new ResizeObserver(() =>
    $("tr.me", ui)?.scrollIntoView({ block: "nearest" }),
  ).observe($(".rows", ui));
  owed();
}
const ballot = (v, i) =>
  `<button data-vote="${i}">${picture(v.id)}<b>${v.again ? "Again" : course(v.id).name}</b><small>${v.weather && v.weather !== "clear" ? WEATHER[v.weather] : ""}</small><i></i></button>`;
export function onVotes({ list, voters }) {
  $$("[data-vote]").forEach((b) => {
    const n = list[+b.dataset.vote];
    $("i:last-child", b).textContent = n
      ? app.results?.final
        ? n
        : ` ${n}/${voters}`
      : "";
  });
}

// Rooms for one: the player decides what happens next, without a clock.
function showSolo(r, actions) {
  const ui = $("#ui"),
    me = r.table[0],
    done = me?.done,
    daily = r.mode === "daily";
  ui.className = "results solo";
  ui.innerHTML = `<section><small>${daily ? `Daily challenge · ${course(r.course).name}${r.weather === "clear" ? "" : ` · ${WEATHER[r.weather]}`}` : "Warm-up"}</small>
  <h2>${daily ? (done ? clock(me.time) : "Out of time") : done ? "You've got the moves" : "Out of time"}</h2>
  <p id="rank">${daily ? (done ? filed || "Checking the board…" : "Shorter falls, faster next time.") : done ? "Eleven others are waiting on the start line." : "Have another go, there is no hurry."}</p><div id="gain"></div>
  <footer>${daily ? `<button class="go" id="once">Try again</button><button id="board">Leaderboard</button>${done ? '<button id="share">Share</button>' : ""}` : `<button class="go" id="race">Play vs bots</button><button id="once">Once more</button>`}<button id="home">Home</button></footer></section>`;
  $("#once").onclick = actions.again;
  $("#home").onclick = actions.home;
  if ($("#race")) $("#race").onclick = actions.race;
  if ($("#board")) $("#board").onclick = actions.board;
  if ($("#share")) $("#share").onclick = actions.share;
  owed();
}
// The server has filed a daily time: say what it was worth.
export async function onRanked({ date, time, profile }) {
  account.set(profile);
  const run = app.round,
    r = await app.net.request("daily", { date });
  if (app.round !== run) return;
  // It may be known before the result is on screen.
  const best = r.me && time <= r.me.time;
  filed =
    r.error || !r.me
      ? "The board is not answering just now."
      : `${best ? "Your best time" : `Your best is still ${clock(r.me.time)}`} · ${nth(r.me.place)} of ${r.count}`;
  if ($("#rank")) $("#rank").textContent = filed;
}
export function updateWait(now) {
  const el = $("#wait");
  if (!el || !app.results?.until) return;
  // While somebody still watches the replay, the count stands at five.
  const left = Math.max(
    0,
    Math.min(5, Math.ceil((app.results.until - now) / 1000)),
  );
  if (el.textContent !== String(left)) el.textContent = left;
}
export const nameOf = (id) => esc(member(id)?.name || "Someone");
