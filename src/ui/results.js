import { file } from "../files.js";
import { SOLO, app, isHost, member } from "../app.js";
import { MEDALS, NAMES, medal } from "../trial.js";
import { account } from "../account.js";
import { $, $$, clock, esc, nth } from "./kit.js";
import { ICON, WEATHER, course, picture } from "./labels.js";
import { showGain } from "./rewards.js";
import { showRating } from "./ranked.js";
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
  if (!r.teams && r.side === null) return rows.filter((m) => !m.guard);
  const best = r.teams
    ? side(r.rounds > 1 ? r.teams.total : r.teams.round)
    : r.side;
  return best < 0 ? rows : rows.filter((m) => m.team === best);
}
function headline(r) {
  if (r.boss)
    return r.boss.won ? "The machine is scrap" : "The machine still stands";
  if (r.duo)
    return r.duo.time
      ? `Together in ${clock(r.duo.time)}`
      : "So close, you two";
  // Knockout, before the last round: what matters is whether you are in.
  if (r.keep > 1) {
    const me = r.table.find((m) => m.id === app.net.id);
    if (me?.through) return "You are through!";
    if (r.final) return `Out in round ${r.round}`;
    return me && !me.past ? "Knocked out" : `${r.keep} go through`;
  }
  const show =
    r.rounds > 1 && r.final
      ? r.mode === "ranked"
        ? " the match"
        : r.mode === "lastlight"
          ? " Last Light"
          : r.mode === "mela"
            ? " the Mela"
            : r.keep
              ? " the knockout"
              : " the show"
      : "";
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
  if (m.past) return "out earlier";
  if (m.guard) return `guard, ${m.knocks} stopped`;
  if (r.type === "boss") return `${m.hits} ${m.hits === 1 ? "hit" : "hits"}`;
  if (r.type === "gallery")
    return `${m.points} ${m.points === 1 ? "point" : "points"}`;
  if (r.type === "paint")
    return `${m.points} ${m.points === 1 ? "tile" : "tiles"}`;
  if (r.type === "crown") return `${m.held} s with the crown`;
  if (r.type === "tug") return m.gained > 5 ? "stayed dry" : "went swimming";
  if (r.type === "football") {
    const some = (n, word) => (n ? [`${n} ${word}${n > 1 ? "s" : ""}`] : []);
    return (
      [...some(m.goals, "goal"), ...some(m.saves, "save")].join(", ") || "–"
    );
  }
  if (r.type === "kabaddi") {
    const some = (n, word) => (n ? [`${n} ${word}${n > 1 ? "s" : ""}`] : []);
    return (
      [...some(m.touches, "point"), ...some(m.tackles, "tackle")].join(", ") ||
      "–"
    );
  }
  if (r.catch) {
    const n = m.catches ? `, caught ${m.catches}` : "";
    return m.caught === null
      ? "never caught"
      : m.caught === 0
        ? `first catcher${n}`
        : `free for ${m.caught.toFixed(0)} s${n}`;
  }
  if (m.done) return clock(m.time);
  if (r.type === "race") return "did not finish";
  if (m.out)
    return `${r.type === "climb" ? "caught at" : "out at"} ${clock(m.time)}`;
  return r.type === "climb" ? "still climbing" : "survived";
}
const clubOf = (m) => {
  const c = member(m.id)?.club;
  return c ? `<i class="ctag">${esc(c)}</i>` : "";
};
const row = (r, m) =>
  `<tr class="${m.id === app.net.id ? "me" : ""}${r.keep && !m.through ? " gone" : ""}"><td${m.team != null ? ` style="box-shadow:inset 5px 0 ${TEAMS[m.team].css}"` : ""}>${m.guard ? "·" : placeOf(r, m)}</td><td><img src="${file(`thumbs/${AVATARS[m.avatar]}.webp`)}" alt=""></td><td>${clubOf(m)}${esc(m.name)}${m.bot || m.id === app.net.id ? "" : `<button class="befriend" data-friend="${m.id}" aria-label="Add ${esc(m.name)} as a friend">+</button>`}</td><td>${result(r, m)}</td>${r.keep ? `<td>${m.through ? (r.keep > 1 ? "In" : "1st") : "Out"}</td>` : `<td>+${m.gained}</td>`}${r.rounds > 1 && !r.keep ? `<td><b>${m.score}</b></td>` : ""}</tr>`;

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
  if (r.mode === "trial") return showTrial(r, actions);
  if (SOLO.includes(r.mode)) return showSolo(r, actions);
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
    .join("")}</table></div><div id="rating"></div><div id="gain"></div>
  ${r.final && !r.ranked ? `<div class="votes" role="group" aria-label="Vote for the next match">${r.vote.map(ballot).join("")}</div>` : ""}
  <footer><span>${r.ranked && r.final ? "Next match in" : r.final ? "Vote! Next match in" : "Next round in"} <b id="wait"></b></span>${
    r.final
      ? `<button id="clip" hidden>${ICON.film}Clip</button><button id="share" aria-label="Share">${ICON.share}</button>${isHost() ? '<button id="tolobby">Lobby</button>' : ""}`
      : `<button id="clip" hidden>${ICON.film}Clip</button><button class="go" data-vote="0">Ready<i></i></button>`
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
  $$("[data-friend]", ui).forEach(
    (b) =>
      (b.onclick = async () => {
        b.disabled = true;
        if (await app.befriend(+b.dataset.friend)) b.textContent = "✓";
        else b.disabled = false;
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
  if (r.final) showRating();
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

// A run against the clock: the medal, and what the next one takes.
function showTrial(r, actions) {
  const ui = $("#ui"),
    me = r.table[0],
    run = app.trial.last || {},
    won = me?.done ? medal(r.course, me.time) : -1,
    goals = MEDALS[r.course] || [],
    next = won < 0 ? goals.length - 1 : won - 1;
  ui.className = "results solo";
  ui.innerHTML = `<section><small>Time trial · ${course(r.course).name}</small>
  <h2>${won >= 0 ? `<i class="medal m${won}"></i>` : ""}${me?.done ? clock(me.time) : "Out of time"}</h2>
  <p>${
    !me?.done
      ? "Shorter falls, faster next time."
      : [
          run.rival &&
            (me.time < run.rival.time
              ? `You beat ${esc(run.rival.name)} by ${(run.rival.time - me.time).toFixed(2)} s!`
              : `${esc(run.rival.name)} is still ${(me.time - run.rival.time).toFixed(2)} s ahead.`),
          run.record
            ? run.before
              ? `New best, ${(run.before - me.time).toFixed(2)} s faster.`
              : "Your first time here. Next time your ghost runs along."
            : `Your best is still ${clock(run.before)}.`,
          next >= 0
            ? `${NAMES[next]} takes ${clock(goals[next])}.`
            : goals.length
              ? "There is nothing left to win here but time."
              : "",
        ]
          .filter(Boolean)
          .join(" ")
  }</p>
  <footer><button class="go" id="once">Try again</button>${me?.done ? '<button id="dare">Dare a friend</button>' : ""}<button id="other">Other course</button><button id="home">Home</button></footer></section>`;
  $("#once").onclick = actions.again;
  if ($("#dare")) $("#dare").onclick = actions.dare;
  $("#other").onclick = actions.trials;
  $("#home").onclick = actions.home;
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
