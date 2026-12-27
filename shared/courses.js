import { euler } from "./sim.js";
import { BOONS } from "./sim.js";
import { compose, planInfo, tidyPlan } from "./plans.js";
import { CUT, GOAL, LONG, SIDE, WIDE, lineUp } from "./football.js";
import * as mat from "./kabaddi.js";
import { score } from "./statue.js";
import { YARD, YARD_BLOCKS } from "./drive.js";
import * as floor from "./memory.js";
import { HALF } from "./paint.js";
import { FIELD } from "./kursi.js";
// Every course runs towards -Z above a lake (water level y = 0).
export const COURSES = [
  {
    id: "splinter",
    name: "Splinter Run",
    type: "race",
    sky: "lakeside",
    time: 110,
    blurb: "Five walls of doors. Some burst open. Some really don't.",
  },
  {
    id: "logdrive",
    name: "Log Drive",
    type: "race",
    sky: "montorfano",
    time: 120,
    blurb: "Spinning timber over cold water. Keep your feet moving.",
  },
  {
    id: "gully",
    name: "Boulder Gully",
    type: "race",
    sky: "lakeside_sunrise",
    time: 120,
    blurb: "Uphill sprint. The hill is throwing rocks.",
  },
  {
    id: "barrels",
    name: "Barrel Bay",
    type: "race",
    sky: "lakeside",
    time: 110,
    blurb: "Floating barrels. The rusty ones sink.",
  },
  {
    id: "broadside",
    name: "Broadside",
    type: "race",
    sky: "shudu_lake",
    time: 120,
    blurb: "Narrow jetties under cannon fire. Use the crates.",
  },
  {
    id: "wrecking",
    name: "Wrecking Yard",
    type: "race",
    sky: "shudu_lake",
    time: 120,
    blurb: "Tonnes of swinging steel and one skinny walkway.",
  },
  {
    id: "turntable",
    name: "Turntables",
    type: "race",
    sky: "lakeside_sunrise",
    time: 120,
    blurb: "Spinning discs with sweeper arms. Time the jump.",
  },
  {
    id: "slick",
    name: "Slick Rise",
    type: "race",
    sky: "montorfano",
    time: 120,
    blurb: "Greased ramps and runaway tyres.",
  },
  {
    id: "springs",
    name: "Springboard",
    type: "race",
    sky: "lakeside",
    time: 120,
    blurb: "Trampolines over open water. Bounce, steer, don't miss.",
  },
  {
    id: "punch",
    name: "Punch Line",
    type: "race",
    sky: "shudu_lake",
    time: 120,
    blurb: "Conveyor belts that fight back, and walls that throw punches.",
  },
  {
    id: "bigblow",
    name: "Big Blow",
    type: "race",
    sky: "montorfano",
    time: 130,
    blurb: "Giant fans. Lean into the gusts, and ride the updrafts.",
  },
  {
    id: "lilypads",
    name: "Lily Pads",
    type: "race",
    sky: "lakeside",
    time: 110,
    blurb: "Only pads with a flower carry you. Look before you leap.",
  },
  {
    id: "hedgerow",
    name: "Hedgerow",
    type: "race",
    sky: "montorfano",
    time: 140,
    blurb: "A garden maze, and the mowers have been left running.",
  },
  {
    id: "topshelf",
    name: "Top Shelf",
    type: "race",
    sky: "lakeside_sunrise",
    time: 120,
    blurb: "Giant books that slip away under your feet. Never stop.",
  },
  {
    id: "ropewalk",
    name: "Rope Walk",
    type: "race",
    sky: "montorfano",
    time: 120,
    blurb: "A bridge that swings, and cannons that know it.",
  },
  {
    id: "tubrun",
    name: "Tub Run",
    type: "race",
    sky: "lakeside",
    time: 110,
    high: 17,
    tubs: true,
    blurb: "Downhill in a bathtub. Steer round the buoys.",
  },
  {
    id: "lighthouse",
    name: "The Lighthouse",
    type: "race",
    sky: "lakeside_sunrise",
    time: 140,
    blurb: "Everything at once, out to the light at the end of the pier.",
  },
  {
    id: "fair",
    name: "Midnight Fair",
    type: "race",
    scene: "fair",
    always: "night",
    since: "2026-12-28",
    sky: "lakeside",
    time: 130,
    blurb: "Spinning teacups, stamping hammers and a thousand little lights.",
  },
  {
    id: "snow",
    name: "Snowball Pass",
    type: "race",
    scene: "snow",
    always: "clear",
    since: "2026-12-28",
    sky: "montorfano",
    time: 130,
    blurb:
      "Up through rolling snowballs, over drifting ice, down between pines.",
  },
  {
    id: "desert",
    name: "Dune Run",
    type: "race",
    scene: "desert",
    always: "clear",
    since: "2026-12-28",
    sky: "lakeside_sunrise",
    time: 130,
    blurb: "Sandstorms, crumbling pillars and a fort whose gates never rest.",
  },
  {
    id: "statue",
    name: "Statue!",
    type: "race",
    statue: true,
    sky: "lakeside_sunrise",
    time: 120,
    blurb:
      "Run while the music plays. Freeze when it stops. Two slips and out.",
  },
  {
    id: "pakdam",
    name: "Pakdam-Pakdai",
    type: "survival",
    catch: true,
    stay: true,
    sky: "lakeside",
    time: 100,
    blurb: "Whoever is caught catches too. Be the last one free.",
  },
  {
    id: "kabaddi",
    name: "Kabaddi",
    type: "kabaddi",
    stay: true,
    sky: "lakeside_sunrise",
    time: 170,
    blurb: "Cross the line, touch them, and get home on one breath.",
  },
  {
    id: "sweep",
    name: "The Sweep",
    type: "survival",
    sky: "lakeside_sunrise",
    time: 100,
    blurb: "Three arms, one platform, always faster. Last one dry wins.",
  },
  {
    id: "fallthrough",
    name: "Fallthrough",
    type: "survival",
    sky: "lakeside",
    time: 120,
    blurb: "Every tile drops once you touch it. Four floors, then the lake.",
  },
  {
    id: "crossfire",
    name: "Crossfire",
    type: "survival",
    sky: "shudu_lake",
    time: 100,
    blurb: "Cannons on every side and a deck that keeps shrinking.",
  },
  {
    id: "bombtag",
    name: "Bomb Tag",
    type: "survival",
    bomb: true,
    sky: "lakeside",
    time: 170,
    blurb: "Got the bomb? Touch somebody. Then run.",
  },
  {
    id: "eggrun",
    name: "Egg Run",
    type: "race",
    egg: true,
    sky: "lakeside",
    time: 150,
    blurb:
      "Carry an egg to the finish. Hard knocks, dives and long drops break it.",
  },
  {
    id: "hightide",
    name: "High Tide",
    type: "climb",
    sky: "montorfano",
    time: 120,
    blurb:
      "Climb faster than the water. If your checkpoint floods, you're out.",
  },
  {
    id: "crown",
    name: "Crown Chase",
    type: "crown",
    crown: true,
    sky: "lakeside_sunrise",
    time: 100,
    blurb: "Hold the crown the longest. Everybody else wants it too.",
  },
  {
    id: "grinder",
    name: "The Grinder",
    type: "boss",
    boss: true,
    sky: "shudu_lake",
    time: 100,
    blurb:
      "Everybody against one machine. Shove the buttons while they are lit.",
  },
  {
    id: "tug",
    name: "Tug of War",
    type: "tug",
    sky: "shudu_lake",
    time: 75,
    blurb: "Two teams, one rope, cold water in between. Pull on the beat.",
  },
  {
    id: "football",
    name: "Lake Football",
    type: "football",
    sky: "lakeside",
    time: 150,
    blurb: "Two teams, two goals, no referee. Tackles are head first.",
  },
  {
    id: "rumble",
    name: "Rickshaw Rumble",
    type: "survival",
    rumble: true,
    stay: true,
    sky: "lakeside_sunrise",
    time: 110,
    blurb:
      "Drive, aim, splash. Crack the pots on their backs and guard your own.",
  },
  {
    id: "gallery",
    name: "Balloon Gallery",
    type: "gallery",
    stay: true,
    sky: "lakeside",
    time: 60,
    blurb: "Stand still and shoot straight. Stars pay triple, bombs cost you.",
  },
  {
    id: "memory",
    name: "Memory Floor",
    type: "survival",
    quiz: true,
    sky: "lakeside",
    time: 128,
    blurb: "Remember the pictures. All tiles but the right ones will drop.",
  },
  {
    id: "lattu",
    name: "Lattu",
    type: "survival",
    tops: true,
    sky: "lakeside_sunrise",
    time: 90,
    blurb: "Giant spinning tops, faster and faster. Do not get flicked off.",
  },
  {
    id: "kursi",
    name: "Kursi",
    type: "survival",
    stools: true,
    stay: true,
    sky: "lakeside",
    time: 170,
    blurb: "When the music stops, find a stool. There is always one too few.",
  },
  {
    id: "riot",
    name: "Colour Riot",
    type: "paint",
    stay: true,
    sky: "lakeside_sunrise",
    time: 75,
    blurb: "Every step paints the floor. The most tiles in your colour win.",
  },
  {
    id: "longhaul",
    name: "The Long Haul",
    type: "race",
    sky: "montorfano",
    time: 200,
    blurb: "A bit of everything, back to back.",
  },
];
// Never offered in the course list: it has its own button.
export const PRACTICE = {
  id: "practice",
  name: "Warm-up",
  type: "practice",
  sky: "lakeside",
  time: 600,
  blurb: "Thirty seconds to learn the moves.",
};
// For two, with a mode of its own: neither gets far without the other.
export const DUO = {
  id: "duo",
  name: "Two's Company",
  type: "race",
  duo: true,
  sky: "lakeside",
  time: 180,
  blurb:
    "Two people, one way through. Hold the plate, and your partner gets on.",
};
// Courses that players made, as far as this side has heard of them.
const made = new Map();
export function register(raw) {
  const plan = tidyPlan(raw);
  if (!plan) return null;
  const info = planInfo(plan);
  made.delete(info.id);
  made.set(info.id, info);
  if (made.size > 500) made.delete(made.keys().next().value);
  return info;
}
export const courseInfo = (id) =>
  id === "practice"
    ? PRACTICE
    : id === "duo"
      ? DUO
      : COURSES.find((c) => c.id === id) || made.get(id);
export const WEATHERS = ["clear", "rain", "night", "storm"];
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
class Builder {
  constructor(seed) {
    this.r = rng(seed);
    this.seed = seed;
    this.parts = [];
    this.checkpoints = [];
    this.hints = [];
    this.props = [];
    this.steps = [];
    this.winds = [];
    this.plates = [];
    this.stations = [];
    this.z = 0;
    this.y = 2.4;
  }
  add(part) {
    part.id = this.parts.length;
    part.rot ||= [0, 0, 0];
    part.m = euler(...part.rot);
    this.parts.push(part);
    return part;
  }
  box(x, y, z, w, h, d, mat, extra) {
    return this.add({
      shape: "box",
      p: [x, y, z],
      s: [w / 2, h / 2, d / 2],
      mat,
      ...extra,
    });
  }
  cyl(x, y, z, r, h, mat, extra) {
    return this.add({ shape: "cyl", p: [x, y, z], r, h, mat, ...extra });
  }
  ball(x, y, z, r, mat, extra) {
    return this.add({ shape: "sphere", p: [x, y, z], r, mat, ...extra });
  }
  prop(model, x, y, z, s = 1, ry = 0) {
    this.props.push({ model, p: [x, y, z], s, ry });
  }
  hint(z0, z1, xs, doors) {
    this.hints.push({ z0, z1, xs, doors });
  }
  // Goes before the hints so far, so it can start on the deck before a
  // section. With a height it only counts for those who stand that high.
  lead(z0, z1, xs, y) {
    this.hints.unshift({ z0, z1, xs, y });
  }
  pick(a) {
    return a[Math.floor(this.r() * a.length)];
  }
  // Solid platform whose top is at the cursor height; advances the cursor.
  deck(w, d, mat = "deck", x = 0) {
    this.box(x, this.y - 0.25, this.z - d / 2, w, 0.5, d, mat);
    this.z -= d;
  }
  checkpoint(w = 9, d = 8, rails = true) {
    const at = this.z;
    this.deck(w, d, "deck");
    this.checkpoints.push({
      at: at - 1,
      p: [0, this.y, at - d / 2 - 1.2],
      w: w - 2.2,
    });
    this.hint(at, at - d, [0]);
    if (rails)
      for (const s of [-1, 1])
        this.box(
          s * (w / 2 - 0.1),
          this.y + 0.5,
          at - d / 2,
          0.16,
          1,
          d,
          "rail",
        );
    for (const s of [-1, 1])
      this.prop("flag", s * (w / 2 - 0.2), this.y, at - 0.4);
  }
  start() {
    this.checkpoints.push({ at: 99, p: [0, this.y, -5.6], w: 11 });
    this.box(0, this.y - 0.25, -5, 14, 0.5, 14, "deck");
    this.box(0, this.y + 0.6, 1.9, 14, 1.2, 0.3, "rail");
    for (const s of [-1, 1])
      this.box(s * 6.9, this.y + 0.5, -5, 0.16, 1, 14, "rail");
    this.prop("gantry", 0, this.y, -10.8, 14);
    this.z = -12;
    this.hint(2, -12, [0]);
  }
  finish() {
    const z = this.z;
    this.finishZ = z - 3;
    this.box(0, this.y - 0.25, z - 9, 14, 0.5, 18, "deck");
    this.box(0, this.y + 0.75, z - 17.8, 14, 1.5, 0.4, "pad", {
      tint: 0xd8342b,
    });
    for (const s of [-1, 1])
      this.box(s * 6.9, this.y + 0.5, z - 9, 0.16, 1, 18, "rail");
    this.prop("finish", 0, this.y, z - 3, 14);
    this.hint(z, z - 18, [0]);
    this.z = z - 18;
  }
  // A wall with a gate, or water with a sunken bridge: a plate on either side
  // opens it, so one holds it for the other, and then the other way round.
  station(bridge = false) {
    const y = this.y,
      z0 = this.z,
      side = this.r() < 0.5 ? 1 : -1;
    let z, ids;
    this.deck(9, 7.5);
    if (bridge) {
      z = this.z;
      ids = [
        this.box(0, y - 0.25, z - 4.2, 2.6, 0.5, 8.6, "deck", {
          motion: { k: "rise", hold: 2.6, drop: 2.9 },
        }).id,
      ];
      this.z -= 8.4;
    } else {
      z = this.z - 0.3;
      for (const s of [-1, 1])
        this.box(s * 2.95, y + 1.6, z, 3.3, 3.2, 0.6, "pad", {
          tint: 0x1f9d94,
        });
      ids = [
        this.box(0, y + 1.45, z, 2.6, 2.9, 0.4, "pad", {
          tint: 0xe8622a,
          motion: { k: "gate", hold: 1.4, drop: 3.3 },
        }).id,
      ];
    }
    const z1 = this.z;
    this.deck(9, 7.5);
    const a = [side * 3, y, z0 - 4.6],
      b = [-side * 3, y, z1 - 3.4];
    for (const p of [a, b]) this.plates.push({ p, r: 0.95, opens: ids });
    this.stations.push({
      z: (z + z1) / 2,
      near: z,
      far: z1,
      a,
      b,
      id: ids[0],
      bridge,
    });
    for (const s of [-1, 1])
      for (const [q, d] of [
        [z0, 7.5],
        [z1, 7.5],
      ])
        this.box(s * 4.4, y + 0.5, q - d / 2, 0.16, 1, d, "rail");
    this.hint(z0, this.z, [0]);
  }
  // Moving air in a box of half sizes `s` round `p`: {v, per, on, ph}.
  wind(p, s, v, more) {
    this.winds.push({ p, s, v, ...more });
  }
  // A walkway without rails and fans that blow across it in turns.
  gusts(d, fans, w = 3.4) {
    const z0 = this.z;
    this.deck(w, d);
    for (let i = 0; i < fans; i++) {
      const side = i % 2 ? 1 : -1,
        z = z0 - ((i + 0.5) / fans) * d,
        per = 3 + this.r() * 0.6;
      this.wind(
        [0, this.y + 1.5, z],
        [6, 2.2, d / fans / 2 - 0.4],
        [-side * 5.6, 0, 0],
        {
          per,
          on: 1.5,
          ph: this.r(),
        },
      );
      this.prop("fan", side * 6.4, this.y + 1.5, z, 1.5, -side * (Math.PI / 2));
    }
    this.hint(z0, z0 - d, [0]);
  }
  // Too wide for any jump: a fan under it carries whoever dares.
  updraft(d, w = 5) {
    const z = this.z - d / 2;
    this.wind([0, this.y + 0.4, z], [w / 2, 3.2, d / 2 + 0.3], [0, 38, 0], {});
    this.prop("lift", 0, 0.55, z, Math.min(w, d) / 2 - 0.2);
    this.hint(this.z + 1, z - d / 2, [0]);
    this.gap(d);
  }
  // Uphill into a head wind, with crates to hide behind.
  headwind(d, w = 7) {
    const z0 = this.z;
    this.deck(w, d);
    this.wind(
      [0, this.y + 1.5, z0 - d / 2],
      [w / 2 + 1, 2.4, d / 2],
      [0, 0, 4.9],
      {
        per: 3.6,
        on: 2,
        ph: this.r(),
      },
    );
    const xs = [];
    for (let z = z0 - 4, i = 0; z > z0 - d + 3; z -= 4.2, i++) {
      const x = (i % 2 ? 1 : -1) * (0.8 + this.r() * 1.2);
      this.box(x, this.y + 0.6, z, 1.2, 1.2, 1.2, "crate");
      xs.push(-Math.sign(x) * 1.9);
      this.hint(z + 2.2, z - 2, [-Math.sign(x) * 1.7]);
    }
    for (const s of [-1, 1])
      this.box(s * (w / 2 - 0.1), this.y + 0.5, z0 - d / 2, 0.16, 1, d, "rail");
    for (const s of [-1, 1])
      this.prop("fan", s * 1.9, this.y + 4.4, z0 - d - 0.6, 1.5, 0);
  }
  // Pads on open water. Those in flower hold for a while; the bare ones go
  // under at once. There is always a way from flower to flower.
  pads(rows) {
    let good = 1 + Math.floor(this.r() * 2);
    this.hint(this.z + 3, this.z - 1, [(good - 1.5) * 2.7]);
    for (let i = 0; i < rows; i++) {
      this.z -= 2.5;
      const also = this.r() < 0.45 ? Math.floor(this.r() * 4) : good,
        xs = [];
      for (let j = 0; j < 4; j++) {
        const safe = j === good || j === also,
          x = (j - 1.5) * 2.7 + (this.r() - 0.5) * 0.2;
        if (!safe && this.r() < 0.2) continue;
        if (j === good) xs.push(x);
        this.cyl(x, this.y - 0.12, this.z, 1.2, 0.24, "lily", {
          flower: safe,
          motion: {
            k: "tile",
            delay: safe ? 6 : 0.06,
            back: 2.4,
            ph: this.r() * 6,
            bob: 0.03,
          },
        });
      }
      this.hint(this.z + 2.3, this.z - 0.2, xs);
      good = Math.max(0, Math.min(3, good + this.pick([-1, 0, 1])));
    }
    this.z -= 1.5;
  }
  // A maze that always leads on: every hedge has one true gap and up to two that
  // end in a closed corner. Mowers go up and down the long ways.
  maze(rows, cols = 5) {
    const cell = 3.3,
      deep = 4.4,
      W = cols * cell,
      z0 = this.z,
      at = (c) => (c - (cols - 1) / 2) * cell,
      hedge = (x, z, w, d) => this.box(x, this.y + 1.15, z, w, 2.3, d, "hedge");
    this.deck(W + 0.8, rows * deep + 1.2, "lawn");
    let from = 2,
      dead = [];
    for (let i = 0; i <= rows; i++) {
      const z = z0 - 0.6 - i * deep;
      // The hedge across, open at `from` and at the ends of blind alleys.
      for (let c = 0; c < cols; c++)
        if (c !== from && !dead.includes(c)) hedge(at(c), z, cell + 0.05, 0.6);
      this.hint(i ? z + deep - 0.6 : z0 + 3, z - 0.6, [at(from)]);
      if (i === rows) break;
      for (const s of [-1, 1])
        hedge(s * (W / 2 + 0.1), z - deep / 2, 0.6, deep + 0.3);
      let to = Math.floor(this.r() * cols);
      if (to === from) to = (from + this.pick([1, 2, cols - 1])) % cols;
      const lo = Math.min(from, to),
        hi = Math.max(from, to),
        free = [];
      for (let c = 0; c < cols; c++) if (c < lo || c > hi) free.push(c);
      // Walls along: always beside a blind alley, never across the true way.
      for (let c = 0; c < cols - 1; c++) {
        const own = c >= lo && c < hi;
        if (
          !own &&
          (dead.includes(c) || dead.includes(c + 1) || this.r() < 0.4)
        )
          hedge(at(c) + cell / 2, z - deep / 2, 0.6, deep - 0.5);
      }
      if (hi - lo > 1 || (hi > lo && i % 2)) {
        const x = (at(lo) + at(hi)) / 2;
        this.box(x, this.y + 0.42, z - deep / 2, 1.15, 0.84, 1.3, "mower", {
          hit: 7.5,
          motion: {
            k: "slide",
            a: [(at(hi) - at(lo)) / 2, 0, 0],
            per: 3.4 + (hi - lo) * 1.1 + this.r(),
            ph: this.r(),
          },
        });
      }
      from = to;
      // Next row's blind alleys must not touch its true way, so they are taken
      // from what this row leaves over, and closed off there.
      dead = [];
      if (i < rows - 1)
        for (const c of free)
          if (Math.abs(c - to) > 1 && this.r() < 0.5) dead.push(c);
      this.blind = dead;
    }
    this.z = z0 - rows * deep - 1.2;
  }
  // Books on end in three rows. Each slips away a moment after it is stepped on
  // and comes back later; the bookends between them stay.
  shelf(rows) {
    const inks = [0xa33a2e, 0x2f6b70, 0xd09a34, 0x4a5d8a, 0x6d4a72, 0x587a45];
    let high = 0;
    this.hint(this.z + 3, this.z - rows * 2.3 - 1, [-3.1, 0, 3.1]);
    for (let i = 0; i < rows; i++) {
      this.z -= 2.3;
      high = Math.max(-0.35, Math.min(0.45, high + (this.r() - 0.5) * 0.6));
      for (const x of [-3.1, 0, 3.1]) {
        const h = 3.1 + this.r() * 0.2,
          y = this.y + high + (this.r() - 0.5) * 0.2;
        this.box(x, y - h / 2, this.z, 2.7, h, 1.6, "book", {
          tint: this.pick(inks),
          motion: {
            k: "tile",
            delay: 1.3 + this.r() * 0.4,
            back: 1.5,
            ph: this.r() * 6,
          },
        });
      }
    }
    this.z -= 1.6;
  }
  // Planks on ropes that swing like a snake, with cannons on both sides.
  swing(planks, shots) {
    const z0 = this.z,
      d = 2.05;
    for (let i = 0; i < planks; i++) {
      const k = Math.min(1, (i + 0.5) / 3, (planks - i - 0.5) / 3);
      this.box(0, this.y - 0.14, this.z - d / 2, 2.7, 0.28, d - 0.06, "plank", {
        motion: { k: "slide", a: [1.15 * k, 0, 0], per: 4.6, ph: i * 0.07 },
      });
      this.z -= d;
    }
    this.hint(z0 + 2, this.z, [0]);
    for (let i = 0; i < shots; i++) {
      const z = z0 - ((i + 0.8) / (shots + 0.4)) * planks * d,
        side = i % 2 ? 1 : -1,
        v = 15,
        g = 0.35,
        per = 2.6 + this.r() * 1.2;
      this.ball(side * 24, this.y + 0.9, z, 0.36, "shot", {
        hit: 8.5,
        motion: {
          k: "shot",
          v: [-side * v, 0.5 * 9.8 * g * (24 / v), 0],
          g,
          per,
          ph: this.r() * per,
          life: 2.9,
        },
      });
      this.prop(
        "cannon",
        side * 25.2,
        this.y + 0.15,
        z,
        1,
        (-side * Math.PI) / 2,
      );
    }
  }
  // A slide with running water: it carries people faster than they can run.
  chuteDown(len, drop, buoys, w = 9) {
    const a = Math.atan2(-drop, len),
      L = Math.hypot(drop, len),
      v = 5.6,
      y0 = this.y,
      z0 = this.z;
    this.box(
      0,
      y0 - drop / 2 - 0.15 / Math.cos(a),
      z0 - len / 2,
      w,
      0.3,
      L + 0.1,
      "slide",
      {
        rot: [a, 0, 0],
        belt: [0, -v, v * Math.tan(a)],
      },
    );
    for (const s of [-1, 1])
      this.box(
        s * (w / 2 + 0.2),
        y0 - drop / 2 + 0.35,
        z0 - len / 2,
        0.4,
        1.3,
        L,
        "slidewall",
        {
          rot: [a, 0, 0],
        },
      );
    let side = this.pick([-1, 1]);
    for (let i = 0; i < buoys; i++) {
      const k = (i + 0.9) / (buoys + 0.5),
        z = z0 - len * k,
        y = y0 - drop * k;
      // Two buoys, and a clear way past them that changes sides.
      const open = side * (1.4 + this.r() * 1.6);
      for (const x of [open - side * 2.9, open - side * 5.1])
        if (Math.abs(x) < w / 2 - 0.4)
          this.cyl(x, y + 0.6, z, 0.62, 1.7, "buoy", {
            tint: i % 2 ? 0xe8622a : 0xf2b632,
          });
      this.hint(z + (len / (buoys + 0.5)) * 0.95, z - 0.8, [open]);
      side = -side;
    }
    this.hint(z0 - len * 0.7, z0 - len - 1, [0]);
    this.y -= drop;
    this.z -= len;
  }
  gap(d) {
    this.z -= d;
  }
  // ---- obstacle sections -------------------------------------------------
  doors(real, w = 13) {
    const count = 5,
      gate = w / count,
      z0 = this.z;
    this.deck(w, 10, "mud");
    const z = z0 - 7.5,
      order = [0, 1, 2, 3, 4].sort(() => this.r() - 0.5),
      xs = [],
      posts = [],
      panels = [];
    for (let i = 0; i <= count; i++)
      posts.push(
        this.box(-w / 2 + i * gate, this.y + 2.1, z, 0.34, 4.2, 0.5, "post"),
      );
    // High enough for a jump and a dive: a head that catches on the beam would
    // stop its owner dead in an open doorway.
    this.box(0, this.y + 3.95, z, w, 0.7, 0.4, "beam");
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + (i + 0.5) * gate,
        ok = order.indexOf(i) < real;
      const panel = this.box(
        x,
        this.y + 1.35,
        z,
        gate - 0.36,
        2.7,
        0.16,
        "door",
        {
          pass: ok,
          door: true,
          solid: !ok,
          tint: this.pick([0xb5402f, 0x2f6f8f, 0xc79a3a, 0x4d7a4a]),
        },
      );
      panels.push(panel.id);
      xs.push(x);
    }
    // The doors left and right of each post, so that it can lead people in.
    posts.forEach((p, i) => (p.jamb = [panels[i - 1], panels[i]]));
    this.hint(z0 - 2, z - 0.6, xs, panels);
    for (const s of [-1, 1])
      this.box(s * (w / 2 - 0.08), this.y + 0.5, z0 - 5, 0.16, 1, 10, "rail");
  }
  crossLogs(count, speed = 1) {
    for (let i = 0; i < count; i++) {
      const dir = i % 2 ? 1 : -1;
      this.cyl(0, this.y - 0.85, this.z - 1.7, 0.85, 8, "log", {
        rot: [0, 0, Math.PI / 2],
        motion: {
          k: "log",
          w: dir * speed * (0.9 + this.r() * 0.6),
          ph: i,
          bob: 0.07,
        },
      });
      this.z -= 2.75;
    }
    this.z -= 0.55;
  }
  longLogs(len, lanes = 3) {
    const xs = [];
    for (let i = 0; i < lanes; i++) {
      const x = (i - (lanes - 1) / 2) * 3;
      xs.push(x);
      this.cyl(x, this.y - 0.95, this.z - len / 2 - 0.2, 0.95, len, "log", {
        rot: [Math.PI / 2, 0, 0],
        motion: {
          k: "log",
          w: (i % 2 ? 1 : -1) * (0.7 + this.r() * 0.7),
          ph: i,
          bob: 0.04,
        },
      });
    }
    this.hint(this.z + 3, this.z - len, xs);
    this.z -= len + 0.4;
  }
  gully(len, rise, rows, w = 12) {
    // Boulders leave the slope into this ditch instead of the deck behind it.
    this.hint(this.z + 3, this.z - 3, [-1.85, 1.85]);
    this.gap(3);
    const y0 = this.y,
      z0 = this.z,
      a = Math.atan2(rise, len),
      L = Math.hypot(rise, len);
    this.box(
      0,
      y0 + rise / 2 - 0.3 / Math.cos(a),
      z0 - len / 2,
      w,
      0.6,
      L + 0.3,
      "dirt",
      { rot: [a, 0, 0] },
    );
    for (const s of [-1, 1])
      this.box(
        s * (w / 2 + 0.5),
        y0 + rise / 2 + 0.6,
        z0 - len / 2,
        1.2,
        2.6,
        L,
        "bank",
        { rot: [a, 0, 0] },
      );
    // Three winding boulder lanes; the rocks between them are the cover.
    const turn = this.r() * 6,
      sway = (k) => 0.7 * Math.sin(k * 5 + turn) * Math.min(1, k * 4);
    for (let i = 0; i < rows; i++) {
      const k = (i + 0.7) / (rows + 0.3);
      for (const s of [-1, 1]) {
        this.cyl(
          s * 1.85 + sway(k),
          y0 + rise * k + 0.7,
          z0 - len * k,
          0.62,
          2.4,
          "rock",
        );
        this.hint(z0 - len * k + 1, z0 - len * k - 1, [-1.85, 0, 1.85]);
      }
    }
    for (const s of [-1, 1])
      this.box(
        s * 6.3,
        y0 + rise + 3.2,
        z0 - len + 0.7,
        0.4,
        8.4,
        0.4,
        "post",
        {
          deco: true,
        },
      );
    this.box(0, y0 + rise + 7.2, z0 - len + 0.7, 13, 0.4, 0.5, "beam", {
      deco: true,
    });
    for (const lane of [-3.7, 0, 3.7]) {
      const v = 7 + this.r() * 2,
        per = L / v + 1.8 + this.r() * 1.2,
        ph = this.r() * per;
      this.box(
        lane,
        y0 + rise + 5.9,
        z0 - len + 0.7,
        2.9,
        2.6,
        2.7,
        "housing",
        {
          deco: true,
        },
      );
      for (const half of [0, 0.5]) {
        const r = 0.92 + this.r() * 0.22,
          off = r / Math.cos(a),
          pts = [[lane + sway(1), y0 + rise + 5.6, z0 - len + 0.7]];
        for (let i = 14; i >= 0; i--) {
          const k = (i / 14) * 0.955;
          pts.push([lane + sway(k), y0 + rise * k + off, z0 - len * k]);
        }
        pts.push(
          [lane, y0 + off, z0 + 0.3],
          [lane, y0 + off - 0.5, z0 + 1.15],
          [lane, -1.8, z0 + 1.8],
        );
        this.ball(lane, pts[0][1], pts[0][2], r, "boulder", {
          hit: 9,
          motion: {
            k: "path",
            pts,
            seg: segs(pts),
            v,
            per,
            ph: ph + half * per,
            r,
          },
        });
      }
    }
    this.y += rise;
    this.z -= len;
  }
  barrels(rows) {
    const lanes = [-3.1, 0, 3.1];
    let good = 1;
    for (let i = 0; i < rows; i++) {
      this.z -= 2.3;
      good = Math.max(0, Math.min(2, good + this.pick([-1, 0, 1])));
      lanes.forEach((x, j) => {
        if (j !== good && this.r() < 0.16) return;
        const safe = j === good;
        this.cyl(
          x + (this.r() - 0.5) * 0.5,
          this.y - 0.5,
          this.z,
          0.95,
          1,
          safe ? "barrel" : "rust",
          {
            motion: {
              k: "tile",
              delay: safe ? 3.2 : 0.55,
              back: 2.2,
              ph: this.r() * 6,
              bob: 0.05,
            },
          },
        );
      });
    }
    this.z -= 1.5;
  }
  broadside(len, shots) {
    const z0 = this.z;
    this.deck(3, len, "deck");
    this.hint(z0, z0 - len, [0]);
    for (let i = 0; i < shots; i++) {
      const z = z0 - ((i + 0.7) / shots) * len,
        side = i % 2 ? 1 : -1,
        v = 19,
        per = 2.1 + this.r() * 1.3,
        g = 0.35;
      const T = 24 / v,
        vy = 0.5 * 9.8 * g * T,
        y = this.y + 0.95;
      this.ball(side * 24, y - 0 + 0, z, 0.34, "shot", {
        hit: 10,
        motion: {
          k: "shot",
          v: [-side * v, vy, 0],
          g,
          per,
          ph: this.r() * per,
          life: 2.35,
        },
      });
      this.prop(
        "cannon",
        side * 25.2,
        y - 0.75,
        z,
        1,
        side > 0 ? -Math.PI / 2 : Math.PI / 2,
      );
      // A crate in the line of fire really stops the ball: walk behind it.
      if (i % 3 === 1)
        this.box(side * 0.95, this.y + 0.65, z, 1.1, 1.3, 1.1, "crate");
    }
  }
  wrecking(len, balls, w = 3.4) {
    const z0 = this.z;
    this.deck(w, len, "steel");
    this.hint(z0, z0 - len, [0]);
    for (let i = 0; i < balls; i++) {
      const z = z0 - ((i + 0.6) / balls) * len;
      this.ball(0, this.y + 8.6, z, 1.05, "wreck", {
        hit: 11,
        motion: {
          k: "pend",
          len: 7.4,
          amp: 0.95,
          per: 3 + this.r() * 0.9,
          ph: this.r(),
        },
      });
      this.prop("crane", 0, this.y, z, 8.6);
    }
  }
  sliders(count) {
    for (let i = 0; i < count; i++) {
      this.z -= 1.1;
      this.box(0, this.y - 0.2, this.z - 1.6, 3.6, 0.4, 3.2, "steel", {
        motion: {
          k: "slide",
          a: [3, 0, 0],
          per: 5.2 + this.r() * 1.4,
          ph: this.r(),
        },
      });
      this.z -= 3.2;
    }
    this.z -= 1.1;
  }
  turntables(count) {
    for (let i = 0; i < count; i++) {
      const R = 4.3;
      this.z -= 0.9;
      const c = [i % 2 ? 1.4 : -1.4, this.z - R],
        dir = i % 2 ? 1 : -1;
      this.cyl(c[0], this.y - 0.25, c[1], R, 0.5, "disc", {
        motion: { k: "spin", c, w: dir * 0.55, ph: 0 },
      });
      this.cyl(c[0], this.y + 0.6, c[1], 0.45, 1.2, "hub");
      this.arm(
        c,
        R - 0.25,
        this.y + 0.42,
        -dir * (1.25 + this.r() * 0.5),
        this.r() * 6,
      );
      this.hint(this.z + 1, this.z - R * 2, [c[0] + 2.2, c[0] - 2.2]);
      this.z -= R * 2;
    }
    this.z -= 0.9;
  }
  arm(c, len, y, w, ph, extra = {}) {
    this.cyl(c[0] + len / 2, y, c[1], 0.2, len, "arm", {
      rot: [0, 0, Math.PI / 2],
      hit: 8,
      motion: { k: "spin", c, w, ph, ...extra },
    });
  }
  // ---- Midnight Fair -------------------------------------------------------
  // Turning plates with cups that ride along. There is room between them.
  teacups(count) {
    for (let i = 0; i < count; i++) {
      const R = 4.6,
        dir = this.pick([-1, 1]),
        from = this.r() * 6;
      this.z -= 0.9;
      const c = [i % 2 ? 1.2 : -1.2, this.z - R],
        motion = { k: "spin", c, w: dir * (0.5 + this.r() * 0.15), ph: 0 };
      this.cyl(c[0], this.y - 0.25, c[1], R, 0.5, "disc", { motion });
      this.cyl(c[0], this.y + 0.6, c[1], 0.5, 1.2, "hub");
      for (let j = 0; j < 4; j++) {
        const a = from + (j / 4) * Math.PI * 2;
        this.cyl(
          c[0] + Math.sin(a) * 2.9,
          this.y + 0.62,
          c[1] + Math.cos(a) * 2.9,
          0.85,
          1.24,
          "cup",
          {
            tint: [0xd8342b, 0x1f8a8c, 0xe0a81c, 0x7a4fa3][j],
            motion: { ...motion },
          },
        );
      }
      this.hint(this.z + 1, this.z - R * 2, [c[0] + 1.6, c[0] - 1.6]);
      this.z -= R * 2;
    }
    this.z -= 0.9;
  }
  // Hammers that stamp on the walkway, one after the other.
  stampers(len, count, w = 4.4) {
    const z0 = this.z,
      ph = this.r(),
      per = 2.7 + this.r() * 0.4;
    this.deck(w, len, "steel");
    this.hint(z0, z0 - len, [0]);
    for (let i = 0; i < count; i++) {
      const z = z0 - ((i + 0.65) / count) * len;
      this.box(0, this.y + 2.75, z, w - 0.3, 1.5, 1.3, "stamper", {
        hit: 8,
        tint: i % 2 ? 0x1f8a8c : 0xd8342b,
        motion: { k: "slide", a: [0, 1.85, 0], per, ph: ph + i * 0.37 },
      });
      this.prop("frame", 0, this.y, z, w);
    }
  }
  // ---- Snowball Pass -------------------------------------------------------
  // Ice floes that drift from side to side; the current carries whoever stands
  // on one.
  floes(rows) {
    const far = 1.1;
    for (let i = 0; i < rows; i++) {
      this.z -= 3;
      const per = 5.5 + this.r() * 2.5,
        ph = this.r();
      for (const x of [-3.2, 0.2, 3.6])
        this.cyl(x, this.y - 0.3, this.z, 1.45, 0.6, "floe", {
          motion: { k: "slide", a: [far, 0, 0], per, ph },
        });
    }
    this.hint(this.z + rows * 3 + 1, this.z - 1.4, [-3, 0, 3]);
    this.z -= 1.9;
  }
  // Downhill on ice, between pines.
  piste(len, down, rows, w = 10) {
    const a = Math.atan2(-down, len),
      L = Math.hypot(down, len),
      y0 = this.y,
      z0 = this.z;
    this.box(
      0,
      y0 - down / 2 - 0.3 / Math.cos(a),
      z0 - len / 2,
      w,
      0.6,
      L + 0.2,
      "ice",
      { rot: [a, 0, 0], slip: 0.24 },
    );
    for (const s of [-1, 1])
      this.box(
        s * (w / 2 + 0.4),
        y0 - down / 2 + 0.25,
        z0 - len / 2,
        0.8,
        1.2,
        L,
        "bank",
        { rot: [a, 0, 0] },
      );
    let side = this.pick([-1, 1]);
    for (let i = 0; i < rows; i++) {
      const k = (i + 0.9) / (rows + 0.7),
        open = side * (1.3 + this.r() * 1.5);
      for (const x of [open - side * 2.6, open - side * 5, open + side * 2.6])
        if (Math.abs(x) < w / 2 - 0.5)
          this.cyl(x, y0 - down * k + 1, z0 - len * k, 0.34, 2.6, "pine");
      this.hint(z0 - len * k + (len / rows) * 0.9, z0 - len * k - 0.6, [open]);
      side = -side;
    }
    this.hint(z0 - len * 0.75, z0 - len, [0]);
    this.y -= down;
    this.z -= len;
  }
  // ---- Dune Run ------------------------------------------------------------
  // Columns that crumble under whoever stands on them, and rise again.
  pillars(rows) {
    const lanes = [-2.9, 0, 2.9];
    let good = 1;
    this.hint(this.z + 3, this.z - rows * 2.5 - 1, lanes);
    for (let i = 0; i < rows; i++) {
      this.z -= 2.5;
      good = Math.max(0, Math.min(2, good + this.pick([-1, 0, 1])));
      lanes.forEach((x, j) => {
        if (j !== good && this.r() < 0.2) return;
        const h = 4.4;
        this.cyl(
          x + (this.r() - 0.5) * 0.3,
          this.y - h / 2 + (this.r() - 0.5) * 0.24,
          this.z,
          1.12,
          h,
          "pillar",
          {
            motion: {
              k: "tile",
              delay: 1.2 + this.r() * 0.5,
              back: 1.8,
              ph: this.r() * 6,
            },
          },
        );
      });
    }
    this.z -= 1.8;
  }
  // Fort walls with one opening each, and both halves slide.
  gates(count) {
    const z0 = this.z,
      each = 6.4,
      w = 12;
    this.deck(w, count * each + 1.6, "paved");
    for (let i = 0; i < count; i++) {
      const z = z0 - 3.6 - i * each,
        per = 6 + this.r() * 1.6,
        ph = this.r(),
        way = i % 2 ? 1 : -1;
      for (const s of [-1, 1])
        this.box(s * 5.2, this.y + 1.7, z, 7.6, 3.4, 0.9, "fort", {
          motion: { k: "slide", a: [way * 2.5, 0, 0], per, ph },
        });
      this.hint(z + 3.4, z - 1, [-2.2, 0, 2.2]);
    }
    this.hint(this.z + 2, this.z, [0]);
  }
  // Loaded carts on rails, back and forth across the road.
  carts(count, w = 6) {
    const z0 = this.z,
      len = count * 3.6 + 1.4;
    this.deck(w, len, "paved");
    this.hint(z0, z0 - len, [0]);
    for (let i = 0; i < count; i++) {
      const z = z0 - 2.4 - i * 3.6;
      this.box(0, this.y + 0.62, z, 2, 1.2, 1.3, "cart", {
        hit: 8.5,
        motion: {
          k: "slide",
          a: [(i % 2 ? 1 : -1) * 6, 0, 0],
          per: 4.2 + this.r() * 1.2,
          ph: this.r(),
        },
      });
      this.prop("rails", 0, this.y, z, w);
    }
  }
  slick(len, rise, tyres, w = 9) {
    this.gap(2.3);
    const a = Math.atan2(rise, len),
      L = Math.hypot(rise, len),
      y0 = this.y,
      z0 = this.z;
    this.box(
      0,
      y0 + rise / 2 - 0.25 / Math.cos(a),
      z0 - len / 2,
      w,
      0.5,
      L + 0.2,
      "slick",
      { rot: [a, 0, 0], slip: 0.28 },
    );
    for (const s of [-1, 1])
      this.box(
        s * (w / 2 + 0.25),
        y0 + rise / 2 + 0.25,
        z0 - len / 2,
        0.5,
        0.9,
        L,
        "pad",
        { rot: [a, 0, 0], tint: 0x1f5f9e },
      );
    for (let i = 0; i < 3; i++) {
      const k = (i + 0.8) / 3.6;
      this.box(
        (i % 2 ? 1 : -1) * 2,
        y0 + rise * k + 0.25,
        z0 - len * k,
        3,
        0.7,
        0.5,
        "pad",
        { tint: 0xe0b02c },
      );
    }
    for (let i = 0; i < tyres; i++) {
      const x = (i / Math.max(1, tyres - 1) - 0.5) * (w - 2),
        r = 0.5,
        v = 6.5 + this.r() * 2,
        per = L / v + 1.4 + this.r() * 1.4,
        off = r / Math.cos(a);
      // Tyres bounce over the pads they would otherwise roll through.
      const lift = (d) => {
        let h = 0;
        for (let q = 0; q < 3; q++) {
          const e = d - (len * (q + 0.8)) / 3.6;
          if (Math.abs(x - (q % 2 ? 2 : -2)) < 2.05 && Math.abs(e) < 2.6)
            h = 1.15 * (1 - (e / 2.6) ** 2);
        }
        return h;
      };
      const pts = [[x, y0 + rise + off + 2.6, z0 - len + 0.5]];
      for (let d = len - 0.9; d > 0; d -= 0.65)
        pts.push([x, y0 + (rise * d) / len + off + lift(d), z0 - d]);
      pts.push(
        [x, y0 + off, z0],
        [x, y0 + off - 0.5, z0 + 0.8],
        [x, -1.2, z0 + 1.3],
      );
      this.ball(x, pts[0][1], pts[0][2], r, "tyre", {
        hit: 6.5,
        motion: {
          k: "path",
          pts,
          seg: segs(pts),
          v,
          per,
          ph: this.r() * per,
          r,
        },
      });
    }
    this.y += rise;
    this.z -= len;
  }
  // Trampolines over open water. Hold forward and steer the landing.
  springs(rows, spread = 2.1) {
    this.hint(this.z + 3, this.z - 1, [0]);
    this.z -= 1.2;
    let x = 0;
    for (let i = 0; i < rows; i++) {
      const R = 1.75;
      this.cyl(x, this.y - 0.2, this.z - R, R, 0.4, "tramp", { bounce: 10.4 });
      if (i % 2 === 1)
        this.cyl(-x || 3.9, this.y - 0.2, this.z - R, R, 0.4, "tramp", {
          bounce: 10.4,
        });
      this.hint(this.z + 1.4, this.z - R * 2 - 0.6, [x]);
      this.z -= R * 2 + 1.5;
      x = Math.max(-3, Math.min(3, x + this.pick([-1, 1]) * spread));
    }
    this.hint(this.z + 1, this.z - 1, [0]);
  }
  // A raised ledge that only a trampoline reaches.
  ledge(up) {
    this.z -= 0.6;
    this.hint(this.z + 2, this.z - 4, [0]);
    this.deck(9, 3.2);
    for (const x of [-2.6, 0, 2.6])
      this.cyl(x, this.y + 0.16, this.z + 1.35, 1.15, 0.32, "tramp", {
        bounce: 11.2,
      });
    this.y += up;
    this.box(0, this.y - up / 2 - 0.15, this.z - 3, 9, up + 0.3, 6, "stack");
    this.hint(this.z + 3.2, this.z - 6, [0]);
    this.z -= 6;
  }
  // ---- High Tide: everything climbs ----------------------------------------
  // A hill of cargo. Each half has one stair of single steps that zigzags
  // between its two columns; every other face is too high to jump.
  cargo(up, d = 2.4, w = 2.6) {
    const z0 = this.z,
      stairs = [-1, 1].map((s) => {
        const first = this.r() < 0.5 ? 0.5 : 1.5;
        return [first, 2 - first, 2 - first, first].map((c) => s * c * w);
      });
    for (const xs of stairs)
      xs.forEach((x, i) =>
        this.box(
          x,
          this.y + (up * (i + 1) - 0.5) / 2,
          z0 - (i > 1 ? 1.5 : 0.5) * d,
          w - 0.04,
          up * (i + 1) + 0.5,
          d - 0.04,
          "cargo",
        ),
      );
    // Whoever stands on step i heads for the next one.
    for (let i = 0; i < 4; i++)
      this.lead(
        z0 + 4,
        z0 - d * 2,
        stairs.map((xs) => xs[Math.min(i, 2)]),
        i && this.y + up * i - 0.4,
      );
    this.y += up * 4;
    this.z -= d * 2;
  }
  // A sluice: water runs down the middle with a surge every few seconds. The
  // dry catwalk is faster but changes sides halfway, across the current.
  flume(len, up) {
    const w = 5.2,
      deep = 0.5,
      z0 = this.z - 0.9,
      y0 = this.y - deep,
      a = Math.atan2(up, len),
      L = Math.hypot(up, len),
      v = 3.3 + this.r() * 0.4,
      side = this.r() < 0.5 ? 1 : -1,
      X = w / 2 + 0.75,
      along = (k) => [
        this.y + up * k,
        this.z - 0.9 * (1 - k) - (len + 0.9) * k,
      ];
    this.box(0, y0 - 0.1, this.z - 0.45, w, 0.2, 0.96, "grate");
    this.box(
      0,
      y0 + up / 2 - 0.15 / Math.cos(a),
      z0 - len / 2,
      w,
      0.3,
      L + 0.1,
      "flume",
      { rot: [a, 0, 0], belt: [0, v, -v * Math.tan(a)] },
    );
    for (const [s, from, to] of [
      [side, -0.05, 0.6],
      [-side, 0.4, 1],
    ]) {
      const k = (from + to) / 2,
        [y, z] = along(k),
        l = L * (to - from) + 0.05;
      this.box(s * X, y - deep / 2 / Math.cos(a), z, 1.5, deep, l, "catwalk", {
        rot: [a, 0, 0],
      });
      // The other stretch of this side only has a curb.
      const [y2, z2] = along(from > 0 ? from / 2 : (to + 1) / 2);
      this.box(
        s * (w / 2 + 0.1),
        y2 - deep / 2 + 0.05,
        z2,
        0.2,
        deep + 0.1,
        L * (from > 0 ? from : 1 - to),
        "curb",
        { rot: [a, 0, 0] },
      );
      for (let i = 0; i < 2; i++) {
        const [vy, vz] = along(
          Math.max(0.05, from) +
            (to - from) * (0.2 + i * 0.42 + this.r() * 0.16),
        );
        this.box(s * X, vy + 0.28, vz, 1.5, 0.6, 0.5, "valve");
      }
    }
    this.surges(z0, y0, len, up, w - 0.1);
    this.lead(this.z + 2, this.z - len * 0.5, [0, side * X]);
    this.hint(this.z - len * 0.5, z0 - len, [0, -side * X]);
    this.y += up;
    this.z = z0 - len;
  }
  // Waves that chase each other down a wet slope and take along whoever does
  // not jump them.
  surges(z0, y0, len, up, w) {
    const gap = 2.5 + this.r() * 0.5,
      ph = this.r() * gap,
      a = Math.atan2(up, len),
      pts = [
        [0, y0 + up + 0.2, z0 - len],
        [0, y0 + 0.2, z0],
        [0, y0 + 0.1, z0 + 0.5],
        [0, y0 - 2.4, z0 + 0.7],
      ];
    for (let i = 0; i < 2; i++)
      this.box(0, pts[0][1], pts[0][2], w, 0.55, 0.7, "surge", {
        rot: [a, 0, 0],
        motion: {
          k: "path",
          pts,
          seg: segs(pts),
          v: 5.8,
          per: gap * 2,
          ph: ph + i * gap,
          r: Infinity,
        },
      });
  }
  // A water wheel: step on a bucket as it comes up, hop off past the top.
  wheel(up) {
    const R = (up - 0.5) / 0.9,
      n = 6,
      y = this.y + 0.5,
      z = this.z - 0.87 - R,
      w = 0.35 + this.r() * 0.06,
      ph = this.r() * 6;
    this.hint(this.z + 2, this.z - R * 2 - 1.8, [0]);
    for (let i = 0; i < n; i++) {
      const motion = { k: "orbit", r: R, w, ph: ph + (i / n) * Math.PI * 2 };
      this.box(0, y, z, 4.8, 0.24, 1.5, "bucket", { motion });
      // The lip on the inner side keeps riders out of the works.
      this.box(0, y + 0.32, z - 0.69, 4.8, 0.4, 0.12, "lip", { motion });
    }
    this.cyl(0, y, z, R - 0.95, 4.7, "drum", {
      rot: [0, 0, Math.PI / 2],
      motion: { k: "log", w, ph },
    });
    this.y += up;
    this.z -= R * 2 + 1.74;
  }
  // Discs on jets of water. The pump sends all three up together, first at
  // this ledge and half a beat later at the next one.
  geysers(up) {
    const per = 5.4 + this.r() * 0.8,
      ph = this.r();
    for (let k = 0; k < 2; k++) {
      this.lead(this.z + 2, this.z - 3.8, [-3.4, 0, 3.4]);
      for (const x of [-3.4, 0, 3.4])
        this.cyl(x, this.y + up / 4 - 0.15, this.z - 1.9, 1.68, 0.3, "geyser", {
          motion: {
            k: "slide",
            a: [0, up / 4 + 0.08, 0],
            per,
            ph: ph + k / 2 + (this.r() - 0.5) * 0.08,
          },
        });
      this.y += up / 2;
      this.z -= 3.8;
      if (!k) this.deck(10.4, 2);
    }
  }
  // Floating docks on stands. The tide lifts them, so late climbers get lower
  // steps. Water cannons sputter, then sweep some of them clean.
  docks(n, up) {
    const side = this.r() < 0.5 ? 1 : -1,
      stop = this.y + up - 0.25,
      dry = Math.floor(this.r() * 2);
    for (let i = 0; i < n; i++) {
      const y = this.y + (up * (i + 1)) / (n + 1) - 0.25,
        s = side * (i % 2 ? -1 : 1),
        x = s * 1.35;
      this.z -= 1.4;
      this.box(x, y, this.z - 1.3, 3.4, 0.5, 2.6, "dock", {
        motion: { k: "float", trim: 0.15, bob: 0.05, stop, ph: this.r() * 6 },
      });
      if (i % 2 === dry) this.cannon(s, y + 1.15, this.z - 1.3, 5);
      this.hint(this.z + 1.6, this.z - 2.6, [x]);
      this.z -= 2.6;
    }
    this.hint(this.z + 1, this.z - 1.4, [0]);
    this.z -= 1.4;
    this.y += up;
  }
  // A jet of water across the way: it sputters, then blasts.
  cannon(s, y, z, reach) {
    const mouth = 4.9;
    this.cyl(s * (mouth + reach / 2), y, z, 0.32, reach, "jet", {
      rot: [0, 0, Math.PI / 2],
      hit: 8,
      motion: {
        k: "ram",
        a: [-s * reach, 0, 0],
        per: 3 + this.r() * 0.8,
        ph: this.r(),
      },
    });
  }
  // The last scramble: too much water to run up, so hop from cleat to cleat.
  cascade(len, up) {
    const w = 8.4,
      a = Math.atan2(up, len),
      v = 5,
      side = this.r() < 0.5 ? 1 : -1,
      rows = 4;
    this.box(0, this.y - 0.1, this.z - 0.4, w, 0.2, 0.86, "grate");
    this.z -= 0.8;
    this.box(
      0,
      this.y + up / 2 - 0.15 / Math.cos(a),
      this.z - len / 2,
      w,
      0.3,
      Math.hypot(up, len) + 0.1,
      "flume",
      { rot: [a, 0, 0], belt: [0, v, -v * Math.tan(a)] },
    );
    for (let i = 0; i < rows; i++)
      for (const j of [-1, 0, 1]) {
        const k = (i + 0.9) / (rows + 0.6),
          x = j * 2.9 + side * (i % 2 ? -0.8 : 0.8);
        this.box(
          x,
          this.y + up * k - 0.1,
          this.z - len * k,
          1.4,
          0.7,
          0.8,
          "cleat",
        );
      }
    this.surges(this.z, this.y, len, up, w - 0.1);
    this.hint(this.z + 2, this.z - len, [-2.9, 0, 2.9]);
    this.y += up;
    this.z -= len;
  }
  // Trampolines against the end wall of the tank, up and out over its brim.
  brim(up, X) {
    this.hint(this.z + 1, this.z - 3.4, [-2.6, 0, 2.6]);
    this.deck(9, 3.4);
    for (const x of [-2.6, 0, 2.6])
      this.cyl(x, this.y + 0.16, this.z + 1.35, 1.15, 0.32, "tramp", {
        bounce: 11.2,
      });
    this.y += up;
    this.box(0, this.y - 1.32, this.z - 0.1, X * 2, 2.6, 0.2, "brim");
  }
  // Conveyor belts: the arrows show which way each one runs.
  belts(len, speeds, w = 3) {
    const xs = [];
    speeds.forEach((v, i) => {
      const x = (i - (speeds.length - 1) / 2) * w;
      this.box(x, this.y - 0.25, this.z - len / 2, w - 0.06, 0.5, len, "belt", {
        belt: [0, -v],
      });
      if (v > -2) xs.push(x);
    });
    this.hint(this.z + 1, this.z - len, xs);
    this.z -= len;
  }
  // A walkway between walls of rams that twitch before they punch.
  rams(len, count) {
    const z0 = this.z,
      w = 5;
    this.deck(w, len, "steel");
    this.hint(z0, z0 - len, [0]);
    for (let i = 0; i < count; i++) {
      const s = i % 2 ? 1 : -1,
        z = z0 - ((i + 0.6) / count) * len;
      this.box(s * 7.6, this.y + 0.75, z, 3, 2.3, 2.3, "housing", {
        deco: true,
      });
      this.box(s * 4.2, this.y + 0.95, z, 2.6, 1.3, 1.5, "ram", {
        hit: 10,
        motion: {
          k: "ram",
          a: [-s * 3.7, 0, 0],
          per: 2.7 + this.r() * 0.8,
          ph: this.r(),
        },
      });
    }
  }
  // ---- Egg Run: the farmyard ---------------------------------------------
  // A checkpoint with fresh eggs in a trough beside it.
  nest(d = 5.4) {
    const z = this.z - d / 2,
      s = this.pick([-1, 1]);
    this.checkpoint(9, d);
    this.prop("nest", s * 6.3, this.y, z, this.checkpoints.length - 1, s);
  }
  // Sheep hurdles: weave through the gaps, or hop over and risk a knock.
  pens(rows, w = 9) {
    const z0 = this.z,
      len = rows * 4.2 + 1.4;
    this.deck(w, len, "mud");
    for (const s of [-1, 1])
      this.box(
        s * (w / 2 - 0.08),
        this.y + 0.5,
        z0 - len / 2,
        0.16,
        1,
        len,
        "rail",
      );
    let s = this.pick([-1, 1]);
    for (let i = 0; i < rows; i++, s = -s) {
      const z = z0 - 2.6 - i * 4.2,
        x = s * (1.2 + this.r() * 1.9);
      for (const e of [-1, 1]) {
        const from = x + e,
          to = e * (w / 2 - 0.16);
        this.box(
          (from + to) / 2,
          this.y + 0.47,
          z,
          Math.abs(to - from),
          0.94,
          0.12,
          "hurdle",
          { solid: true },
        );
      }
      this.hint(z + 3.6, z - 0.6, [x - 0.15, x + 0.15]);
    }
    this.hint(this.z + 1.5, this.z, [0]);
  }
  // Feed sacks on long ropes swing slowly across a gangway.
  sacks(count) {
    const z0 = this.z,
      len = count * 3.7 + 0.8;
    this.deck(3.4, len);
    this.hint(z0, z0 - len, [0]);
    for (let i = 0; i < count; i++) {
      const z = z0 - 2.3 - i * 3.7;
      this.sack(0, z);
    }
  }
  // Hung from a frame across the way, or from an arm on one side.
  sack(x, z, side = 0) {
    this.cyl(x, this.y + 5.4, z, 0.46, 1.3, "sack", {
      hit: 7,
      motion: {
        k: "pend",
        len: 4.35,
        amp: 0.56,
        per: 3.5 + this.r() * 1.1,
        ph: this.r(),
      },
    });
    this.prop("hoist", x, this.y, z, 5.4, side);
  }
  // Wait for a punt, or walk the pole and mind the sack.
  crossing() {
    const s = this.pick([-1, 1]),
      z0 = this.z,
      wide = 10.4,
      per = 8.6 + this.r() * 0.8,
      ph = this.r();
    for (const z of [z0 - 1.3, z0 - 14.4])
      this.box(0, this.y - 0.25, z, 10, 0.5, 2.6, "deck");
    [-0.6, -3.6].forEach((x, i) =>
      this.box(
        s * x,
        this.y - 0.2,
        z0 - 2.6 - wide / 2,
        2.6,
        0.4,
        2.8,
        "punt",
        { motion: { k: "slide", a: [0, 0, 3.55], per, ph: ph + i / 2 } },
      ),
    );
    this.box(
      s * 3.4,
      this.y - 0.17,
      z0 - 2.6 - wide / 2,
      0.44,
      0.34,
      wide,
      "timber",
    );
    this.sack(s * 3.4, z0 - 2.6 - wide * (0.45 + this.r() * 0.2), s);
    this.hint(z0, z0 - 13.2, [s * 3.4, s * -0.6, s * -3.6]);
    this.z -= 15.7;
    this.hint(z0 - 13.2, this.z, [0]);
  }
  // Over the haystack or round it. Down the far side: step off, never jump.
  haystack() {
    const s = this.pick([-1, 1]),
      z0 = this.z,
      y = this.y,
      up = 2.1;
    for (const [z, d] of [
      [z0 - 2.3, 4.6],
      [z0 - 11.8, 3],
    ])
      this.box(s * 1.075, y - 0.25, z, 9.35, 0.5, d, "deck");
    this.box(-s * 1.9, y + up / 4, z0 - 3.85, 3.4, up / 2, 1.5, "bales");
    this.cyl(s * 1.9, y + 0.16, z0 - 3.2, 1.15, 0.32, "tramp", {
      bounce: 10.4,
    });
    this.box(0, y + up / 2, z0 - 6.8, 7.2, up, 4.4, "bales");
    this.box(s * 4.8, y - 0.25, z0 - 7.45, 1.9, 0.5, 5.7, "deck");
    this.prop("board", 0, y + up, z0 - 8.9, 2);
    this.hint(z0, z0 - 10.4, [-s * 1.9, s * 1.9, s * 4.8]);
    this.z -= 13.3;
    this.hint(z0 - 10.4, this.z, [0]);
  }
  // A windmill whose sails sweep the gangway. Go when one has just passed.
  mill() {
    const z = this.z - 3.3,
      from = (this.r() * Math.PI) / 2,
      w = this.pick([-1, 1]) * (0.42 + this.r() * 0.1);
    this.hint(this.z, this.z - 9.6, [0]);
    this.deck(3.4, 9.6);
    // Two crossed spars make four sails, turning about the course's axis.
    for (const a of [from, from + Math.PI / 2])
      this.box(0, this.y + 6.6, z, 12.4, 0.16, 1.5, "sail", {
        rot: [Math.PI / 2 - a, Math.PI / 2, Math.PI / 2],
        hit: 8,
        motion: { k: "log", w, ph: 0 },
      });
    this.prop("mill", 0, this.y, z - 3.2, 6.6);
  }
  // Round bales roll out of the barn. Wait behind the stacks for a gap.
  balehill(len, rise, rows) {
    this.hint(this.z + 3, this.z - 2.6, [-1.8, 1.8]);
    this.gap(2.6);
    const y0 = this.y,
      z0 = this.z,
      w = 10.8,
      loft = 4.5,
      a = Math.atan2(rise, len),
      L = Math.hypot(rise, len),
      at = (d) => y0 + (rise * d) / len;
    this.box(
      0,
      y0 + rise / 2 - 0.3 / Math.cos(a),
      z0 - len / 2,
      w,
      0.6,
      L + 0.3,
      "field",
      { rot: [a, 0, 0] },
    );
    for (const s of [-1, 1])
      this.box(
        s * (w / 2 + 0.55),
        y0 + rise / 2 + 0.5,
        z0 - len / 2,
        1.1,
        1.2,
        L,
        "bales",
        { rot: [a, 0, 0] },
      );
    for (let i = 0; i < rows; i++) {
      const d = len * (0.18 + (0.54 * i) / (rows - 1));
      for (const s of [-1, 1])
        this.box(
          s * 1.8 + (this.r() - 0.5) * 0.3,
          at(d) + 0.62,
          z0 - d,
          1.5,
          1.5,
          1.1,
          "bales",
        );
      this.hint(z0 - d + 2.2, z0 - d - 0.8, [-3.6, 0, 3.6]);
      this.hint(z0 - d - 0.8, z0 - d - 2.4, [-1.8, 1.8]);
    }
    for (const x of [-3.6, 0, 3.6]) {
      const v = 3.3 + this.r() * 0.7,
        r = 0.78,
        off = r / Math.cos(a),
        // Out of the hatch, down a wooden chute, then on down the hill.
        pts = [
          [x, y0 + rise + loft + r, z0 - len - 2.4],
          [x, y0 + rise + loft + r, z0 - len - 0.2],
          [x, at(len - 3.1) + off, z0 - len + 3.1],
          [x, y0 + off, z0 + 0.2],
          [x, y0 + off - 0.6, z0 + 1],
          [x, -1.6, z0 + 1.5],
        ],
        seg = segs(pts),
        per = seg.reduce((q, l) => q + l) / v + 1.5 + this.r(),
        ph = this.r() * per;
      const drop = loft + rise - at(len - 3.1) + y0,
        slope = Math.atan2(drop, 2.9);
      this.box(
        x,
        at(len - 3.1) + drop / 2 - 0.09 / Math.cos(slope),
        z0 - len + 1.65,
        1.5,
        0.18,
        Math.hypot(drop, 2.9),
        "chute",
        { rot: [slope, 0, 0] },
      );
      for (const half of [0, 0.5])
        this.cyl(x, pts[0][1], pts[0][2], r, 1.24, "roundbale", {
          rot: [0, 0, Math.PI / 2],
          hit: 7,
          motion: { k: "path", pts, seg, v, per, ph: ph + half * per, r },
        });
    }
    this.y += rise;
    this.z -= len;
    this.hint(this.z + 4, this.z - 4.6, [-1.8, 1.8]);
    this.prop("barn", 0, this.y, this.z, loft);
    this.deck(w, 4.6);
  }
  drop(len, down) {
    const a = Math.atan2(-down, len),
      L = Math.hypot(down, len);
    this.box(
      0,
      this.y - down / 2 - 0.25 / Math.cos(a),
      this.z - len / 2,
      7,
      0.5,
      L + 0.2,
      "slick",
      { rot: [a, 0, 0], slip: 0.2 },
    );
    for (const s of [-1, 1])
      this.box(
        s * 3.75,
        this.y - down / 2 + 0.25,
        this.z - len / 2,
        0.5,
        0.9,
        L,
        "pad",
        { rot: [a, 0, 0], tint: 0xd8342b },
      );
    this.y -= down;
    this.z -= len;
  }
}
function segs(pts) {
  return pts
    .slice(1)
    .map((p, i) =>
      Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1], p[2] - pts[i][2]),
    );
}
const LAYOUT = {
  fair(b) {
    b.teacups(2);
    b.checkpoint();
    b.stampers(17, 5);
    b.checkpoint();
    b.sliders(3);
    b.springs(3, 1.4);
    b.checkpoint();
    b.teacups(2);
    b.stampers(11, 3);
  },
  snow(b) {
    b.gully(26, 5, 3);
    b.checkpoint(12, 7);
    b.floes(6);
    b.checkpoint();
    b.piste(40, 7, 6);
    b.checkpoint();
    b.floes(5);
    b.checkpoint(12, 7);
    b.gully(20, 4.5, 2);
  },
  desert(b) {
    b.gusts(18, 4, 3.8);
    b.checkpoint();
    b.carts(4);
    b.pillars(6);
    b.checkpoint(12, 7);
    b.gates(3);
    b.checkpoint();
    b.pillars(5);
    b.gusts(14, 3, 3.8);
    b.carts(3);
  },
  // Broad boards with things to run round, wet patches that make stopping hard,
  // and the big radio at the end.
  statue(b) {
    const w = 13,
      field = (len, rows) => {
        const z0 = b.z;
        b.deck(w, len, "lawn");
        for (const s of [-1, 1])
          b.box(
            s * (w / 2 - 0.08),
            b.y + 0.5,
            z0 - len / 2,
            0.16,
            1,
            len,
            "rail",
          );
        b.hint(z0, b.z, [-3.6, 0, 3.6]);
        for (let i = 0; i < rows; i++) {
          const z = z0 - ((i + 0.6) / rows) * len,
            wet = b.pick([-3.6, 0, 3.6]);
          if (i % 2)
            b.box(wet, b.y + 0.02, z, 3.6, 0.06, 3.2, "slick", { slip: 0.1 });
          else
            for (const x of [-4.8, -1.8, 1.8, 4.8])
              if (b.r() < 0.75)
                b.box(
                  x + (b.r() - 0.5) * 0.8,
                  b.y + 0.62,
                  z,
                  1.25,
                  1.25,
                  1.25,
                  "crate",
                );
        }
      };
    field(26, 5);
    b.checkpoint(w, 6);
    b.gap(2);
    field(28, 6);
    b.checkpoint(w, 6);
    b.crossLogs(2, 0.6);
    field(26, 5);
    b.music = score(rng(b.seed ^ 0x3a1c));
    b.prop("radio", 0, b.y, b.z - 21, 1);
  },
  // A round market yard. What stands in it is known to drive.js alone.
  rumble(b) {
    b.cyl(0, b.y - 0.3, 0, YARD, 0.6, "own");
    b.blocks = YARD_BLOCKS;
    b.reach = YARD;
    b.ring = 11.4;
  },
  // One long counter; the targets are over the water behind it.
  gallery(b) {
    b.spots = Array.from({ length: 12 }, (_, i) => [(i - 5.5) * 1.9, b.y, 6.4]);
    b.box(0, b.y - 0.25, 7, 25, 0.5, 5, "deck");
    b.reach = 12;
  },
  memory(b) {
    b.quiz = floor.score(rng(b.seed ^ 0x77aa));
    for (let i = 0; i < floor.ROW ** 2; i++) {
      const [x, z] = floor.tilePos(i);
      b.box(x, b.y - 0.2, z, 3, 0.4, 3, "own", {
        motion: {
          k: "quiz",
          off: b.quiz
            .filter((q) => q.signs[i] !== q.ask)
            .map((q) => [q.drop, q.back]),
        },
      });
    }
    b.reach = 7.6;
    b.ring = 5;
  },
  // Tops of all sizes, each on a round of its own. They wind up as they go.
  lattu(b) {
    b.cyl(0, b.y - 0.3, 0, 9.2, 0.6, "own");
    const top = (cx, cz, far, r, w, ph, acc) =>
      b.cyl(cx + far, b.y + r * 1.1, cz, r, r * 2.2, "own", {
        hit: 9.5,
        top: true,
        motion: { k: "spin", c: [cx, cz], w, ph, acc, until: 75 },
      });
    const turn = b.r() * Math.PI * 2;
    top(0, 0, 0.01, 1.35, 0.5, 0, 0.01);
    for (let i = 0; i < 2; i++)
      top(0, 0, 7.3, 0.85, 0.42, turn + i * Math.PI, 0.017);
    for (let i = 0; i < 2; i++)
      top(0, 0, 4.1, 0.75, -0.5, turn + 1 + i * Math.PI, 0.02);
    // And one on each side that wanders from the middle to the edge.
    // They begin near the middle, away from where people stand.
    for (const s of [-1, 1])
      top(
        s * 4.4,
        s * 1.2,
        3.1,
        0.6,
        s * 0.7,
        Math.atan2(s * 1.2, -s * 4.4) - s * 0.5,
        0.022,
      );
    b.reach = 9.2;
    b.ring = 5.7;
  },
  kursi(b) {
    b.box(0, b.y - 0.25, 0, FIELD * 2 + 0.6, 0.5, FIELD * 2 + 0.6, "own");
    b.court = [FIELD, FIELD];
    b.reach = FIELD;
    b.ring = 6;
  },
  riot(b) {
    b.box(0, b.y - 0.25, 0, HALF * 2 + 0.6, 0.5, HALF * 2 + 0.6, "own");
    b.court = [HALF, HALF];
    b.reach = HALF;
    b.ring = 7.6;
  },
  // Two halves of a mat. The benches stand behind the back lines.
  kabaddi(b) {
    b.spots = Array.from({ length: 12 }, (_, i) => {
      const [x, z] = mat.lineUp(i);
      return [x, b.y + 0.05, z];
    });
    b.box(
      0,
      b.y - 0.25,
      0,
      (mat.LONG + 3) * 2,
      0.5,
      (mat.WIDE + 1.6) * 2,
      "matting",
    );
    b.court = [mat.LONG, mat.WIDE];
    b.reach = mat.LONG;
  },
  // A yard among low roofs: up by the crates and the trampolines, down anywhere.
  pakdam(b) {
    const R = 11.6;
    b.box(0, b.y - 0.25, 0, R * 2, 0.5, R * 2, "deck");
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const at = ((i + 0.5) / 4 - 0.5) * 2 * R;
        b.box(s * R, b.y + 0.6, at, 0.3, 1.2, R / 2, "rail");
        b.box(at, b.y + 0.6, s * R, R / 2, 1.2, 0.3, "rail");
      }
    const roof = (x, z, w, d) =>
      b.box(x, b.y + 0.65, z, w, 1.3, d, "pad", {
        tint: b.pick([0xc7603a, 0xd99a3a, 0x3f7f86]),
      });
    for (const s of [-1, 1]) {
      roof(s * 6.6, s * 5.8, 5.2, 4.4);
      roof(-s * 7, s * 6.4, 4, 3.6);
      b.box(s * 6.6, b.y + 0.35, s * 2.9, 1.8, 0.7, 1.3, "crate");
      b.box(s * 3.3, b.y + 0.35, s * 6.4, 1.3, 0.7, 1.8, "crate");
      b.box(-s * 4.3, b.y + 0.35, s * 6.4, 1.3, 0.7, 1.8, "crate");
      b.cyl(-s * 7, b.y + 0.12, s * 3.2, 0.95, 0.24, "tramp", { bounce: 9.4 });
      // A plank from roof to roof is too easy: jump.
      b.box(s * 10.6, b.y + 0.62, -s * 0.8, 1.25, 1.25, 1.25, "crate");
      b.box(s * 1.2, b.y + 0.62, s * 10.4, 1.25, 1.25, 1.25, "crate");
    }
    b.cyl(0, b.y + 0.55, 0, 1.9, 1.1, "tramp", { bounce: 10.4 });
    b.court = [R, R];
    b.reach = R;
    b.ring = 3.8;
  },
  splinter(b) {
    b.doors(3);
    b.doors(2);
    b.checkpoint(9, 6);
    b.doors(2);
    b.gap(2.2);
    b.doors(1);
    b.checkpoint(9, 6);
    b.crossLogs(2, 0.6);
    b.doors(1);
  },
  logdrive(b) {
    b.crossLogs(4, 0.9);
    b.checkpoint();
    b.longLogs(11);
    b.checkpoint();
    b.crossLogs(5, 1.3);
    b.checkpoint();
    b.longLogs(9, 2);
    b.crossLogs(2, 1.5);
  },
  gully(b) {
    b.gully(26, 5, 3);
    b.checkpoint(12, 7);
    b.gully(30, 7, 4);
    b.checkpoint(12, 7);
    b.gully(26, 7.5, 3);
  },
  barrels(b) {
    b.barrels(6);
    b.checkpoint();
    b.barrels(8);
    b.checkpoint();
    b.crossLogs(2, 0.7);
    b.barrels(6);
  },
  broadside(b) {
    b.broadside(22, 5);
    b.checkpoint();
    b.broadside(26, 8);
    b.checkpoint();
    b.sliders(2);
    b.broadside(20, 7);
  },
  wrecking(b) {
    b.wrecking(20, 3);
    b.checkpoint();
    b.sliders(3);
    b.checkpoint();
    b.wrecking(26, 6, 3);
  },
  turntable(b) {
    b.turntables(2);
    b.checkpoint();
    b.turntables(3);
    b.checkpoint();
    b.sliders(2);
    b.turntables(1);
  },
  slick(b) {
    b.slick(24, 6, 5);
    b.checkpoint();
    b.drop(18, 5);
    b.crossLogs(3, 1.2);
    b.checkpoint();
    b.slick(30, 9, 6);
    b.checkpoint();
    b.turntables(1);
  },
  springs(b) {
    b.springs(4, 1.4);
    b.checkpoint();
    b.ledge(2.1);
    b.springs(5);
    b.checkpoint();
    b.ledge(2.1);
    b.springs(6, 2.4);
  },
  lilypads(b) {
    b.pads(8);
    b.checkpoint();
    b.pads(9);
    b.checkpoint();
    b.pads(9);
  },
  hedgerow(b) {
    b.maze(5);
    b.checkpoint();
    b.maze(6);
  },
  topshelf(b) {
    b.shelf(9);
    b.checkpoint();
    b.shelf(9);
    b.checkpoint();
    b.shelf(10);
  },
  ropewalk(b) {
    b.swing(11, 4);
    b.checkpoint();
    b.swing(12, 6);
    b.checkpoint();
    b.swing(10, 6);
  },
  tubrun(b) {
    b.chuteDown(44, 5, 7);
    b.checkpoint(9.6, 7);
    b.chuteDown(46, 5, 8);
    b.checkpoint(9.6, 7);
    b.chuteDown(44, 4.6, 8);
  },
  // The last stage of Last Light.
  lighthouse(b) {
    b.swing(8, 3);
    b.checkpoint();
    b.turntables(2);
    b.pads(5);
    b.checkpoint();
    b.headwind(15);
    b.checkpoint();
    b.shelf(5);
    b.ledge(2);
    b.prop("lighthouse", 0, b.y, b.z - 25);
  },
  bigblow(b) {
    b.gusts(20, 4);
    b.checkpoint();
    b.updraft(8.5);
    b.deck(5, 4);
    b.hint(b.z + 4, b.z, [0]);
    b.updraft(10);
    b.checkpoint();
    b.headwind(20);
    b.checkpoint();
    b.gusts(18, 4, 2.8);
    b.updraft(9);
    b.ledge(2);
  },
  punch(b) {
    b.belts(14, [2.4, -1.6, 2.4]);
    b.checkpoint();
    b.rams(20, 7);
    b.checkpoint();
    b.belts(16, [-3.2, 1.5, -3.2]);
    b.gap(1.6);
    b.rams(12, 5);
    b.checkpoint();
    b.belts(12, [-1.8, -1.8, -1.8]);
    b.wrecking(10, 2);
  },
  longhaul(b) {
    b.doors(2);
    b.checkpoint();
    b.crossLogs(4, 1.1);
    b.checkpoint();
    b.wrecking(18, 4);
    b.checkpoint();
    b.springs(3, 1.4);
    b.checkpoint();
    b.rams(12, 4);
    b.gap(1.4);
    b.turntables(2);
    b.checkpoint();
    b.broadside(20, 6);
    b.checkpoint(12, 7);
    b.gully(28, 7, 4);
  },
  eggrun(b) {
    b.pens(3);
    b.nest();
    const parts = [
      () => (b.sacks(3), b.mill()),
      () => b.haystack(),
      () => b.crossing(),
    ];
    while (parts.length) {
      parts.splice(Math.floor(b.r() * parts.length), 1)[0]();
      b.nest();
    }
    b.balehill(17, 3.4, 3);
  },
  hightide(b) {
    // The cargo hill spreads the crowd; what follows comes in any order.
    const mid = [
      () => b.flume(17, 2),
      () => b.wheel(2.9),
      () => b.geysers(3.5),
      () => b.docks(4, 1.1),
    ];
    // Room to get past the start gantry, so that it never hides the hill.
    b.deck(10.4, 3.4);
    b.cargo(0.85);
    b.checkpoint(9, 5);
    while (mid.length) {
      mid.splice(Math.floor(b.r() * mid.length), 1)[0]();
      b.checkpoint(9, 5);
    }
    b.cascade(7, 2.8);
    const x = 9.2;
    b.brim(2.1, x);
    // The tank around it all: half its width, and where it begins and ends.
    b.tide = {
      wait: 5,
      v: 0.2,
      acc: 0.0046,
      top: b.y - 1.02,
      x,
      z0: 3.4,
      z1: b.z,
    };
    for (const p of b.parts)
      if (p.motion?.k === "float") p.motion.tide = b.tide;
  },
  tug(b) {
    b.spots = [];
    for (const s of [-1, 1]) {
      b.box(s * 11, b.y - 0.25, 0, 16, 0.5, 6, "jetty");
      for (let i = 0; i < 6; i++)
        b.spots.push([s * (6 + i * 1.2), b.y + 0.05, i % 2 ? 0.34 : -0.34]);
    }
    b.box(0, b.y - 0.8, -5.4, 5.6, 0.4, 3.6, "drum", {
      deco: true,
      drum: { R: 1.15, y: 1.75, z: -0.2 },
    });
  },
  // The pitch runs along x: team 0 attacks +x. The boards are taller here than
  // they look, because a net hangs above them. src/footballview.js draws it all.
  football(b) {
    b.spots = [];
    for (let i = 0; i < 2 * SIDE; i++) {
      const [x, z] = lineUp(i);
      b.spots.push([x, b.y + 0.05, z]);
    }
    const T = 0.3,
      H = 4.4,
      wall = (x, z, w, d, turn = 0) =>
        b.box(x, b.y + H / 2, z, w, H, d, "boards", { rot: [0, turn, 0] });
    b.box(
      0,
      b.y - 0.25,
      0,
      2 * (LONG + GOAL.deep + 0.9),
      0.5,
      2 * WIDE + 1.6,
      "turf",
    );
    for (const s of [-1, 1]) {
      wall(0, s * (WIDE + T / 2), 2 * LONG + 1, T);
      wall(s * (LONG + GOAL.deep + T / 2), 0, T, 2 * GOAL.half + 0.6);
      for (const q of [-1, 1]) {
        const w = WIDE - GOAL.half;
        wall(s * (LONG + T / 2), q * (GOAL.half + w / 2), T, w);
        wall(s * (LONG + GOAL.deep / 2), q * (GOAL.half + T / 2), GOAL.deep, T);
        const o = T / 2 / Math.SQRT2;
        wall(
          s * (LONG - CUT / 2 + o),
          q * (WIDE - CUT / 2 + o),
          CUT * Math.SQRT2 + 0.2,
          T,
          (s * q * Math.PI) / 4,
        );
      }
    }
  },
  duo(b) {
    b.station();
    b.checkpoint(9, 6);
    b.crossLogs(3, 0.8);
    b.station(true);
    b.checkpoint(9, 6);
    b.doors(2);
    b.station();
    b.checkpoint(9, 6);
    b.turntables(1);
    b.station(true);
    b.checkpoint(9, 6);
    b.wrecking(12, 2);
    b.station();
  },
  // A round deck with the machine in the middle. Its arms get faster, and it
  // spits.
  grinder(b) {
    const c = [0, 0];
    b.cyl(0, b.y - 0.35, 0, 10, 0.7, "disc");
    b.cyl(0, b.y + 1.9, 0, 2.15, 3.8, "hub");
    b.arm(c, 9.8, b.y + 0.32, 0.42, 0.3, { acc: 0.012, until: 70 });
    b.arm(c, 9.8, b.y + 0.32, 0.42, 0.3 + Math.PI, { acc: 0.012, until: 70 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + b.r();
      b.ball(Math.sin(a) * 2.7, b.y + 2.6, Math.cos(a) * 2.7, 0.34, "shot", {
        hit: 8,
        motion: {
          k: "shot",
          v: [Math.sin(a) * 9, 1.4, Math.cos(a) * 9],
          g: 0.8,
          per: 4 + b.r() * 2,
          ph: b.r() * 4,
          life: 0.95,
        },
      });
    }
    b.reach = 9;
    b.ring = 7.4;
  },
  // One lesson after another. Each step ends once a player is past its z.
  practice(b) {
    const step = (id, z = b.z) => b.steps.push({ id, z });
    const sign = (text, w = 9) =>
      b.props.push({
        model: "sign",
        text,
        p: [0, b.y, b.z + 0.2],
        s: w - 0.3,
      });
    b.deck(9, 9);
    step("run", b.z + 3);
    sign("JUMP");
    b.gap(2.4);
    step("jump");
    b.checkpoint();
    b.deck(9, 2);
    sign("JUMP + DIVE");
    // Too wide for a jump alone.
    b.gap(5.7);
    step("dive");
    b.checkpoint();
    // Someone is standing in the way. One shove and they are in the lake.
    b.deck(3, 6);
    sign("SHOVE", 3);
    b.stooge = b.checkpoints.length;
    const at = [0, b.y + 0.05, b.z + 0.6];
    b.checkpoints.push({ at: -1e9, p: at, spots: [at] });
    b.gap(2.2);
    step("shove");
    b.hint(-12, b.z, [0]);
  },
  sweep(b) {
    const c = [0, 0];
    b.cyl(0, b.y - 0.35, 0, 8.6, 0.7, "disc");
    b.cyl(0, b.y + 0.7, 0, 0.7, 1.4, "hub");
    b.arm(c, 8.4, b.y + 0.32, 0.12, 0.262, { acc: 0.036, until: 80 });
    b.arm(c, 8.4, b.y + 0.32, 0.12, 0.262 + Math.PI, { acc: 0.036, until: 80 });
    b.arm(c, 8.4, b.y + 0.76, -0.1, 1.309, { acc: 0.024, until: 80 });
    b.ring = 6;
  },
  fallthrough(b) {
    for (let l = 0; l < 4; l++) {
      const y = b.y + 12 - l * 4;
      for (let q = -5; q <= 5; q++)
        for (let r = -5; r <= 5; r++) {
          if (Math.abs(q + r) > 5) continue;
          b.cyl(2.02 * (q + r / 2), y - 0.2, 1.75 * r, 1.0, 0.4, "hex", {
            layer: l,
            motion: { k: "tile", delay: 1.1, ph: 0 },
          });
        }
    }
    b.y += 12;
    b.ring = 6.6;
  },
  // A square without rails: the crown waits on the stage in the middle, there are
  // crates and walls to run round, and narrow bridges to two islands.
  crown(b) {
    b.box(0, b.y - 0.25, 0, 21, 0.5, 21, "deck");
    b.box(0, b.y + 0.3, 0, 3.2, 0.6, 3.2, "pad", { tint: 0xe0a320 });
    for (const s of [-1, 1]) {
      for (const [i, j] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ])
        b.box(
          s * (5.6 + i * 1.5),
          b.y + 0.4,
          s * (5.6 + j * 1.5),
          1.5,
          0.8,
          1.5,
          "crate",
        );
      b.cyl(-s * 6.6, b.y + 0.12, s * 6.6, 1, 0.24, "tramp", { bounce: 10 });
      b.box(s * 12.4, b.y - 0.2, 0, 3.9, 0.4, 1.5, "deck");
      b.box(s * 16, b.y - 0.25, 0, 3.4, 0.5, 5.4, "deck");
      b.box(0, b.y + 0.55, s * 6.4, 3.8, 1.1, 0.6, "pad", { tint: 0x1f9d94 });
    }
    b.stage = 0.6;
    b.reach = 10;
    b.ring = 8.6;
  },
  // A yard with a wall around it: crates to run round, one big trampoline and two
  // small ones up to it.
  bombtag(b) {
    const R = 11;
    b.box(0, b.y - 0.25, 0, R * 2, 0.5, R * 2, "deck");
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const at = ((i + 0.5) / 4 - 0.5) * 2 * R;
        b.box(s * R, b.y + 0.6, at, 0.3, 1.2, R / 2, "rail");
        b.box(at, b.y + 0.6, s * R, R / 2, 1.2, 0.3, "rail");
      }
    b.cyl(0, b.y + 0.55, 0, 2.3, 1.1, "tramp", { bounce: 10.4 });
    for (const s of [-1, 1])
      b.cyl(s * 3.7, b.y + 0.12, 0, 0.95, 0.24, "tramp", { bounce: 9.4 });
    // One of two layouts, the same from both sides.
    const spots = b.pick([
      [
        [6.2, 5.6, 2.8, 1],
        [2, 6.8, 1, 2.4],
        [7, -1.6, 1, 2.6],
      ],
      [
        [5, 4.4, 1, 3.4],
        [7.4, 7, 2.4, 1],
        [1.6, 7.2, 2.6, 1],
      ],
    ]);
    // Built from single crates, side by side.
    for (const [x, z, w, d] of spots) {
      const [n, k] = [w, d].map((v) => Math.max(1, Math.round(v / 1.25)));
      for (const s of [-1, 1])
        for (let i = 0; i < n * k; i++)
          b.box(
            s * (x + ((i % n) - (n - 1) / 2) * 1.25),
            b.y + 0.62,
            s * (z + (Math.floor(i / n) - (k - 1) / 2) * 1.25),
            1.25,
            1.25,
            1.25,
            "crate",
          );
    }
    b.reach = R;
    b.ring = 8.6;
  },
  crossfire(b) {
    const S = 3.2;
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const ring = Math.max(Math.abs(i), Math.abs(j));
        const at =
          ring === 2 ? 14 + b.r() * 26 : ring === 1 ? 45 + b.r() * 28 : 200;
        b.box(i * S, b.y - 0.25, j * S, S, 0.5, S, "deck", {
          motion: { k: "tile", at, delay: 0, ph: 0 },
        });
      }
    for (let i = 0; i < 12; i++) {
      const side = i % 4,
        lane = ((i * 7) % 5) - 2,
        v = 14,
        g = 0.3,
        T = 24 / v,
        per = 3.4 + b.r() * 2.4;
      const dx = [1, 0, -1, 0][side],
        dz = [0, 1, 0, -1][side];
      const x = -dx * 24 + (dx ? 0 : lane * S),
        z = -dz * 24 + (dz ? 0 : lane * S),
        y = b.y + 0.8;
      b.ball(x, y, z, 0.36, "shot", {
        hit: 9,
        motion: {
          k: "shot",
          v: [dx * v, 0.5 * 9.8 * g * T, dz * v],
          g,
          per,
          ph: b.r() * per,
          life: 3.3,
        },
      });
      b.prop(
        "cannon",
        x - dx * 1.2,
        y - 0.75,
        z - dz * 1.2,
        1,
        Math.atan2(dx, dz),
      );
    }
    b.ring = 5;
  },
};
// Cannonballs end where they meet something solid, so cover is real cover.
function coverShots(parts) {
  const walls = parts.filter(
    (p) => p.shape === "box" && !p.motion && !p.deco && !p.pass,
  );
  for (const { p, r, motion: m } of parts) {
    if (m?.k !== "shot") continue;
    for (let k = 0; k < m.life; k += 0.01) {
      const x = p[0] + m.v[0] * k,
        y = p[1] + m.v[1] * k - 4.9 * k * k * m.g,
        z = p[2] + m.v[2] * k;
      if (
        walls.some(
          (q) =>
            !q.rot[0] &&
            Math.abs(x - q.p[0]) < q.s[0] + r &&
            Math.abs(y - q.p[1]) < q.s[1] + r &&
            Math.abs(z - q.p[2]) < q.s[2] + r,
        )
      ) {
        m.life = k;
        m.stop = true;
      }
    }
  }
}
// Rows of three power-ups on the landings after the first stretch, where nobody
// has to stop for them. Their numbers follow those of the parts.
function lay(b, seed) {
  const r = rng(seed ^ 0x51f7),
    gifts = [];
  b.checkpoints.slice(1).forEach((c) => {
    const z = c.at + 1 - 1.6;
    for (const x of [-2.4, 0, 2.4])
      gifts.push({
        id: b.parts.length + gifts.length,
        p: [x, c.p[1] + 0.95, z],
        boon: 1 + Math.floor(r() * (BOONS.length - 1)),
        // For World.touch: it comes back.
        motion: { k: "gift", delay: 0, back: 3 },
      });
  });
  return gifts;
}
// Races have power-ups, except where everyone has to run the same race (`plain`)
// or carries an egg.
export function buildCourse(id, seed = 1, weather = "clear", plain = false) {
  const info = courseInfo(id);
  if (!info) throw new Error("Unknown course " + id);
  weather = info.always || weather;
  const b = new Builder(seed);
  if (info.high) b.y = info.high;
  // An arena is one place seen from all sides; everything else runs to -Z.
  const survival = info.type === "survival",
    arena =
      survival ||
      [
        "tug",
        "football",
        "crown",
        "boss",
        "kabaddi",
        "gallery",
        "paint",
      ].includes(info.type);
  if (arena) {
    LAYOUT[id](b);
    b.checkpoints = [
      { at: 99, p: [0, b.y, 0], ring: b.ring || 5, spots: b.spots },
    ];
  } else {
    b.start();
    info.plan ? compose(b, info.plan) : LAYOUT[id](b);
    b.finish();
  }
  coverShots(b.parts);
  return {
    ...info,
    seed,
    weather,
    wet: weather === "rain" || weather === "storm",
    night: weather === "night" || weather === "storm",
    survival,
    arena,
    tide: b.tide,
    parts: b.parts,
    props: b.props,
    checkpoints: b.checkpoints,
    hints: b.hints,
    steps: b.steps,
    gifts:
      info.type === "race" && !info.egg && !info.statue && !plain
        ? lay(b, seed)
        : [],
    reach: b.reach,
    stage: b.stage,
    winds: b.winds,
    music: b.music,
    blocks: b.blocks,
    quiz: b.quiz,
    court: b.court,
    ...(b.plates.length && { plates: b.plates, stations: b.stations }),
    stooge: b.stooge,
    finishZ: b.finishZ,
    endZ: b.z,
    topY: b.y,
    killY: -0.7,
  };
}
