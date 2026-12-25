import { app } from "../app.js";
import { $, $$, esc } from "./kit.js";
import { course } from "./labels.js";
import { panel } from "./panel.js";
// Rooms that anybody may walk into, fresh every few seconds.
const what = (r) => (r.built ? r.built : course(r.map)?.name || "A course");
export const listRooms = async () => {
  const r = app.net.socket.connected ? await app.net.request("rooms") : null;
  return Array.isArray(r) ? r : null;
};
export function openRooms() {
  let shown = "";
  const box = panel(
      "rooms",
      "Open rooms",
      `<h2>Open rooms</h2><p>Anybody can join these. Pick one, or open your own.</p><div class="list" aria-live="polite"><p>Looking…</p></div><div class="row"><button class="go" id="mkroom">Open my own room</button><button id="quick">Quick match</button></div>`,
      () => clearInterval(timer),
    ),
    list = $(".list", box);
  async function load() {
    const rooms = await listRooms();
    if (!box.isConnected) return;
    const html = !rooms
      ? "<p>No connection to the server just now. This list fills in by itself.</p>"
      : rooms.length
        ? rooms
            .map(
              (r) =>
                `<div class="mate"><span><b>${esc(r.host || "Somebody")}’s room</b><small>${esc(what(r))} · ${r.phase === "lobby" ? "waiting to start" : "playing now"}</small></span><strong>${r.players}/${r.most}</strong><button class="go" data-join="${esc(r.code)}">Join</button></div>`,
            )
            .join("")
        : "<p><b>No open rooms right now.</b> Open one, and it shows up here for everybody.</p>";
    // Not under somebody's finger when nothing has changed.
    if (html === shown) return;
    list.innerHTML = shown = html;
    $$("[data-join]", list).forEach(
      (b) => (b.onclick = () => app.enter("join", { code: b.dataset.join })),
    );
  }
  const timer = setInterval(load, 4000);
  $("#mkroom", box).onclick = () => app.enter("create", { isPublic: true });
  $("#quick", box).onclick = () => app.enter("quick");
  load();
}
