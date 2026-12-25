import { app } from "../app.js";
import { account } from "../account.js";
import { $, $$, toast } from "./kit.js";
import { panel } from "./panel.js";
import { picture } from "./icons.js";
import { until } from "./rules.js";
import { item } from "../../shared/catalog.js";
import { missionsOf } from "../../shared/missions.js";
import { dayOf } from "../../shared/daily.js";
import {
  DIVISIONS,
  RISE,
  STAY,
  STEP,
  TRACK,
  UP,
  boxDays,
  league,
  season,
  seasonEnds,
  seasonName,
  weekEnds,
} from "../../shared/season.js";
// Everything there is to earn: today's missions, the daily box, the season of the
// month and the league of the week.
export function progress(profile, now = Date.now()) {
  const date = dayOf(now),
    done = profile?.quests?.date === date ? profile.quests.done : {};
  return missionsOf(date).map((m) => ({
    ...m,
    have: Math.min(m.need, done[m.id] || 0),
  }));
}
export const tally = (profile) => {
  const list = progress(profile);
  return `${list.filter((m) => m.have >= m.need).length}/${list.length}`;
};
// How many things wait to be collected.
export function waiting(p, now = Date.now()) {
  if (!p) return 0;
  const date = dayOf(now),
    s = season(p.season, date);
  return (
    +(p.box?.last !== date) +
    +(p.owed > 0) +
    TRACK.filter((_, i) => s.xp >= (i + 1) * STEP && !s.got.includes(i)).length
  );
}
export function openMissions(_profile, play, tab = "today") {
  const box = panel(
      "earn",
      "Rewards",
      `<h2>Rewards</h2><div class="seg" role="group" aria-label="Rewards">${[
        ["today", "Today"],
        ["season", "Season"],
        ["league", "This week"],
      ]
        .map(([id, t]) => `<button data-tab="${id}">${t}</button>`)
        .join("")}</div><div class="page"></div>`,
    ),
    page = $(".page", box);
  const claim = async (what, i) => {
    const r = await app.net.request("claim", { what, i });
    if (r.error) return toast(r.error);
    account.set(r.profile);
    app.audio.play(r.item || r.big ? "level" : "coin", 0.6);
    toast(
      r.item
        ? `${item(r.item.kind, r.item.id).name} is yours. Find it under Outfit.`
        : `+${r.gain.coins} coins`,
    );
    draw();
  };
  const pages = {
    today(p) {
      const list = progress(p),
        date = dayOf(Date.now()),
        end = (Math.floor(Date.now() / 864e5) + 1) * 864e5,
        days = boxDays(p?.box, date),
        open = p?.box?.last === date;
      return `<div class="box${open ? " done" : ""}"><span class="week" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => `<i class="${i < (days % 7 || (days ? 7 : 0)) ? "on" : ""}"></i>`).join("")}</span><p><b>Daily box</b> ${open ? `Day ${days} in a row. The next one comes in ${until(end - Date.now())}.` : days ? `Day ${days + 1} in a row is waiting.` : "Something for you every day. The seventh in a row is a big one."}</p>${open ? "" : '<button class="go" data-claim="box">Open</button>'}</div>
      <ul class="missions">${list
        .map((m) => {
          const ok = m.have >= m.need;
          return `<li class="${ok ? "ok" : ""}"><b>${m.text}</b><span class="bar"><i style="width:${(m.have / m.need) * 100}%"></i></span><small>${ok ? "Done" : `${m.have} of ${m.need}`}</small><em>+${m.coins}</em></li>`;
        })
        .join(
          "",
        )}</ul><p>They count in every match against others, bots too. New ones in ${until(end - Date.now())}.</p><button class="go" id="mplay">Play vs bots</button>`;
    },
    season(p) {
      const date = dayOf(Date.now()),
        s = season(p?.season, date),
        at = Math.min(TRACK.length, Math.floor(s.xp / STEP));
      return `<p>${seasonName(s.id)}. Every coin you win playing is a point, and ${STEP} points are a step. Free for everybody, new every month: ${until(seasonEnds(date) - Date.now())} left.</p>
      <div class="bar big"><i style="width:${at === TRACK.length ? 100 : ((s.xp % STEP) / STEP) * 100}%"></i></div><small>${at === TRACK.length ? "The whole track is yours." : `${s.xp % STEP} of ${STEP} to step ${at + 1}`}</small>
      <ol class="track">${TRACK.map((r, i) => {
        const got = s.got.includes(i),
          can = !got && s.xp >= (i + 1) * STEP;
        return `<li class="${got ? "got" : can ? "can" : ""}"><em>${i + 1}</em>${r.coins ? `<span>${r.coins} coins</span>` : `${picture(r.kind, r.id)}<span>${item(r.kind, r.id).name}</span>`}${can ? `<button class="go" data-claim="season" data-i="${i}">Collect</button>` : got ? "<small>Yours</small>" : ""}</li>`;
      }).join("")}</ol>`;
    },
    league(p) {
      const date = dayOf(Date.now()),
        l = league(p?.league, date),
        next = DIVISIONS[l.tier + 1],
        up = UP[l.tier];
      return `<div class="rank t${l.tier}"><b>${DIVISIONS[l.tier]}</b><strong>${l.score}</strong><small>points this week</small></div>
      ${l.moved ? `<p><b>${l.moved > 0 ? "You went up last week." : "You went down last week."}</b></p>` : ""}
      ${next ? `<div class="bar big"><i style="width:${Math.min(100, (l.score / up) * 100)}%"></i></div><p>${l.score >= up ? `You are through to ${next} on Monday.` : `${up - l.score} more points take you to ${next}, worth ${RISE[l.tier + 1]} coins.`}</p>` : "<p>This is the top. Staying here is the hard part.</p>"}
      ${STAY[l.tier] && l.score < STAY[l.tier] ? `<p>You need ${STAY[l.tier]} points to stay in ${DIVISIONS[l.tier]}.</p>` : ""}
      <p>Ends in ${until(weekEnds(date) - Date.now())}. Coins won playing are points. See how your friends are doing under Friends.</p><button id="mfriends">Friends</button>`;
    },
  };
  function draw() {
    const p = account.profile;
    $$("[data-tab]", box).forEach((b) => {
      b.classList.toggle("on", b.dataset.tab === tab);
      b.setAttribute("aria-pressed", b.dataset.tab === tab);
    });
    page.innerHTML =
      (p?.owed
        ? `<div class="box"><p><b>${p.owed} coins</b> from last week or last month are waiting.</p><button class="go" data-claim="owed">Collect</button></div>`
        : "") + pages[tab](p);
    $$("[data-claim]", page).forEach(
      (b) =>
        (b.onclick = () => (
          (b.disabled = true),
          claim(b.dataset.claim, b.dataset.i && +b.dataset.i).finally(
            () => (b.disabled = false),
          )
        )),
    );
    if ($("#mplay", page)) $("#mplay", page).onclick = play;
    if ($("#mfriends", page))
      $("#mfriends", page).onclick = () => app.friends();
  }
  $$("[data-tab]", box).forEach(
    (b) => (b.onclick = () => ((tab = b.dataset.tab), draw())),
  );
  draw();
}
