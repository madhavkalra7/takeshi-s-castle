// Three missions a day, the same for everybody, one of each weight. The server
// counts them round by round; the browser reads the same list.
const TIERS = [
  [
    { id: "play", text: "Play 3 rounds", need: 3, of: () => 1 },
    { id: "gifts", text: "Grab 6 power-ups", need: 6, of: (r) => r.gifts },
    { id: "shoves", text: "Shove 5 rivals", need: 5, of: (r) => r.shoves },
    {
      id: "finish",
      text: "Finish 2 races",
      need: 2,
      of: (r) => r.type === "race" && r.done,
    },
  ],
  [
    {
      id: "podium",
      text: "Come in the top three twice",
      need: 2,
      of: (r) => r.rivals > 3 && r.place <= 3,
    },
    {
      id: "dry",
      text: "Finish a race without falling in",
      need: 1,
      of: (r) => r.type === "race" && r.done && !r.falls,
    },
    {
      id: "last",
      text: "Reach the last four of a survival round",
      need: 1,
      of: (r) => r.type === "survival" && r.rivals > 5 && r.place <= 4,
    },
    {
      id: "through",
      text: "Get through 3 knockout rounds",
      need: 3,
      of: (r) => r.through,
    },
  ],
  [
    { id: "win", text: "Win a round", need: 1, of: (r) => r.won },
    {
      id: "beat",
      text: "Beat hard bots into the top three",
      need: 1,
      of: (r) => r.difficulty === "hard" && r.rivals > 3 && r.place <= 3,
    },
    {
      id: "champion",
      text: "Win a full show or a knockout",
      need: 1,
      of: (r) => r.show,
    },
  ],
];
export const REWARD = [40, 60, 90];
export function missionsOf(date) {
  const day = Math.floor(Date.parse(date + "T00:00:00Z") / 864e5);
  return TIERS.map((t, i) => ({
    ...t[(((day * (i + 1) + (day >> 3)) % t.length) + t.length) % t.length],
    coins: REWARD[i],
  }));
}
// Adds a round to what was done today. -> {quests, won: missions just finished}
export function advance(quests, date, round) {
  const today = quests?.date === date ? { ...quests.done } : {},
    won = [];
  for (const m of missionsOf(date)) {
    const was = today[m.id] || 0,
      now = Math.min(m.need, was + Math.max(0, Math.floor(+m.of(round) || 0)));
    if (now > was) today[m.id] = now;
    if (now >= m.need && was < m.need) won.push(m);
  }
  return { quests: { date, done: today }, won };
}
