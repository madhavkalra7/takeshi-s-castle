// Counts how the game is used, as plain numbers per day (server/social.js). No
// names, no accounts, nothing that says who it was.
import { app } from "./app.js";
let waiting = [],
  timer = 0;
export function count(name) {
  waiting.push(name);
  timer ||= setTimeout(flush, 1500);
}
function flush() {
  timer = 0;
  if (!app.net.socket.connected) return void (timer = setTimeout(flush, 5000));
  app.net.socket.emit("count", waiting.splice(0, 8));
  if (waiting.length) timer = setTimeout(flush, 500);
}
export const upTo = (v, list) => list.find((x) => v <= x) ?? list.at(-1);
