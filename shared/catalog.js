// Everything a player can earn, wear or say. The server and the browser read
// the same lists, so prices and unlocks can never disagree.
export const TEAMS = [
  { name: "Orange", hex: 0xe8622a, css: "#e8622a" },
  { name: "Teal", hex: 0x17a398, css: "#17a398" },
];

// Every coin earned is a point of experience as well. A level is only reached a
// little after the coins would do, so saving up for one thing is never the
// fastest way. Nothing needs more than level 12 (see TRUST in profiles.js).

// Clothes dye. "own" keeps what the contestant walked in wearing.
const COLOURS = [
  { id: "own", name: "Own clothes", price: 0 },
  { id: "orange", name: "Signal orange", price: 120, hex: 0xe8622a },
  { id: "royal", name: "Royal blue", price: 120, hex: 0x2456c4 },
  { id: "crimson", name: "Crimson", price: 160, hex: 0xb51f2e },
  { id: "forest", name: "Forest green", price: 160, hex: 0x2c7a3f },
  { id: "sun", name: "Sunflower", price: 220, hex: 0xf0b323 },
  { id: "violet", name: "Violet", price: 260, hex: 0x6f3fb5 },
  { id: "flamingo", name: "Flamingo", price: 320, hex: 0xe9629a },
  // Only from the monthly track (season.js).
  { id: "marigold", name: "Marigold", price: 400, hex: 0xf28a1c, season: true },
  { id: "peacock", name: "Peacock", price: 400, hex: 0x0c7f86, season: true },
  { id: "rani", name: "Rani pink", price: 400, hex: 0xc4145f, season: true },
  { id: "ice", name: "Ice white", price: 420, hex: 0xf1f4f5, level: 5 },
  { id: "midnight", name: "Midnight", price: 420, hex: 0x20262e, level: 5 },
  { id: "gold", name: "Champion gold", price: 1800, hex: 0xd6a02a, level: 10 },
];
const HATS = [
  { id: "none", name: "No hat", price: 0 },
  { id: "sweatband", name: "Sweatband", price: 80 },
  { id: "cap", name: "Race cap", price: 180 },
  { id: "beanie", name: "Wool beanie", price: 220 },
  { id: "hardhat", name: "Hard hat", price: 300 },
  { id: "straw", name: "Straw hat", price: 380 },
  { id: "party", name: "Party hat", price: 450, level: 5 },
  { id: "cowboy", name: "Cowboy hat", price: 650, level: 6 },
  { id: "chef", name: "Chef's hat", price: 750, level: 6 },
  { id: "tophat", name: "Top hat", price: 950, level: 7 },
  { id: "horns", name: "Horned helmet", price: 1400, level: 9 },
  { id: "safa", name: "Wedding safa", price: 800, season: true },
  { id: "crown", name: "Winner's crown", price: 3000, level: 12 },
];
// Played on the podium, after a finish, and from the emote menu.
const DANCES = [
  { id: "cheer", name: "Big cheer", price: 0 },
  { id: "clap", name: "Round of applause", price: 0 },
  { id: "groove", name: "Easy groove", price: 250 },
  { id: "cool", name: "Cool steps", price: 450, level: 5 },
  { id: "silly", name: "Silly dance", price: 600, level: 6 },
  { id: "fierce", name: "All out", price: 900, level: 7 },
];
export const CATALOG = { colour: COLOURS, hat: HATS, dance: DANCES };
export const KINDS = Object.keys(CATALOG);
export const item = (kind, id) =>
  Object.hasOwn(CATALOG, kind) ? CATALOG[kind].find((i) => i.id === id) : null;
export const PLAIN = { colour: "own", hat: "none", dance: "cheer" };
// Any look from outside becomes one that exists.
export const cleanLook = (look) =>
  Object.fromEntries(
    KINDS.map((k) => [k, item(k, look?.[k]) ? look[k] : PLAIN[k]]),
  );

// Quick chat is a fixed list, so nobody can type anything unkind.
export const PHRASES = [
  "Nice!",
  "Oops…",
  "Good luck!",
  "Wait for me!",
  "Catch me!",
  "Haha!",
  "Thanks!",
  "Rematch?",
  "Arre yaar!",
  "Chalo chalo!",
  "Bach gaya!",
  "Kya baat hai!",
  "Pakad ke dikha!",
  "Ruko zara!",
  "Maza aa gaya!",
  "Ek aur?",
];
export const FREE_EMOTES = ["wave", "cheer", "clap"];

// Levels ------------------------------------------------------------------
export const xpFor = (level) =>
  100 * (level - 1) + 20 * (level - 1) * (level - 2);
export function levelOf(xp) {
  let n = 1;
  while (xp >= xpFor(n + 1)) n++;
  return n;
}
// Coins ---------------------------------------------------------------------
export const POINTS = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
export const BONUS = {
  practice: 60, // first time only
  daily: 80, // first finish of the day
  streak: 15, // per day in a row, up to five
  show: 60, // winning a full show
};
// What one round pays: something for taking part, more for doing well.
export function roundCoins({ points, won, difficulty = "normal", rivals }) {
  if (!rivals) return 5;
  const k = { easy: 0.7, normal: 1, hard: 1.3 }[difficulty] ?? 1;
  return Math.round((8 + points * 2 + (won ? 12 : 0)) * k);
}
