import { app } from "../app.js";
import { account } from "../account.js";
import { $, esc } from "./kit.js";
import { panel } from "./panel.js";
import { bust } from "./icons.js";
import { until } from "./rules.js";
import { cleanLook } from "../../shared/catalog.js";
import { dayOf } from "../../shared/daily.js";
import { seasonEnds, seasonName, seasonOf } from "../../shared/season.js";
import { RANKS, rankOf, ranked } from "../../shared/ranked.js";
// Ranked play: where one stands, who is ahead, and what a match has done.
const mine = () => ranked(account.profile?.ranked, dayOf(Date.now()));
export const rankName = () => (account.profile ? rankOf(mine().rp).name : "");
// A shield in the colour of the rank.
export const shield = (rp) => {
  const { rank, part } = rankOf(rp);
  return `<span class="shield" style="--k:${RANKS[rank].css}"><b>${part || "★"}</b></span>`;
};
const bar = (r) =>
  r.of
    ? `<span class="bar big"><i style="width:${(r.at / r.of) * 100}%"></i></span>`
    : "";
export function openRanked() {
  const me = mine(),
    r = rankOf(me.rp),
    date = dayOf(Date.now()),
    prize = RANKS[rankOf(me.best).rank].prize;
  let open = true;
  const box = panel(
    "ranked",
    "Ranked",
    `<h2>Ranked</h2><div class="myrank">${shield(me.rp)}<span><b>${r.name}</b><small>${r.of ? `${r.at} of ${r.of} points` : `${r.at} points above the line`} · ${me.games} ${me.games === 1 ? "match" : "matches"}, ${me.wins} won</small>${bar(r)}</span></div>
    <button class="go" id="rankplay">Play ranked</button>
    <p>Three rounds against whoever is there, bots fill the rest. The first places gain points, the last ones lose some, and leaving early counts as last. The ${seasonName(seasonOf(date))} season ends in ${until(seasonEnds(date) - Date.now())}: everybody then starts half way down, and your best rank pays${prize ? ` ${prize} coins so far` : " from Silver up"}.</p>
    <ol class="ladder" aria-label="Ranks">${RANKS.map((k, i) => `<li class="${i === r.rank ? "on" : ""}" style="--k:${k.css}">${k.name}</li>`).join("")}</ol>
    <h3>This season</h3><div class="mates" aria-live="polite"><p>Loading…</p></div>`,
    () => (open = false),
  );
  $("#rankplay", box).onclick = () => app.enter("ranked");
  app.net.request("ranking").then((a) => {
    if (!open) return;
    $(".mates", box).innerHTML = a.error
      ? `<p>${esc(a.error)}</p>`
      : a.rows.length
        ? a.rows
            .map(
              (p, i) =>
                `<div class="mate${p.me ? " me" : ""}"><em>${i + 1}</em>${bust(cleanLook(p.look))}<span><b>${p.club ? `[${esc(p.club)}] ` : ""}${esc(p.name)}</b><small>${rankOf(p.rp).name}</small></span><strong>${p.rp}</strong></div>`,
            )
            .join("")
        : "<p>Nobody has points yet. Be the first.</p>";
  });
}
// The room before a ranked match: nothing to set, only a clock.
export const rankedLobby = (lobby) =>
  `<h2>Ranked match</h2><div class="myrank">${shield(mine().rp)}<span><b>${rankName()}</b><small>Three rounds, points added up</small>${bar(rankOf(mine().rp))}</span></div><p id="starts" aria-live="polite">${lobby.starts ? `Starts in ${lobby.starts}` : "Getting ready…"}</p><small class="sum">${lobby.members.length} ${lobby.members.length === 1 ? "player" : "players"} here, bots fill the rest</small>`;
export function onStarts({ left }) {
  const el = $("#starts");
  if (el) el.textContent = `Starts in ${left}`;
}
// What the match did. It may be known before the table is up.
let last = null;
export function onRating(d) {
  const p = account.profile;
  if (p)
    account.set({
      ...p,
      ranked: { ...p.ranked, season: d.season, rp: d.now },
    });
  last = d;
  showRating();
}
export const clearRating = () => (last = null);
export function showRating() {
  const el = $("#rating");
  if (!el || !last) return;
  const a = rankOf(last.was),
    b = rankOf(last.now),
    up = b.name !== a.name && last.delta > 0;
  el.innerHTML = `<div class="myrank">${shield(last.now)}<span><b>${b.name} <i class="${last.delta < 0 ? "down" : "up"}">${last.delta < 0 ? "−" : "+"}${Math.abs(last.delta)}</i></b><small>${up ? "You moved up!" : b.name !== a.name ? "You dropped back." : b.of ? `${b.of - b.at} points to the next step` : "At the very top"}</small>${bar(b)}</span></div>`;
  if (up) app.audio.play("level", 0.6);
}
