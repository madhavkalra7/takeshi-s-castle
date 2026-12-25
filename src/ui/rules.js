// What the panels say, worked out without a page (tests/panels.test.js).
import { BONUS, item, levelOf, xpFor } from "../../shared/catalog.js";
import { dayOf } from "../../shared/daily.js";

// Can this player have this item, and if not, why not?
export function offer(profile, kind, id) {
  const i = item(kind, id);
  if (!profile || !i) return { state: "wait" };
  if (profile.look?.[kind] === id) return { state: "worn" };
  if (!i.price || profile.owned?.[kind]?.includes(id)) return { state: "own" };
  if (i.season) return { state: "season" };
  if ((i.level || 1) > profile.level) return { state: "level", need: i.level };
  if (i.price > profile.coins)
    return { state: "poor", need: i.price - profile.coins };
  return { state: "buy", left: profile.coins - i.price };
}

// Where an amount of experience stands between two levels.
export function standing(xp) {
  const level = levelOf(Math.max(0, +xp || 0)),
    from = xpFor(level),
    need = xpFor(level + 1) - from,
    have = Math.max(0, (+xp || 0) - from);
  return { level, have, need, part: have / need };
}

// The run of daily finishes: days in a row that still count, whether today is
// already in, and what the next finish pays.
export function streak(daily, today) {
  const yesterday = dayOf(Date.parse(today + "T00:00:00Z") - 864e5),
    done = daily?.last === today,
    days = done || daily?.last === yesterday ? daily.streak || 0 : 0;
  return {
    days,
    done,
    next: BONUS.daily + BONUS.streak * Math.min(5, days + 1),
  };
}

export function until(ms) {
  const m = Math.floor(ms / 6e4);
  if (m < 1) return "less than a minute";
  const h = Math.floor(m / 60);
  if (h >= 48) return `${Math.floor(h / 24)} days`;
  return h ? `${h} h ${m % 60} min` : `${m} min`;
}
export const number = (n) => Math.round(n).toLocaleString("en");
export const many = (n, one, more = one + "s") =>
  `${number(n)} ${n === 1 ? one : more}`;

// Player codes: 16 signs from an alphabet without I, O, 0 and 1. Takes what
// people type or paste (lower case, spaces, a whole message with the code in
// it) and says what is still wrong with it.
const SIGN = "[A-HJ-NP-Z2-9]",
  WHOLE = new RegExp(
    `(?:^|[^A-Z0-9])(${SIGN}{4}(?:[^A-Z0-9]{1,3}${SIGN}{4}){3})(?![A-Z0-9])`,
  );
export function readCode(raw) {
  const text = String(raw ?? "").toUpperCase(),
    signs = (text.match(WHOLE)?.[1] || text).replace(/[^A-Z0-9]/g, ""),
    odd = [...new Set(signs.match(/[IO01]/g) || [])];
  return {
    text: (signs.slice(0, 16).match(/.{1,4}/g) || []).join("-"),
    ok: signs.length === 16 && !odd.length,
    wrong: odd.length
      ? `Codes never have ${odd.join(" or ")} in them. Have another look at that sign.`
      : signs.length > 16
        ? "That is too long. A code has 16 letters and digits."
        : signs.length && signs.length < 16
          ? `${many(16 - signs.length, "sign")} missing.`
          : "",
  };
}
