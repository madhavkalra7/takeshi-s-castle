import { COURSES } from "./courses.js";
// One course a day, the same for everyone. Days change at midnight UTC.
export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const hash = (s) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
export function dailyChallenge(date) {
  const day = Math.floor(Date.parse(date + "T00:00:00Z") / 864e5);
  // Walk through the races in an order that is shuffled again every turn.
  // A new course joins on a day of its own: a day never changes half way.
  const races = COURSES.filter(
      (c) => c.type === "race" && !c.statue && !(date < c.since),
    ),
    turn = Math.floor(day / races.length),
    shuffled = (n) =>
      races
        .map((c) => [hash(n + c.id), c.id])
        .sort((a, b) => a[0] - b[0])
        .map((x) => x[1]),
    order = shuffled(turn);
  // The last course of one turn must not open the next.
  if (order[0] === shuffled(turn - 1).at(-1)) order.push(order.shift());
  const h = hash(date);
  const id = order[day % races.length];
  return {
    date,
    course: id,
    seed: 1 + (h % 1e6),
    weather:
      races.find((c) => c.id === id).always ??
      ["clear", "clear", "clear", "night", "rain", "night"][(h >>> 20) % 6],
    ends: (day + 1) * 864e5,
  };
}
