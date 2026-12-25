// What brings people back: a reward track every month, a league every week and a
// box every day. The server keeps score; the browser reads the same tables.
import { dayOf } from "./daily.js";
export const STEP = 120, // points per step of the track
  AGAIN = 150; // coins instead of something they own already
// Points are the coins earned by playing. Free for everybody.
export const TRACK = [
  { coins: 60 },
  { coins: 60 },
  { kind: "colour", id: "marigold" },
  { coins: 80 },
  { coins: 80 },
  { kind: "colour", id: "peacock" },
  { coins: 100 },
  { coins: 100 },
  { kind: "hat", id: "safa" },
  { coins: 120 },
  { coins: 120 },
  { kind: "colour", id: "rani" },
  { coins: 150 },
  { coins: 200 },
  { coins: 400 },
];
export const seasonOf = (date) => date.slice(0, 7);
export const seasonEnds = (date) => {
  const [y, m] = date.split("-").map(Number);
  return Date.UTC(y, m, 1);
};
export const seasonName = (id) =>
  new Date(id + "-01T00:00:00Z").toLocaleDateString("en-GB", {
    month: "long",
    timeZone: "UTC",
  });
// Points this month as they count on `date`. What was reached last month and not
// collected is paid out in coins.
export function season(s, date) {
  const id = seasonOf(date);
  if (s?.id === id) return { ...s, late: 0 };
  const left = s?.id
    ? TRACK.filter((_, i) => s.xp >= (i + 1) * STEP && !s.got.includes(i))
    : [];
  return {
    id,
    xp: 0,
    got: [],
    late: left.reduce((n, r) => n + (r.coins ?? AGAIN), 0),
  };
}

// Leagues ---------------------------------------------------------------------
// Not to be confused with the ranks of ranked.js.
export const DIVISIONS = [5, 4, 3, 2, 1].map((n) => "Division " + n);
// Points in a week that take you up, and those it takes to stay.
export const UP = [200, 400, 700, 1000, Infinity],
  STAY = [0, 60, 150, 300, 500],
  RISE = [0, 100, 200, 300, 500]; // coins for arriving in a division
export const weekOf = (date) => {
  const t = Date.parse(date + "T00:00:00Z"),
    day = (new Date(t).getUTCDay() + 6) % 7;
  return dayOf(t - day * 864e5);
};
export const weekEnds = (date) =>
  Date.parse(weekOf(date) + "T00:00:00Z") + 7 * 864e5;
export function league(l, date) {
  const week = weekOf(date),
    was = Math.max(0, Math.min(DIVISIONS.length - 1, l?.tier || 0));
  if (l?.week === week) return { ...l, late: 0 };
  if (!l?.week) return { week, score: 0, tier: was, moved: 0, late: 0 };
  // Only the last week they played counts; a holiday costs one step at most.
  const moved = l.score >= UP[was] ? 1 : l.score < STAY[was] ? -1 : 0,
    tier = was + moved;
  return {
    week,
    score: 0,
    tier,
    moved,
    late: moved > 0 ? RISE[tier] : 0,
  };
}

// The daily box ----------------------------------------------------------------
export const BOX = { base: 20, day: 10, luck: 40, seventh: 200 };
export const boxDays = (b, date) => {
  const yesterday = dayOf(Date.parse(date + "T00:00:00Z") - 864e5);
  return b?.last === date || b?.last === yesterday ? b.days : 0;
};
export function openBox(b, date, rand) {
  if (b?.last >= date) return null;
  const days = boxDays(b, date) + 1,
    big = days % 7 === 0;
  return {
    box: { last: date, days },
    big,
    coins: big
      ? BOX.seventh
      : BOX.base +
        BOX.day * Math.min(6, days) +
        Math.floor(rand() * (BOX.luck + 1)),
  };
}
