// Courses that players put together themselves: a list of ready-made stretches,
// each in one of three strengths. The same list always builds the same course.
export const MOST = 8;
export const SKIES = {
  lakeside: "Day",
  lakeside_sunrise: "Sunrise",
  montorfano: "Mountains",
  shudu_lake: "Evening",
};
const of = (list) => (b, k) => list[k](b);
// `low` ones float on the lake, so the course comes down for them; `wide` ones
// need a wide landing on both sides.
export const PIECES = {
  doors: {
    name: "Doors",
    text: "Some burst open, some don't",
    make: of([
      (b) => b.doors(3),
      (b) => (b.doors(2), b.doors(2)),
      (b) => (b.doors(2), b.doors(1), b.doors(1)),
    ]),
  },
  logs: {
    name: "Rolling logs",
    text: "Keep your feet moving",
    make: of([
      (b) => b.crossLogs(2, 0.6),
      (b) => b.crossLogs(4, 0.9),
      (b) => b.crossLogs(5, 1.3),
    ]),
  },
  longlogs: {
    name: "Log ride",
    text: "Balance along the trunk",
    make: of([
      (b) => b.longLogs(8),
      (b) => b.longLogs(11),
      (b) => b.longLogs(11, 2),
    ]),
  },
  gully: {
    name: "Boulders",
    text: "Uphill, against the rocks",
    wide: true,
    make: of([
      (b) => b.gully(18, 3, 2),
      (b) => b.gully(24, 5, 3),
      (b) => b.gully(28, 7, 4),
    ]),
  },
  barrels: {
    name: "Barrels",
    text: "The rusty ones sink",
    low: true,
    make: of([(b) => b.barrels(4), (b) => b.barrels(6), (b) => b.barrels(8)]),
  },
  cannons: {
    name: "Cannons",
    text: "Use the crates",
    make: of([
      (b) => b.broadside(16, 3),
      (b) => b.broadside(20, 6),
      (b) => b.broadside(24, 8),
    ]),
  },
  wrecking: {
    name: "Wrecking balls",
    text: "Tonnes of swinging steel",
    make: of([
      (b) => b.wrecking(12, 2),
      (b) => b.wrecking(18, 4),
      (b) => b.wrecking(24, 6, 3),
    ]),
  },
  sliders: {
    name: "Ferries",
    text: "Platforms that come and go",
    make: of([(b) => b.sliders(1), (b) => b.sliders(2), (b) => b.sliders(3)]),
  },
  turntables: {
    name: "Turntables",
    text: "Spinning discs with arms",
    make: of([
      (b) => b.turntables(1),
      (b) => b.turntables(2),
      (b) => b.turntables(3),
    ]),
  },
  slick: {
    name: "Greasy ramp",
    text: "And tyres rolling down",
    make: of([
      (b) => b.slick(16, 3.5, 2),
      (b) => b.slick(22, 5.5, 4),
      (b) => b.slick(28, 8, 6),
    ]),
  },
  springs: {
    name: "Trampolines",
    text: "Bounce and steer",
    make: of([
      (b) => b.springs(3, 1.4),
      (b) => b.springs(4, 1.8),
      (b) => (b.springs(6, 2.3), b.ledge(2.1)),
    ]),
  },
  belts: {
    name: "Conveyor belts",
    text: "They run the wrong way",
    make: of([
      (b) => b.belts(10, [-1.4, 1.6, -1.4]),
      (b) => b.belts(14, [2.4, -1.6, 2.4]),
      (b) => b.belts(16, [-3.2, 1.5, -3.2]),
    ]),
  },
  rams: {
    name: "Punching walls",
    text: "Watch them twitch",
    make: of([
      (b) => b.rams(10, 3),
      (b) => b.rams(16, 5),
      (b) => b.rams(20, 7),
    ]),
  },
  fans: {
    name: "Giant fans",
    text: "Lean into the gusts",
    make: of([
      (b) => b.gusts(14, 3),
      (b) => b.headwind(18),
      (b) => (b.gusts(16, 4, 2.8), b.updraft(8.5)),
    ]),
  },
  lilies: {
    name: "Lily pads",
    text: "Only the flowers carry you",
    low: true,
    make: of([(b) => b.pads(5), (b) => b.pads(7), (b) => b.pads(9)]),
  },
  maze: {
    name: "Hedge maze",
    text: "And running mowers",
    make: of([(b) => b.maze(3), (b) => b.maze(4), (b) => b.maze(6)]),
  },
  books: {
    name: "Falling books",
    text: "Never stop",
    make: of([(b) => b.shelf(5), (b) => b.shelf(7), (b) => b.shelf(9)]),
  },
  bridge: {
    name: "Swinging bridge",
    text: "Under fire",
    make: of([
      (b) => b.swing(8, 1),
      (b) => b.swing(10, 3),
      (b) => b.swing(12, 6),
    ]),
  },
};
const FLOOR = 2.4;
export function compose(b, plan) {
  plan.list.forEach(([id, k], i) => {
    const piece = PIECES[id],
      next = PIECES[plan.list[i + 1]?.[0]];
    if (piece.low && b.y > FLOOR + 0.05) {
      const down = b.y - FLOOR;
      b.drop(Math.max(8, down * 3.6), down);
    }
    piece.make(b, k);
    if (next)
      piece.wide || next.wide ? b.checkpoint(12, 7) : b.checkpoint(9, 7);
  });
}
// Anything from outside becomes a plan that can be built, or null.
export function tidyPlan(raw) {
  const r = Object(raw),
    list = (Array.isArray(r.list) ? r.list : [])
      .filter(
        (x) =>
          Array.isArray(x) &&
          Object.hasOwn(PIECES, x[0]) &&
          [0, 1, 2].includes(x[1]),
      )
      .slice(0, MOST)
      .map(([id, k]) => [id, k]);
  if (!list.length) return null;
  const text = (v, most) =>
    typeof v === "string"
      ? v
          .replace(/[^\p{L}\p{N}\p{M} '!?.,&-]/gu, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, most)
      : "";
  return {
    name: text(r.name, 24) || "My course",
    by: text(r.by, 16),
    sky: Object.hasOwn(SKIES, r.sky) ? r.sky : "lakeside",
    seed: Number.isInteger(r.seed) ? Math.abs(r.seed) % 2 ** 30 : 1,
    list,
  };
}
// Short name of a plan, the same wherever it is worked out.
export function planId(plan) {
  let a = 0x811c9dc5,
    b = 0x1000193;
  for (const c of JSON.stringify([
    plan.name,
    plan.by,
    plan.sky,
    plan.seed,
    plan.list,
  ])) {
    a = Math.imul(a ^ c.codePointAt(0), 0x01000193);
    b = Math.imul(b ^ (c.codePointAt(0) + 77), 0x85ebca6b);
  }
  return "x" + (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
export const planInfo = (plan) => ({
  id: planId(plan),
  name: plan.name,
  type: "race",
  sky: plan.sky,
  time: 40 + 28 * plan.list.length,
  blurb: `${plan.list.map(([id]) => PIECES[id].name).join(", ")}.${plan.by ? ` Built by ${plan.by}.` : ""}`,
  plan,
});
