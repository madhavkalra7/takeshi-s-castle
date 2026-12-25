// Statue!: run while the music plays. When it stops, whoever still moves is
// caught: back to the last checkpoint the first time, out the second. When it
// plays follows from the seed, so everybody hears the same without being told.
import { TICK } from "./sim.js";
export const GRACE = 0.72 * TICK, // to come to a stop
  WARN = 0.75 * TICK; // the lamp turns yellow
export function score(r) {
  const at = [0]; // starts of play, stop, play, stop...
  let t = 0;
  for (let i = 0; t < 240 * TICK; i++) {
    const play = Math.max(2.1, 3.4 + r() * 3.2 - i * 0.05);
    at.push((t += Math.round(play * TICK)));
    at.push((t += Math.round((1.7 + r() * 1.5) * TICK)));
  }
  return at;
}
// -> {on, at, next}: is there music at this tick, since when and until when.
export function music(course, tick) {
  const list = course.music;
  let i = 0;
  while (i < list.length - 2 && list[i + 1] <= tick) i++;
  return { on: i % 2 === 0, at: list[i], next: list[i + 1] };
}
export const speed = (p) => Math.hypot(p.vx - (p.gx || 0), p.vz - (p.gz || 0));
export class Statue {
  constructor(course, players) {
    this.course = course;
    this.players = players;
    this.cards = new Map();
  }
  // -> [{slot, out}] of those who moved, or null.
  step(tick) {
    const m = music(this.course, tick),
      seen = [];
    if (m.on || tick < m.at + GRACE) return null;
    for (const p of this.players) {
      if (p.done || p.out || p.down > 0 || p.lost > 0) continue;
      // Whoever was shoved is not to blame.
      if (p.stun > 0 || p.safe > 0) continue;
      if (speed(p) < 0.8 && !(p.dive > 0)) continue;
      const n = (this.cards.get(p.slot) || 0) + 1;
      this.cards.set(p.slot, n);
      if (n > 1) p.out = tick;
      else {
        p.lost = 1.2;
        p.vx = p.vz = 0;
      }
      seen.push({ slot: p.slot, out: n > 1 });
    }
    return seen.length ? seen : null;
  }
}
