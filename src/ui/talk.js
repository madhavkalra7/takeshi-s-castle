import { app, member } from "../app.js";
import { account } from "../account.js";
import { $, $$, esc, store } from "./kit.js";
import { ICON } from "./labels.js";
import { say } from "./hud.js";
import { CATALOG, FREE_EMOTES, PHRASES } from "../../shared/catalog.js";
// Quick chat and emotes: fixed phrases, and the dances someone owns.
const NAMES = { wave: "Wave", cheer: "Cheer", clap: "Clap" };
const moves = () => [
  ...FREE_EMOTES.map((id) => [id, NAMES[id]]),
  ...CATALOG.dance
    .filter((d) => account.profile?.owned.dance.includes(d.id))
    .map((d) => [d.id, d.name]),
];
export const talkButton = () =>
  `<button id="talk" aria-label="Quick chat" aria-expanded="false">${ICON.talk}</button>`;

// Lives outside the screens, so that a redrawn lobby does not close it.
let panel = null;
const state = () => $("#talk")?.setAttribute("aria-expanded", String(!!panel));
export function closeTalk() {
  panel?.remove();
  panel = null;
  state();
}
export function openTalk() {
  if (panel) return closeTalk();
  if (!app.lobby || !$("#talk")) return;
  const keys = !app.input.touch;
  panel = document.createElement("div");
  panel.id = "talkbox";
  panel.innerHTML = `<div>${PHRASES.map((p, i) => `<button data-say="${i}">${keys ? `<kbd>${i + 1}</kbd>` : ""}${p}</button>`).join("")}</div><div>${moves()
    .map(([id, name]) => `<button data-do="${id}">${name}</button>`)
    .join("")}</div>`;
  document.body.append(panel);
  state();
  $$("[data-say]", panel).forEach(
    (b) => (b.onclick = () => phrase(+b.dataset.say)),
  );
  $$("[data-do]", panel).forEach(
    (b) => (b.onclick = () => emote(b.dataset.do)),
  );
}
function phrase(i) {
  app.net.socket.emit("chat", { i });
  closeTalk();
}
export function emote(e = "wave") {
  if (app.lobby) app.net.socket.emit("emote", { e });
  closeTalk();
}
export function bindTalk() {
  const b = $("#talk");
  if (b) b.onclick = openTalk;
  state();
}
addEventListener("pointerdown", (e) => {
  if (panel && !e.target.closest?.("#talkbox, #talk")) closeTalk();
});
addEventListener("keydown", (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.("input") || $("#modal").className) return;
  if (e.code === "KeyC") openTalk();
  else if (panel && /^(Digit|Numpad)[1-9]$/.test(e.code)) {
    const i = +e.code.at(-1) - 1;
    if (PHRASES[i]) phrase(i);
  } else if (panel && e.code === "Escape") closeTalk();
});
export function bubble(id, text) {
  const per = app.people.get(id);
  if (!per) return;
  const q = per.tag.firstChild;
  q.textContent = text;
  q.className = "";
  void q.offsetWidth;
  q.className = "on";
  clearTimeout(per.sayT);
  per.sayT = setTimeout(() => (q.className = ""), 3000);
}
// Someone said something: a bubble over their head, and a line in the feed.
export function said({ id, i }) {
  if (store("mute") === "1" && id !== app.net.id) return;
  const text = PHRASES[i];
  if (!text) return;
  bubble(id, text);
  if (id !== app.net.id) say(`<b>${esc(member(id)?.name)}</b> ${esc(text)}`);
  app.audio.play("click", 0.35, 1.5);
}
