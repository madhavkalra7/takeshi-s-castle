// The Grinder: everybody against one machine. Its buttons light up around its foot;
// shove one while it is lit and the machine takes a knock.
import { TICK } from "./sim.js";
export const BUTTONS = 8,
  RING = 3.05, // how far the buttons are from the middle
  REACH = 1.75;
const LIT = 2,
  STAY = 6.5 * TICK,
  PAUSE = 1.5 * TICK;
export const buttonAt = (i) => {
  const a = ((i + 0.5) / BUTTONS) * Math.PI * 2;
  return [Math.sin(a) * RING, Math.cos(a) * RING];
};
export class Boss {
  // tough: how many knocks it takes for each player
  constructor(players, { rand = Math.random, tough = 4 } = {}) {
    this.players = players;
    this.rand = rand;
    this.max = this.hp = 10 + players.length * tough;
    this.hits = new Map(players.map((p) => [p.slot, 0]));
    this.lit = new Map(); // button -> tick at which it goes out again
    this.wake = Array(LIT).fill(0); // when the next ones light up
    this.wonAt = null;
  }
  step(tick) {
    if (this.wonAt !== null) return;
    for (const [i, until] of this.lit)
      if (tick >= until) (this.lit.delete(i), this.wake.push(tick + PAUSE));
    while (this.wake.length && this.wake[0] <= tick) {
      this.wake.shift();
      const dark = Array.from({ length: BUTTONS }, (_, i) => i).filter(
        (i) => !this.lit.has(i),
      );
      this.lit.set(
        dark[Math.floor(this.rand() * dark.length)],
        tick + STAY * (0.8 + this.rand() * 0.4),
      );
    }
  }
  // The lit button within reach of somebody, or -1.
  near(p) {
    if (p.stun > 0 || p.down > 0 || p.out) return -1;
    let best = -1,
      low = REACH;
    for (const i of this.lit.keys()) {
      const [x, z] = buttonAt(i),
        d = Math.hypot(p.x - x, p.z - z);
      if (d < low) ((low = d), (best = i));
    }
    return best;
  }
  hit(p, tick) {
    const i = this.wonAt === null ? this.near(p) : -1;
    if (i < 0) return -1;
    this.lit.delete(i);
    this.wake.push(tick + PAUSE);
    this.hp--;
    this.hits.set(p.slot, this.hits.get(p.slot) + 1);
    if (this.hp <= 0) {
      this.wonAt = tick;
      this.lit.clear();
    }
    return i;
  }
  state() {
    let mask = 0;
    for (const i of this.lit.keys()) mask |= 1 << i;
    return [this.hp, this.max, mask];
  }
}
