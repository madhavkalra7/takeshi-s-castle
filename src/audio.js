// Recorded CC0 samples through a small mixer: music, crowd and positional SFX.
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
];
const num = (k, d) => {
  const v = parseFloat(localStorage.getItem(k));
  return Number.isFinite(v) ? v : d;
};
export class Audio {
  constructor() {
    this.vol = { music: num("hl-music", 0.45), sfx: num("hl-sfx", 0.8) };
    this.buffers = {};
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
    comp.threshold.value = -14;
    comp.connect(c.destination);
    this.bus = {};
    for (const k of ["music", "sfx"]) {
      this.bus[k] = c.createGain();
      this.bus[k].gain.value = this.vol[k];
      this.bus[k].connect(comp);
    }
    this.crowdGain = c.createGain();
    this.crowdGain.gain.value = this.level || 0;
    this.crowdGain.connect(this.bus.sfx);
    Promise.all(SFX.map((n) => this.load(n).catch(() => {}))).then(() => {
      this.loop("crowd_loop", this.crowdGain, 0.5);
      this.loop("water_loop", this.crowdGain, 0.35);
    });
    if (this.want) {
      const w = this.want;
      this.want = null;
      this.music(w);
    }
  }
  async load(n) {
    return (this.buffers[n] ||= await this.ctx.decodeAudioData(
      await (await fetch(`/game/audio/${n}.mp3`)).arrayBuffer(),
    ));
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
  crowd(level) {
    this.level = level;
    this.crowdGain?.gain.setTargetAtTime(level, this.ctx.currentTime, 0.6);
  }
  set(k, v) {
    this.vol[k] = v;
    localStorage.setItem("hl-" + k, v);
    if (this.bus)
      this.bus[k].gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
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
      if (gain < 0.012) return;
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
    const s = this.ctx.createBufferSource(),
      g = this.ctx.createGain(),
      p = this.ctx.createStereoPanner();
    s.buffer = b;
    s.playbackRate.value = rate * (0.95 + Math.random() * 0.1);
    g.gain.value = gain;
    p.pan.value = pan;
    s.connect(g).connect(p).connect(this.bus.sfx);
    s.start(this.ctx.currentTime + delay);
  }
  any(list, ...a) {
    this.play(list[Math.floor(Math.random() * list.length)], ...a);
  }
  async music(name) {
    if (this.want === name) return;
    this.want = name;
    if (!this.ctx) return;
    const b = await this.load("music_" + name).catch(() => null);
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
    s.loopStart = 0.05;
    s.loopEnd = b.duration - 0.05;
    g.gain.value = 0;
    g.gain.setTargetAtTime(0.8, t, 0.5);
    s.connect(g).connect(this.bus.music);
    s.start();
    this.track = { s, g };
  }
}
