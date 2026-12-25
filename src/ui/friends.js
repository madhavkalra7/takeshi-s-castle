import { app, member } from "../app.js";
import { account } from "../account.js";
import { $, $$, closeModal, esc, modal, toast } from "./kit.js";
import { panel } from "./panel.js";
import { bust } from "./icons.js";
import { copy, invite } from "./share.js";
import { push } from "../push.js";
import { cleanLook } from "../../shared/catalog.js";
import { DIVISIONS } from "../../shared/season.js";
// Friends: who is here, who asks, and this week's table among them.
const shown = (tag) => tag.replace(/(.{4})/, "$1 ");
let wanted = null; // whom to call as soon as there is a room
export function openFriends() {
  let open = true;
  const box = panel(
      "friends",
      "Friends",
      `<h2>Friends</h2><div class="mytag"></div>
      <form class="add"><label for="ftag">Add a friend</label><div class="row"><input id="ftag" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="THEIR CODE"><button class="go">Ask</button></div></form>
      <div class="bell"></div><div class="asks"></div><div class="mates" aria-live="polite"><p>Loading…</p></div>`,
      () => (open = false),
    ),
    act = async (event, tag, done) => {
      const r = await app.net.request(event, { tag });
      if (r.error) return toast(r.error);
      if (done) toast(typeof done === "function" ? done(r) : done);
      load();
    };
  // Offered here, where it makes sense, and only while it is off.
  const bell = () => {
    const el = $(".bell", box),
      text = {
        off: "Get a notification when a friend invites you, even when the game is closed.",
        install:
          "To get invitations on an iPhone, add the game to your home screen first (Share, then Add to Home Screen).",
      }[push.state];
    if (!el) return;
    el.innerHTML = text
      ? `<p>${text}</p>${push.state === "off" ? "<button>Turn on</button>" : ""}`
      : "";
    if ($("button", el))
      $("button", el).onclick = async () => {
        const error = await push.turnOn();
        toast(error || "You will hear when a friend invites you.");
        bell();
      };
  };
  bell();
  async function load() {
    const r = await app.net.request("friends");
    if (!open) return;
    if (r.error) return ($(".mates", box).innerHTML = `<p>${esc(r.error)}</p>`);
    $(".mytag", box).innerHTML =
      `<span>Your friend code</span><b>${shown(r.tag)}</b><button>Copy</button>`;
    $(".mytag button", box).onclick = () =>
      copy(
        `Add me in HEADLONG: ${shown(r.tag)} ${location.origin}/`,
        "Copied. Send it to a friend.",
      );
    $(".asks", box).innerHTML = r.asks
      .map(
        (f) =>
          `<div class="mate">${bust(cleanLook(f.look))}<span><b>${esc(f.name)}</b><small>wants to be friends</small></span><button data-yes="${f.tag}" class="go">Accept</button><button data-no="${f.tag}">No</button></div>`,
      )
      .join("");
    const me = account.profile,
      table = [
        ...r.friends,
        ...(me
          ? [
              {
                me: true,
                name: me.name,
                look: me.look,
                level: me.level,
                tier: me.league?.tier || 0,
                score: me.league?.score || 0,
              },
            ]
          : []),
      ].sort((a, b) => b.score - a.score);
    $(".mates", box).innerHTML = r.friends.length
      ? `<h3>This week</h3>${table
          .map(
            (f, i) =>
              `<div class="mate${f.me ? " me" : ""}"><em>${i + 1}</em>${bust(cleanLook(f.look))}<span><b>${esc(f.name)}</b><small>${f.me ? "You" : f.playing ? "Playing now" : f.online ? "Online" : "Away"} · ${DIVISIONS[f.tier]}</small></span><strong>${f.score}</strong>${
                f.me
                  ? ""
                  : `${f.online || f.reach ? `<button data-call="${f.tag}" class="${f.online ? "go" : ""}">${f.online ? "Invite" : "Call"}</button>` : ""}<button data-off="${f.tag}" class="thin" aria-label="Remove ${esc(f.name)}">×</button>`
              }</div>`,
          )
          .join("")}`
      : "<p>Nobody here yet. Send your code to a friend, or tap “Add friend” after a match with somebody you know.</p>";
    $$("[data-yes]", box).forEach(
      (b) =>
        (b.onclick = () => act("befriend", b.dataset.yes, "You are friends.")),
    );
    $$("[data-no]", box).forEach(
      (b) => (b.onclick = () => act("unfriend", b.dataset.no)),
    );
    $$("[data-off]", box).forEach(
      (b) =>
        (b.onclick = () => {
          // The first tap asks, the second does it.
          if (b.dataset.sure) return act("unfriend", b.dataset.off, "Removed.");
          b.dataset.sure = 1;
          b.textContent = "Remove?";
        }),
    );
    $$("[data-call]", box).forEach(
      (b) => (b.onclick = () => call(b.dataset.call)),
    );
  }
  $("form", box).onsubmit = (e) => {
    e.preventDefault();
    const tag = $("#ftag", box).value;
    if (!tag.trim()) return $("#ftag", box).focus();
    act("befriend", tag, (r) =>
      r.friends ? "You are friends." : "Asked. They have to say yes.",
    );
    $("#ftag", box).value = "";
  };
  load();
}
// In a room: friends who are here to be called, right on the screen.
let pals = [],
  asked = 0;
const called = new Map(); // tag -> when
const row = (f) => {
  const sent = Date.now() - (called.get(f.tag) ?? 0) < 20000;
  return `<div class="mate">${bust(cleanLook(f.look))}<span><b>${esc(f.name)}</b><small>${f.online ? (f.playing ? "Playing now" : "Online") : "Away"}</small></span>${f.online || f.reach ? `<button data-pal="${f.tag}" class="${f.online ? "go" : ""}" ${sent ? "disabled" : ""}>${sent ? "Sent" : f.online ? "Invite" : "Call"}</button>` : ""}</div>`;
};
function bindPals(box, again) {
  $$("[data-pal]", box).forEach(
    (b) =>
      (b.onclick = async () => {
        const tag = b.dataset.pal;
        b.disabled = true;
        const r = await app.net.request("invite", { tag });
        if (r.error) toast(r.error);
        else {
          called.set(tag, Date.now());
          if (r.pushed) toast("Their phone is ringing.");
        }
        again();
      }),
  );
}
// Those who are already in this room need no invitation.
const others = () => pals.filter((f) => !f.here);
function drawPals() {
  const el = $("#pals");
  if (!el) return;
  const on = others().filter((f) => f.online);
  el.hidden = !on.length;
  el.innerHTML = `<b>Friends online</b>${on.slice(0, 4).map(row).join("")}`;
  bindPals(el, drawPals);
  const n = $("#invite i");
  if (n) n.textContent = on.length ? ` ${on.length}` : "";
}
async function freshPals() {
  asked = Date.now();
  const r = await app.net.request("friends");
  if (r.ok) pals = r.friends.sort((a, b) => b.online - a.online);
}
export function showPals() {
  drawPals();
  if (Date.now() - asked > 7000) freshPals().then(drawPals);
}
setInterval(() => {
  if (app.screen === "lobby" && !document.hidden) showPals();
}, 8000);
// The Invite button of a room: friends first, then a link for everybody else.
export function openInvite() {
  const box = panel(
      "invite",
      "Invite",
      `<h2>Invite</h2><div class="mates" aria-live="polite"><p>Loading your friends…</p></div><h3>Anybody else</h3><p>Send the link, or tell them the code <b>${esc(app.lobby.code)}</b>.</p><div class="row"><button class="go" id="sendlink">Send a link</button><button id="tofriends">Add friends</button></div>`,
    ),
    draw = () => {
      const list = others();
      $(".mates", box).innerHTML = list.length
        ? list.map(row).join("")
        : "<p>No friends on your list yet. Add one with their friend code.</p>";
      bindPals(box, draw);
    };
  $("#sendlink", box).onclick = invite;
  $("#tofriends", box).onclick = openFriends;
  freshPals().then(() => box.isConnected && (draw(), drawPals()));
}
// Into the room we are in, or a new one.
async function call(tag) {
  if (app.lobby) {
    const r = await app.net.request("invite", { tag });
    return toast(
      r.error || (r.pushed ? "Their phone is ringing." : "Invited."),
    );
  }
  wanted = tag;
  closeModal();
  app.enter("create");
}
export async function callWaiting() {
  if (!wanted) return;
  const tag = wanted;
  wanted = null;
  const r = await app.net.request("invite", { tag });
  toast(
    r.error ||
      (r.pushed
        ? "Their phone is ringing. Waiting for them here."
        : "Invited. Waiting for them here."),
  );
}
let late = null;
// An invitation that came in the middle of a match waits until the menu.
export function lateInvite() {
  const d = late;
  late = null;
  if (d && Date.now() - d.at < 180000) invited(d);
}
export function invited({ name, code }) {
  if (app.lobby?.code === code) return;
  if (app.screen !== "home") {
    late = { name, code, at: Date.now() };
    return toast(`${name} invites you to room ${code}.`);
  }
  const m = modal(
    `<h2>${esc(name)} invites you</h2><p>They are waiting in room ${esc(code)}.</p><div class="row"><button class="go" id="come">Join</button><button id="later">Not now</button></div>`,
  );
  $("#come", m).onclick = () => (closeModal(), app.enter("join", { code }));
  $("#later", m).onclick = closeModal;
}
export async function befriend(id) {
  const r = await app.net.request("befriend", { id });
  toast(
    r.error ||
      (r.friends
        ? `You and ${member(id)?.name} are friends.`
        : `Asked ${member(id)?.name}.`),
  );
  return !r.error;
}
