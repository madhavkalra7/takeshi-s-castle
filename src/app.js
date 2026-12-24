import { $, store } from "./ui/kit.js";
import { Audio } from "./audio.js";
import { Input } from "./input.js";
import { Net } from "./net.js";
import { AVATARS } from "./people.js";
// What every screen shares. main.js adds the actions (enter, leave, show…).
export const app = {
  audio: new Audio(),
  input: new Input($("#view")),
  net: new Net(),
  // The room as the server last described it, or null outside one.
  lobby: null,
  // "boot", "home", "lobby", "loading" or "play".
  screen: "boot",
  // While playing: null, then "replay", "podium" or "table" once it is over.
  act: null,
  round: null,
  results: null,
  people: new Map(),
  avatar: Math.max(
    0,
    Math.min(
      AVATARS.length - 1,
      parseInt(store("avatar") ?? Math.floor(Math.random() * AVATARS.length)) ||
        0,
    ),
  ),
};
export const member = (id) => app.lobby?.members.find((m) => m.id === id);
export const isHost = () => app.lobby?.host === app.net.id;
// Modes for one: no rivals, no lobby.
export const SOLO = ["practice", "daily", "trial"];
export const touch = () => app.input.touch;
