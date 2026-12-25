// The commentator: one funny line at the right moment, never two at once.
import { app, member } from "./app.js";
import { file, known } from "./files.js";
import { LINES } from "./lines.js";
import { store } from "./ui/kit.js";
// How much a line may push itself forward, and how long before it comes again.
const RANK = {
    first_me: 5,
    boss_won: 5,
    first: 4,
    photo: 4,
    out_me: 4,
    splash_me: 3,
    done_me: 3,
    go: 3,
    lead_me: 3,
    hurry: 3,
    two: 3,
    many: 2,
  },
  REST = {
    splash: 14,
    hit: 20,
    lead: 12,
    lead_me: 15,
    splash_me: 8,
    crown: 9,
    out: 7,
    knock: 9,
    boss: 9,
  },
  GAP = 4.2;
export const voiceOn = () => store("voice") !== "0";
class Commentary {
  constructor() {
    this.said = new Map();
    this.turn = new Map();
    this.until = 0;
    this.rank = 0;
    this.box = document.createElement("div");
    this.box.id = "comm";
    // Read aloud already, and only fun.
    this.box.setAttribute("aria-hidden", "true");
    document.body.append(this.box);
  }
  clear() {
    this.box.className = "";
    this.until = this.rank = 0;
    this.said.clear();
    this.wet = [];
    this.top = this.shown = null;
    this.stop();
  }
  stop() {
    try {
      window.speechSynthesis?.cancel();
    } catch {}
    this.clip?.stop?.();
    this.clip = null;
  }
  // id: a key of LINES; vars: {n: name, k: number}
  say(id, vars = {}) {
    if (!voiceOn() || document.hidden) return false;
    const now = performance.now() / 1000,
      rank = RANK[id] || 1;
    if (now < this.until && rank <= this.rank) return false;
    if (now - (this.said.get(id) ?? -99) < (REST[id] ?? 4)) return false;
    const list = LINES[id],
      i =
        (this.turn.get(id) ?? Math.floor(Math.random() * list.length)) %
        list.length,
      fill = (s) => s.replace("{n}", vars.n ?? "").replace("{k}", vars.k ?? "");
    this.turn.set(id, i + 1);
    this.said.set(id, now);
    this.until = now + GAP;
    this.rank = rank;
    const [shown, spoken] = list[i].map(fill);
    this.box.textContent = shown;
    this.box.className = "on";
    clearTimeout(this.timer);
    this.timer = setTimeout(() => (this.box.className = ""), 3200);
    this.speak(id + (i + 1), shown, spoken);
    return true;
  }
  async speak(id, shown, spoken) {
    this.stop();
    const { audio } = app,
      clip = `audio/voice/${id}.mp3`;
    if (!audio.ctx || audio.vol.sfx < 0.02 || audio.held) return;
    audio.duck(1.8, 0.55);
    if (known(clip)) {
      try {
        const b = (audio.buffers[id] ||= await audio.ctx.decodeAudioData(
          await (await fetch(file(clip))).arrayBuffer(),
        ));
        const s = audio.ctx.createBufferSource();
        s.buffer = b;
        s.connect(audio.bus.sfx);
        s.start();
        this.clip = s;
      } catch {}
      return;
    }
    const talk = window.speechSynthesis;
    if (!talk) return;
    const voices = talk.getVoices(),
      hindi = voices.find((v) => /^hi/i.test(v.lang)),
      indian = voices.find((v) => /^en[-_]IN/i.test(v.lang));
    // Any other voice would only mangle it: then the words on screen will do.
    if (!hindi && !indian) return;
    const u = new SpeechSynthesisUtterance(hindi ? spoken : shown);
    u.voice = hindi || indian;
    u.lang = u.voice.lang;
    u.rate = 1.12;
    u.pitch = 1.08;
    u.volume = Math.min(1, audio.vol.sfx);
    talk.speak(u);
  }
  // Somebody fell in. Three within two seconds are a party.
  fell(id) {
    const now = performance.now() / 1000;
    this.wet = [...(this.wet || []).filter((t) => now - t < 2), now];
    if (id === app.net.id) return this.say("splash_me");
    if (this.wet.length >= 3) return this.say("many");
    if (Math.random() < 0.4) this.say("splash", { n: member(id)?.name });
  }
  // Who leads a race; only once they have kept it for a moment.
  leader(id, dt) {
    if (id !== this.top) ((this.top = id), (this.held = 0));
    this.held += dt;
    if (this.held < 1.3 || this.shown === id) return;
    const first = this.shown === null || this.shown === undefined;
    this.shown = id;
    if (first) return;
    if (id === app.net.id) this.say("lead_me");
    else this.say("lead", { n: member(id)?.name });
  }
}
export const commentary = new Commentary();
