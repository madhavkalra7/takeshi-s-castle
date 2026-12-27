import { COURSES, courseInfo } from "../../shared/courses.js";
import { clock, store } from "./kit.js";
import { file } from "../files.js";
// Words and small pictures that several screens share.
export const WEATHER = {
  clear: "Clear",
  rain: "Rain",
  night: "Night",
  storm: "Storm",
  mixed: "Surprise",
};
export const KIND = {
  race: "Race",
  survival: "Last one standing",
  climb: "Climb",
  tug: "Two teams",
  football: "Two teams, one ball",
  crown: "Everyone against the king",
  boss: "Everyone against the machine",
  kabaddi: "Two teams, one breath",
  gallery: "Aim and shoot",
  paint: "Most tiles win",
  practice: "Warm-up",
};
export const SPECIAL = {
  lastlight: {
    id: "lastlight",
    name: "Last Light",
    kind: "6 stages, one champion",
    blurb:
      "From morning to night: 12 start, 10, 8, 6, 4 and 3 go on. The last three race to the lighthouse.",
  },
  mela: {
    id: "mela",
    name: "Midnight Mela",
    kind: "6 games, one is left",
    blurb:
      "One night at the fair. Twelve lanterns burn, and one goes dark for everybody who is out: 12, 10, 8, 6, 4, 3, 1.",
  },
  show: {
    id: "show",
    name: "Full show",
    kind: "5 rounds, points add up",
    blurb:
      "Two races, a special game, a survival round and the rickshaw showdown.",
  },
  knockout: {
    id: "knockout",
    name: "Knockout",
    kind: "4 rounds, one champion",
    blurb: "The slowest go home after every round. Be the last one left.",
  },
  guards: {
    id: "guards",
    name: "Guards!",
    kind: "Some run, some stop them",
    blurb:
      "Guards wait on every landing and shove you back. Next time it may be you.",
  },
  duo: {
    id: "duo",
    name: "Two's Company",
    kind: "Two players, together",
    blurb:
      "One holds the plate, the other goes through. Bring a friend, or take a bot.",
  },
  ranked: {
    id: "ranked",
    name: "Ranked match",
    kind: "3 rounds, points at stake",
    blurb: "Three rounds, points added up. Your rank goes up or down.",
  },
  random: {
    id: "random",
    name: "Random course",
    kind: "Surprise",
    blurb: "Let the draw decide.",
  },
};
export const course = (id) => SPECIAL[id] || courseInfo(id);
export const LEVELS = ["easy", "normal", "hard"];

const best = (id) => +store("best-" + id);
const art = (id) =>
  courseInfo(id)?.plan
    ? '<i class="art">DIY</i>'
    : SPECIAL[id]
      ? `<i class="art">${{ show: "5", knockout: "KO", lastlight: "6", mela: "☾", guards: "!", duo: "2", ranked: "★" }[id] || "?"}</i>`
      : `<img src="${file(`shots/${id}.webp`)}" alt="" loading="lazy">`;
// `note` replaces the line with the kind of course.
export function card(c, on, note) {
  const kind =
    c.kind ||
    (c.egg
      ? "Egg race"
      : c.catch
        ? "Catchers and runners"
        : c.rumble
          ? "The showdown"
          : c.quiz
            ? "Think, then stand"
            : c.stools
              ? "Musical chairs"
              : KIND[c.type]);
  return `<button class="card${on ? " on" : ""}" data-map="${c.id}">${art(c.id)}<b>${c.name}</b><small>${note ?? `${kind}${best(c.id) ? ` · best ${clock(best(c.id))}` : ""}`}</small><p>${c.blurb}</p></button>`;
}
export const grid = (current) =>
  `<div class="grid">${[SPECIAL.mela, SPECIAL.lastlight, SPECIAL.knockout, SPECIAL.show, SPECIAL.guards, SPECIAL.duo, SPECIAL.random, ...COURSES].map((c) => card(c, c.id === current)).join("")}</div>`;
export const picture = art;

// Line icons, drawn to match the type.
const icon = (d, box = 24) =>
  `<svg viewBox="0 0 ${box} ${box}" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICON = {
  talk: icon(
    '<path d="M4 5h16v11H11l-5 4v-4H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
  ),
  again: icon('<path d="M5 12a7 7 0 1 0 2.3-5.2"/><path d="M4.5 4v4.2h4.2"/>'),
  menu: icon('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  film: icon('<path d="M4 7h11v10H4zM15 11l5-3v8l-5-3"/>'),
  share: icon(
    '<path d="M12 15V4M8 7.5 12 3.5l4 4"/><path d="M6 11H5v9h14v-9h-1"/>',
  ),
};
// A segmented control. `list` holds [value, label].
export const seg = (name, list, now, label) =>
  `<div class="seg" role="group" aria-label="${label}">${list.map(([v, text]) => `<button data-${name}="${v}" class="${v === now ? "on" : ""}" aria-pressed="${v === now}">${text}</button>`).join("")}</div>`;
export const levels = (now) =>
  seg(
    "level",
    LEVELS.map((d) => [d, d]),
    now,
    "Bot difficulty",
  );
export const skies = (now) =>
  seg(
    "sky",
    ["mixed", "clear", "rain", "night", "storm"].map((w) => [w, WEATHER[w]]),
    now,
    "Weather",
  );
