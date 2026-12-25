// Recorded samples and our own music (tools/music.py) through a small mixer:
// music, crowd and positional effects.
import { LOOPS } from "./music.js";
import { file } from "./files.js";
// The crowd is a backdrop. It must never cover the music.
const CROWD = 0.42,
  // The recording is 39 seconds of clapping; this much of it is enough.
  CLAPPING = 6,
  // More voices than this at once are only noise.
  VOICES = 22;
const SFX = [
  "applause",
  "bell",
  "cannon",
  "click",
  "crowd_loop",
  "crowd_ooh",
  "fanfare",
  "gong",
  "hit01",
  "hit02",
  "hit03",
  "horn",
  "slam01",
  "slam02",
  "slam03",
  "splash1",
  "splash2",
  "splash3",
  "spring",
  "step",
  "thud",
  "water_loop",
  "win",
  "wood01",
  "wood02",
  "wood03",
  "woosh1",
  "woosh2",
  "rain_loop",
  "thunder",
  "drum",
  "heave",
  "crack",
  "coin",
  "level",
  "kick",
  "post",
  "net",
  "whistle",
  "fulltime",
];
const num = (k, d) => {
  const v = parseFloat(localStorage.getItem(k));
  return Number.isFinite(v) ? v : d;
};
export class Audio {
  constructor() {
    this.vol = { music: num("hl-music", 0.45), sfx: num("hl-sfx", 0.8) };
    this.buffers = {};
    this.live = new Set();
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    const go = () => this.unlock();
    for (const e of ["pointerdown", "keydown", "touchend"])
      addEventListener(e, go, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else this.ctx.resume();
    });
  }
  unlock() {
    if (this.ctx)
      return void (
        // iOS reports "interrupted" after a phone call, not "suspended".
        this.ctx.state !== "running" && !document.hidden && this.ctx.resume()
      );
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const c = (this.ctx = new Ctx({ latencyHint: "interactive" })),
      comp = c.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 4;
    comp.knee.value = 12;
    this.out = c.createGain();
    this.out.gain.value = this.held ? 0 : 1;
    comp.connect(this.out).connect(c.destination);
    this.bus = {};
    for (const k of ["music", "sfx"]) {
      this.bus[k] = c.createGain();
      this.bus[k].gain.value = this.vol[k];
    }
    // Under water the music sounds from far away; for a big moment it steps back.
    this.veil = c.createBiquadFilter();
    this.veil.type = "lowpass";
    this.veil.frequency.value = 20000;
    this.space = c.createGain();
    this.gate = c.createGain();
    this.bus.music
      .connect(this.veil)
      .connect(this.space)
      .connect(this.gate)
      .connect(comp);
    this.bus.sfx.connect(comp);
    this.voices = 0;
    this.lately = new Map();
    this.crowdGain = c.createGain();
    this.crowdGain.gain.value = (this.level || 0) * CROWD;
    // Voices from across the water: the shrill part does not carry.
    const far = c.createBiquadFilter();
    far.type = "lowpass";
    far.frequency.value = 2600;
    this.crowdGain.connect(far).connect(this.bus.sfx);
    Promise.all(SFX.map((n) => this.load(n).catch(() => {}))).then(() => {
      this.loop("crowd_loop", this.crowdGain, 0.5);
      this.loop("water_loop", this.crowdGain, 0.35);
      if (this.bed) this.ambient(this.bed.name, this.bed.level);
    });
    if (this.want) {
      const w = this.want;
      this.want = null;
      this.music(w);
    }
  }
  // Silence while something else, the opening film, makes the sound.
  hold(on) {
    this.held = on;
    this.out?.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.25);
  }
  async load(n) {
    return (this.buffers[n] ||= await this.ctx.decodeAudioData(
      await (await fetch(file(`audio/${n}.mp3`))).arrayBuffer(),
    ));
  }
  // Music is long: a decoded track takes tens of megabytes. So only the one
  // that plays is kept, at a rate that suits a phone's memory.
  async score(name) {
    const r = await fetch(file(`audio/music_${name}.mp3`));
    if (!r.ok) throw new Error(name);
    return new OfflineAudioContext(2, 1, 32000).decodeAudioData(
      await r.arrayBuffer(),
    );
  }
  loop(n, out, gain) {
    const b = this.buffers[n];
    if (!b) return;
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain();
    g.gain.value = gain;
    s.buffer = b;
    s.loop = true;
    // Skip encoder padding at both ends for a clean loop.
    s.loopStart = 0.06;
    s.loopEnd = b.duration - 0.06;
    s.connect(g).connect(out);
    s.start();
  }
  // One looped bed at a time (rain, for one). null fades it out.
  ambient(name, level = 0.5) {
    this.bed = name && { name, level };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.air?.name === name)
      return void (name && this.air.g.gain.setTargetAtTime(level, t, 0.5));
    if (this.air) {
      this.air.g.gain.setTargetAtTime(0, t, 0.5);
      this.air.s.stop(t + 3);
      this.air = null;
    }
    const b = name && this.buffers[name];
    if (!b) return;
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain();
    s.buffer = b;
    s.loop = true;
    s.loopStart = 0.06;
    s.loopEnd = b.duration - 0.06;
    g.gain.value = 0;
    g.gain.setTargetAtTime(level, t, 0.5);
    s.connect(g).connect(this.bus.sfx);
    s.start();
    this.air = { name, s, g };
  }
  crowd(level) {
    this.level = level;
    this.crowdGain?.gain.setTargetAtTime(
      level * CROWD,
      this.ctx.currentTime,
      0.9,
    );
  }
  set(k, v) {
    this.vol[k] = v;
    localStorage.setItem("hl-" + k, v);
    if (this.bus)
      this.bus[k].gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }
  // Steps back for a moment, so that a fanfare or a banner can be heard.
  duck(seconds = 1.2, to = 0.45) {
    if (!this.space) return;
    const g = this.space.gain,
      t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(to, t, 0.06);
    g.setTargetAtTime(1, t + seconds, 0.45);
  }
  // Statue!: the music breaks off, and goes on. Rate: it winds down first.
  pause(on, rate = 1) {
    if (!this.gate) return;
    const t = this.ctx.currentTime;
    if (this.paused !== on)
      this.gate.gain.setTargetAtTime((this.paused = on) ? 0 : 1, t, 0.02);
    if (this.track && this.track.rate !== rate) {
      this.track.rate = rate;
      this.track.s.playbackRate.setTargetAtTime(rate, t, 0.12);
    }
  }
  // k: 0 in the open, 1 under water.
  dunk(k) {
    if (this.under === k) return;
    this.under = k;
    this.veil?.frequency.setTargetAtTime(
      k ? 480 : 20000,
      this.ctx.currentTime,
      k ? 0.05 : 0.25,
    );
  }
  // The last seconds of a round push on.
  hurry(on) {
    const rate = on ? 1.06 : 1;
    if (!this.track || this.track.rate === rate) return;
    this.track.rate = rate;
    this.track.s.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.4);
  }
  play(n, gain = 1, rate = 1, at = null, delay = 0) {
    const b = this.buffers[n];
    if (!b || this.ctx.state !== "running") return;
    let pan = 0;
    if (at) {
      const dx = at.x - this.listener.x,
        dz = at.z - this.listener.z,
        d = Math.hypot(dx, dz, at.y - this.listener.y);
      gain *= 1 / (1 + (d / 7) ** 1.6);
      if (gain < 0.02) return;
      pan =
        d < 0.5
          ? 0
          : Math.max(
              -0.8,
              Math.min(
                0.8,
                (dx * Math.cos(this.listener.yaw) -
                  dz * Math.sin(this.listener.yaw)) /
                  d,
              ),
            );
    }
    if (!delay) {
      // Twelve people landing at once are one thud, not twelve.
      const t = this.ctx.currentTime;
      if (t - (this.lately.get(n) ?? -1) < 0.05) return;
      if (this.voices > VOICES && gain < 0.5) return;
      this.lately.set(n, t);
    }
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain(),
      p = this.ctx.createStereoPanner();
    this.voices++;
    const one = { n, s, g };
    this.live.add(one);
    s.onended = () => (this.voices--, this.live.delete(one));
    s.buffer = b;
    s.playbackRate.value = rate * (0.95 + Math.random() * 0.1);
    g.gain.value = gain;
    if (n === "applause") {
      // One audience: new clapping takes over from the old.
      for (const o of this.live) if (o !== one && o.n === n) this.fade(o, 0.3);
      g.gain.setTargetAtTime(0, this.ctx.currentTime + CLAPPING - 1.5, 0.5);
    }
    p.pan.value = pan;
    s.connect(g).connect(p).connect(this.bus.sfx);
    s.start(this.ctx.currentTime + delay);
    if (n === "applause") s.stop(this.ctx.currentTime + delay + CLAPPING + 1);
  }
  fade({ s, g }, seconds) {
    const t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setTargetAtTime(0, t, seconds / 3);
    s.stop(t + seconds * 2);
  }
  // Leaving a match: whatever still rings belongs to it.
  hush() {
    for (const o of this.live) this.fade(o, 0.4);
  }
  any(list, ...a) {
    this.play(list[Math.floor(Math.random() * list.length)], ...a);
  }
  async music(name) {
    if (this.want === name) return;
    this.want = name;
    if (!this.ctx) return;
    const b = await this.score(name).catch(() => null);
    if (!b || this.want !== name) return;
    const c = this.ctx,
      t = c.currentTime;
    if (this.track) {
      this.track.g.gain.setTargetAtTime(0, t, 0.4);
      this.track.s.stop(t + 2);
    }
    const s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = b;
    s.loop = true;
    // The file holds a little more than one time round; any stretch of exactly
    // this length closes without a seam.
    const long = LOOPS[name] || b.duration - 0.1;
    s.loopStart = 0.1;
    s.loopEnd = 0.1 + long;
    g.gain.value = 0;
    g.gain.setTargetAtTime(1, t, 0.5);
    s.connect(g).connect(this.bus.music);
    s.start(0, 0.1);
    this.track = { s, g, rate: 1 };
  }
}
