import { app } from "../app.js";
import { account } from "../account.js";
import { $, $$, esc, toast } from "./kit.js";
import { panel } from "./panel.js";
import { bust } from "./icons.js";
import { copy } from "./share.js";
import { until } from "./rules.js";
import { cleanLook } from "../../shared/catalog.js";
import { dayOf } from "../../shared/daily.js";
import { weekEnds } from "../../shared/season.js";
import {
  CLUB_SIZE,
  INKS,
  PATTERNS,
  PRIZES,
  cleanFlag,
  flagSvg,
} from "../../shared/clubs.js";
// Clubs: a flag to play for, and a table of the week.
const NAMES = ["first ink", "second ink"];
let flag = cleanFlag({
  a: Math.floor(Math.random() * 8),
  b: 8,
  p: 1 + Math.floor(Math.random() * 5),
});
export function openClub(invited = "") {
  let open = true;
  const box = panel(
      "club",
      "Club",
      `<h2>Club</h2><div class="page" aria-live="polite"><p>Loading…</p></div>`,
      () => (open = false),
    ),
    page = $(".page", box);
  const act = async (event, d, done) => {
    const r = await app.net.request(event, d);
    if (r.error) return toast(r.error);
    if (r.profile) account.set(r.profile);
    if (done) toast(done);
    if (!open) return;
    if (r.table) draw(r);
    else load();
  };
  const load = async () => {
    const r = await app.net.request("club");
    if (!open) return;
    if (r.error) page.innerHTML = `<p>${esc(r.error)}</p>`;
    else draw(r);
  };
  const table = (r) =>
    `<h3>This week</h3><p>Every coin a member wins playing is a point. On Monday the best three clubs get ${PRIZES.join(", ")} coins for everybody who helped. ${until(weekEnds(dayOf(Date.now())) - Date.now())} left.</p>${
      r.last.length
        ? `<p>Last week: ${r.last.map((c, i) => `${i + 1}. <b>${esc(c.name)}</b>`).join(" ")}</p>`
        : ""
    }${
      r.table
        .map(
          (c, i) =>
            `<div class="mate${c.mine ? " me" : ""}"><em>${i + 1}</em>${flagSvg(c.flag)}<span><b>${esc(c.name)}</b><small>${esc(c.tag)} · ${c.size} of ${CLUB_SIZE}</small></span><strong>${c.score}</strong>${!r.club && c.id ? `<button data-join="${c.id}">Join</button>` : ""}</div>`,
        )
        .join("") || "<p>No clubs yet. Yours could be the first.</p>"
    }`;
  const draw = (r) => {
    page.innerHTML = r.club ? own(r.club) + table(r) : fresh() + table(r);
    $$("[data-join]", page).forEach(
      (b) =>
        (b.onclick = () =>
          act("club:join", { id: b.dataset.join }, "Welcome!")),
    );
    if (r.club) bindOwn(r.club);
    else bindFresh();
  };
  const own = (c) =>
    `<div class="myclub">${flagSvg(c.flag)}<span><b>${esc(c.name)}</b><small>[${esc(c.tag)}] · ${c.place ? `place ${c.place} this week` : ""}</small></span></div>
    ${c.prize ? `<div class="box"><p><b>Place ${c.prize.place} last week!</b> Your club did it together.</p><button class="go" id="prize">Collect ${c.prize.coins}</button></div>` : ""}
    <div class="mytag"><span>Club code</span><b>${c.id}</b><button id="clubcode">Copy</button></div>
    <h3>${c.people.length} of ${CLUB_SIZE} members</h3>${c.people
      .map(
        (p) =>
          `<div class="mate${p.me ? " me" : ""}">${bust(cleanLook(p.look))}<span><b>${esc(p.name)}</b><small>${p.captain ? "Captain · " : ""}${p.me ? "You" : p.online ? "Online" : "Away"} · level ${p.level}</small></span><strong>${p.score}</strong>${c.captain && !p.me ? `<button data-kick="${p.tag}" class="thin" aria-label="Remove ${esc(p.name)}">×</button>` : ""}</div>`,
      )
      .join("")}<button id="clubleave">Leave club</button>`;
  const bindOwn = (c) => {
    if ($("#prize", page))
      $("#prize", page).onclick = () => {
        app.audio.play("level", 0.6);
        act("club:prize", {}, "Well earned!");
      };
    $("#clubcode", page).onclick = () =>
      copy(
        `Join my HEADLONG club ${c.name}: ${location.origin}/?club=${c.id}`,
        "Copied. Send it to your friends.",
      );
    // The first tap asks, the second does it.
    const sure = (b, text, go) =>
      (b.onclick = () => {
        if (b.dataset.sure) return go();
        b.dataset.sure = 1;
        b.textContent = text;
      });
    sure($("#clubleave", page), "Tap again to leave", () =>
      act("club:leave", {}, "You have left the club."),
    );
    $$("[data-kick]", page).forEach((b) =>
      sure(b, "Remove?", () => act("club:leave", { tag: b.dataset.kick })),
    );
  };
  const fresh = () =>
    `<form class="add" id="clubjoin"><label for="clubid">Join with a code</label><div class="row"><input id="clubid" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="CLUB CODE" value="${esc(invited)}"><button class="${invited ? "go" : ""}">Join</button></div></form>
    <form class="add" id="clubnew"><h3>Or start your own</h3><div class="flagmaker"><div class="bigflag">${flagSvg(flag)}</div><div><div class="row"><input id="clubname" maxlength="16" placeholder="Name" aria-label="Name of the club"><input id="clubtag" maxlength="4" autocapitalize="characters" placeholder="ABC" aria-label="Two to four letters"></div>
    <div class="inks" role="group" aria-label="Pattern">${PATTERNS.map((p, i) => `<button type="button" data-p="${i}" aria-label="${p}">${flagSvg({ ...flag, p: i })}</button>`).join("")}</div>
    ${["a", "b"].map((k, n) => `<div class="inks" role="group" aria-label="${NAMES[n]}">${INKS.map((c, i) => `<button type="button" data-${k}="${i}" style="background:${c}" aria-label="Colour ${i + 1}"></button>`).join("")}</div>`).join("")}</div></div><button class="go">Start club</button></form>`;
  const bindFresh = () => {
    const paint = () => {
      $(".bigflag", page).innerHTML = flagSvg(flag);
      $$("[data-p]", page).forEach(
        (b) => (b.innerHTML = flagSvg({ ...flag, p: +b.dataset.p })),
      );
      for (const k of ["a", "b", "p"])
        $$(`[data-${k}]`, page).forEach((b) =>
          b.classList.toggle("on", +b.dataset[k] === flag[k]),
        );
    };
    for (const k of ["a", "b", "p"])
      $$(`[data-${k}]`, page).forEach(
        (b) =>
          (b.onclick = () => {
            flag = cleanFlag({ ...flag, [k]: +b.dataset[k] });
            paint();
          }),
      );
    paint();
    $("#clubjoin", page).onsubmit = (e) => {
      e.preventDefault();
      act("club:join", { id: $("#clubid", page).value }, "Welcome!");
    };
    $("#clubnew", page).onsubmit = (e) => {
      e.preventDefault();
      act(
        "club:new",
        {
          name: $("#clubname", page).value,
          tag: $("#clubtag", page).value,
          flag,
        },
        "Your club is open. Send the code to your friends.",
      );
    };
  };
  load();
}
