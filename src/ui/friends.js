import { app, member } from "../app.js";
import { account } from "../account.js";
import { $, $$, closeModal, esc, modal, toast } from "./kit.js";
import { panel } from "./panel.js";
import { bust } from "./icons.js";
import { copy } from "./share.js";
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
      <div class="asks"></div><div class="mates" aria-live="polite"><p>Loading…</p></div>`,
      () => (open = false),
    ),
    act = async (event, tag, done) => {
      const r = await app.net.request(event, { tag });
      if (r.error) return toast(r.error);
      if (done) toast(typeof done === "function" ? done(r) : done);
      load();
    };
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
                  : `${f.online ? `<button data-call="${f.tag}" class="go">Invite</button>` : ""}<button data-off="${f.tag}" class="thin" aria-label="Remove ${esc(f.name)}">×</button>`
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
// Into the room we are in, or a new one.
async function call(tag) {
  if (app.lobby) {
    const r = await app.net.request("invite", { tag });
    return toast(r.error || "Invited.");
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
  toast(r.error || "Invited. Waiting for them here.");
}
export function invited({ name, code }) {
  if (app.lobby?.code === code) return;
  if (app.screen !== "home")
    return toast(`${name} invites you to room ${code}.`);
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
