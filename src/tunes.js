// Which tune plays where. Places take turns through their list, so two visits
// in a row never sound the same.
import { LOOPS } from "./music.js";
const FAST = ["funk", "latin", "boogie", "pfunk", "chacha", "house"],
  SLOW = ["bossa", "neosoul", "velvet", "midnight"],
  // Courses to be careful on, rather than quick.
  CALM = [
    "fallthrough",
    "lilypads",
    "practice",
    "hightide",
    "ropewalk",
    "eggrun",
  ];
const LISTS = {
  menu: ["funk", "velvet", "boogie", "neosoul", "pfunk", "bossa", "menu"],
  podium: ["boogie", "podium", "chacha"],
};
const turns = new Map();
// The pull of the rope and the finale live from their own music.
const OWN = ["tug", "lighthouse", "kursi"];
let race = 0;
export function tuneFor(place, mode) {
  if (OWN.includes(place)) return place;
  // One tune for the whole night, but for the stools and the showdown.
  if (mode === "mela" && place !== "rumble") return "mela";
  const n = turns.get(place) ?? 0;
  turns.set(place, n + 1);
  if (LISTS[place]) return LISTS[place][n % LISTS[place].length];
  // First a groove, the next time the tune of the course.
  if (n % 2 && LOOPS[place]) return place;
  const list = CALM.includes(place) ? SLOW : FAST;
  return list[race++ % list.length];
}
export const GROOVES = [...FAST, ...SLOW];
