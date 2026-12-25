// Time trials: one course, one layout, no rivals but your own best run, which is
// kept on this device and runs along as a ghost.
import { store } from "./ui/kit.js";
import { TICK } from "../shared/sim.js";
const EVERY = 6; // ticks between two notes
// Seconds for gold, silver and bronze.
export const MEDALS = {
  splinter: [19, 24, 33],
  logdrive: [15.5, 19, 26],
  gully: [23, 28, 38],
  barrels: [15.5, 20, 28],
  broadside: [16.5, 20.5, 28],
  wrecking: [16, 20.5, 29],
  turntable: [18, 22, 31],
  slick: [22.5, 27, 36],
  springs: [23, 29, 40],
  punch: [19.5, 24, 33],
  eggrun: [36, 45, 62],
  hightide: [26, 32, 44],
  longhaul: [39, 48, 66],
  bigblow: [20.5, 25.5, 35],
  lilypads: [21, 28, 40],
  hedgerow: [20, 26, 36],
  topshelf: [21, 28, 40],
  ropewalk: [15, 18.5, 26],
  tubrun: [16.5, 19, 25],
  lighthouse: [24, 31, 44],
  fair: [23, 28, 39],
  snow: [27, 33, 45],
  desert: [22, 27, 38],
};
export const NAMES = ["Gold", "Silver", "Bronze"];
export const medal = (id, time) =>
  time ? (MEDALS[id] || []).findIndex((s) => time <= s) : -1;
export const bestTrial = (id) => load(id)?.time || 0;
function load(id) {
  try {
    const g = JSON.parse(store("trial-" + id) || "null");
    return g && g.time > 0 && Array.isArray(g.at) ? g : null;
  } catch {
    return null;
  }
}
export class Trial {
  // rival: somebody else's run to race against, from a link
  begin(id, rival = null) {
    this.id = id;
    this.own = load(id);
    this.rival = rival?.course === id ? rival : null;
    this.ghost = this.rival || this.own;
    this.at = [];
    this.splits = [];
    this.last = -1;
  }
  note(p, tick) {
    const n = Math.floor(tick / EVERY);
    if (tick < 0 || n <= this.last || p.done) return;
    // A stutter leaves no holes.
    while (this.last < n) {
      this.last++;
      this.at.push(
        Math.round(p.x * 50),
        Math.round(p.y * 50),
        Math.round(p.z * 50),
        Math.round(p.yaw * 50),
        (p.ground ? 1 : 0) |
          (p.stun > 0 ? 2 : 0) |
          (p.dive > 0 ? 4 : 0) |
          (p.down > 0 ? 8 : 0),
      );
    }
  }
  // At a checkpoint: seconds behind (+) or ahead of (-) the ghost, or null.
  split(cp, tick) {
    const now = tick / TICK,
      was = this.ghost?.splits?.[cp];
    this.splits[cp] = +now.toFixed(2);
    return was ? now - was : null;
  }
  // -> {record, before}
  finish(time) {
    const before = this.own?.time || 0,
      record = !before || time < before;
    this.run = {
      id: this.id,
      time,
      at: [...this.at],
      splits: [...this.splits],
    };
    if (record)
      try {
        store(
          "trial-" + this.id,
          JSON.stringify({ time, at: this.at, splits: this.splits }),
        );
      } catch {
        // No room on the device: the time just does not count next time.
      }
    const { rival } = this;
    return {
      record,
      before,
      ...(rival && { rival: { name: rival.name, time: rival.time } }),
    };
  }
  // Where the ghost is, the way drawPerson() wants to know.
  pose(tick) {
    const a = this.ghost?.at;
    if (!a || tick < 0) return null;
    const i = Math.floor(tick / EVERY) * 5,
      k = (tick % EVERY) / EVERY;
    if (i + 10 > a.length) return null;
    const far = Math.abs(a[i + 5] - a[i]) + Math.abs(a[i + 7] - a[i + 2]) > 150,
      mix = (n) => (a[i + n] + (far ? 0 : (a[i + 5 + n] - a[i + n]) * k)) / 50,
      rate = far ? 0 : TICK / EVERY / 50,
      f = a[i + 4];
    return {
      x: mix(0),
      y: mix(1),
      z: mix(2),
      st: {
        yaw: a[i + 3] / 50,
        vx: (a[i + 5] - a[i]) * rate,
        vy: (a[i + 6] - a[i + 1]) * rate,
        vz: (a[i + 7] - a[i + 2]) * rate,
        ground: f & 1,
        stun: f & 2 ? 0.4 : 0,
        dive: f & 4 ? 0.3 : 0,
        down: f & 8 ? 1 : 0,
      },
    };
  }
}
