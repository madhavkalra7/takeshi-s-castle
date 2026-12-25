// Ranked play: a rating that goes up and down with every match, and a new season
// every month. (The league in season.js is something else: it counts how much
// somebody plays in a week.)
import { seasonOf } from "./season.js";
export const RANKS = [
  { name: "Bronze", css: "#c98352", prize: 0 },
  { name: "Silver", css: "#c3ced6", prize: 150 },
  { name: "Gold", css: "#f2c23d", prize: 300 },
  { name: "Platinum", css: "#5fd6cf", prize: 500 },
  { name: "Diamond", css: "#7db4ff", prize: 750 },
  { name: "Champion", css: "#ff7a4f", prize: 1200 },
];
const PART = 100, // points in a division; three divisions make a rank
  TOP = (RANKS.length - 1) * 3 * PART;
// -> {rank: 0-5, part: "III" | "II" | "I" | "", at, of, name}
export function rankOf(rp) {
  const n = Math.max(0, Math.floor(rp) || 0);
  if (n >= TOP)
    return {
      rank: RANKS.length - 1,
      part: "",
      at: n - TOP,
      of: 0,
      name: RANKS.at(-1).name,
    };
  const rank = Math.floor(n / (3 * PART)),
    part = ["III", "II", "I"][Math.floor((n % (3 * PART)) / PART)];
  return {
    rank,
    part,
    at: n % PART,
    of: PART,
    name: `${RANKS[rank].name} ${part}`,
  };
}
// What a match is worth: the winner gains, the middle holds, the last lose. The
// higher the rank, the better one has to be to stay there.
export function change(rp, place, field) {
  if (!(field > 1)) return 0;
  const { rank } = rankOf(rp),
    k = 1 - (Math.min(field, Math.max(1, place)) - 1) / (field - 1);
  let d = Math.round(-24 + 54 * k + (place === 1 ? 8 : 0) - rank * 4);
  // Beginners lose little, and never fall out of the bottom.
  if (d < 0 && rank === 0) d = Math.round(d / 3);
  return Math.max(-Math.floor(rp), d) || 0;
}
// The rating as it counts on `date`. A new season starts half way down, and pays
// for the best rank of the last one.
export function ranked(r, date) {
  const season = seasonOf(date);
  if (r?.season === season) return { ...r, late: 0 };
  return {
    season,
    rp: Math.floor((r?.rp || 0) / 2),
    best: Math.floor((r?.rp || 0) / 2),
    games: 0,
    wins: 0,
    late: r?.games ? RANKS[rankOf(r.best).rank].prize : 0,
  };
}
// How good the bots are that fill a match.
export const levelFor = (rp) =>
  rp < 300 ? "easy" : rp < 900 ? "normal" : "hard";
