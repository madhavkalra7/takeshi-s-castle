import { randomBytes, randomInt } from "node:crypto";
import {
  World,
  newPlayer,
  step,
  separate,
  shove,
  EV,
  TICK,
} from "../shared/sim.js";
import {
  COURSES,
  WEATHERS,
  buildCourse,
  courseInfo,
} from "../shared/courses.js";
import { CATALOG, PLAIN, POINTS } from "../shared/catalog.js";
import { dailyChallenge, dayOf } from "../shared/daily.js";
import { Tug, botPress } from "../shared/tug.js";
import { Football, footwork } from "../shared/football.js";
import { newBrain, botInput, BOT_NAMES } from "./bots.js";
import { footInput } from "./footbots.js";
import { bombInput, crownInput } from "./bombbots.js";
import { Bomb } from "../shared/bomb.js";
import { Crown } from "../shared/crown.js";
import { Boss } from "../shared/boss.js";
import { Catch } from "../shared/catch.js";
import { Kabaddi } from "../shared/kabaddi.js";
import { Statue, music } from "../shared/statue.js";
import { Rumble } from "../shared/rumble.js";
import { Gallery } from "../shared/gallery.js";
import { Paint } from "../shared/paint.js";
import { Kursi } from "../shared/kursi.js";
import { kabaddiInput, statueInput } from "./kabaddibots.js";
import {
  galleryShot,
  kursiInput,
  memoryInput,
  paintInput,
  rumbleInput,
  rumbleShot,
} from "./arcadebots.js";
import {
  bossInput,
  bossPush,
  duoInput,
  guardInput,
  guardShoves,
} from "./special.js";
import { cleanName, publicName } from "./names.js";
import { levelFor } from "../shared/ranked.js";

export const MAX_PLAYERS = 12,
  AVATARS = 15;
const SIDE = MAX_PLAYERS / 2,
  TUG_POINTS = [10, 3],
  // A win, a draw, a defeat; and one more for every goal, up to three.
  MATCH_POINTS = [10, 6, 3];
const INTRO = 5 * TICK,
  COUNT = 3 * TICK,
  // Until the next round, once everyone sees the table and may vote...
  LOOK = Number(process.env.VOTE_SECONDS) || 5,
  // ...and at the latest, for a slow device that is still showing the replay.
  RESULTS = Math.max(20, LOOK),
  // What is left for the others once three are in.
  LAST_CALL = Number(process.env.LAST_CALL_SECONDS) || 30,
  GRACE = 20,
  // Long enough to switch apps and send a friend the room code.
  LOBBY_GRACE = 120;
const SHOVY = { easy: 0, normal: 0.12, hard: 0.3 };
const DIFFICULTY = ["easy", "normal", "hard"];
// Rooms for one: started, restarted and left as the player likes.
const SOLO = ["practice", "daily", "trial"];
// Modes of several rounds.
const LONG = ["show", "knockout", "lastlight", "mela", "ranked"];
// A ranked match starts by itself: seconds to wait for more people, and how long
// it takes once somebody has joined.
const GATHER = Number(process.env.RANKED_WAIT) || 20;
// Everything that is a mode rather than a course.
const WHOLE = [...LONG, "guards", "duo"];
// Those in which people drop out.
const CUT = ["knockout", "lastlight", "mela"];
// Knockout: the share of the field that is left after each round but the last.
const LEFT = {
  knockout: [0.67, 0.42, 0.25],
  lastlight: [0.84, 0.67, 0.5, 0.34, 0.25],
  mela: [0.84, 0.67, 0.5, 0.34, 0.25],
};
// Last Light: always the same six stages, from the morning to the night.
const STAGES = [
  ["lilypads", "clear"],
  ["hedgerow", "clear"],
  ["topshelf", "clear"],
  ["ropewalk", "rain"],
  ["tubrun", "clear"],
  ["lighthouse", "night"],
];
// Midnight Mela: one night at the fair, six games, and nobody comes back.
const MELA = ["fair", "lattu", "kursi", "memory", "riot", "rumble"];
// Time trials are run on one layout for ever, so that times can be compared.
const TRIAL_SEED = 4242;
const any = (list) => list[randomInt(list.length)];
const shuffled = (list) =>
  list
    .map((v) => [Math.random(), v])
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1]);
const special = (c) =>
  c.egg ||
  c.statue ||
  [
    "climb",
    "tug",
    "football",
    "crown",
    "boss",
    "kabaddi",
    "gallery",
    "paint",
  ].includes(c.type);
// The showdown at the end of the long modes.
const FINALE = "rumble";
// Mostly fair weather, so that rain and night stay an event.
const forecast = (last) => {
  const w = any(["clear", "clear", "clear", "clear", "rain", "night", "storm"]);
  return w === last && w !== "clear" ? "clear" : w;
};
// Courses that can be run against the clock.
const timed = (id) =>
  courseInfo(id)?.plan ||
  COURSES.some(
    (c) => c.id === id && ["race", "climb"].includes(c.type) && !c.statue,
  );
// Races with landings on which a guard can stand.
const guarded = (id) => {
  const c = courseInfo(id);
  return c?.type === "race" && !c.egg && !c.tubs && !c.duo && !c.statue;
};
const UNIFORM = { colour: "midnight", hat: "hardhat" };
const costume = () => ({
  ...PLAIN,
  colour: Math.random() < 0.55 ? any(CATALOG.colour).id : "own",
  hat: Math.random() < 0.4 ? any(CATALOG.hat).id : "none",
  dance: any(CATALOG.dance).id,
});

export class Room {
  // emit(memberId | null, event, data) reaches one member or everybody.
  // hooks.round, .practice and .daily pay out coins.
  constructor(
    code,
    {
      isPublic = false,
      mode = "single",
      map = "splinter",
      ranked = false,
    } = {},
    emit = () => {},
    hooks = {},
  ) {
    this.code = code;
    this.isPublic = isPublic;
    this.emit = emit;
    this.hooks = hooks;
    this.members = [];
    this.host = this.owner = null;
    this.settings = {
      mode,
      map: timed(map) ? map : "splinter",
      bots: 11,
      difficulty: "normal",
      teams: false,
      gifts: true,
      weather: "mixed",
    };
    this.solo = SOLO.includes(mode);
    // Strangers of all kinds, nobody in charge, and a rating at stake.
    this.ranked = ranked;
    if (ranked) {
      this.isPublic = true;
      this.settings.mode = "ranked";
    }
    this.phase = "lobby";
    this.nextId = 1;
    this.emptySince = 0;
    this.playlist = [];
    this.round = 0;
    this.teamScore = [0, 0];
    this.votes = new Map();
  }
  humans() {
    return this.members.filter((m) => !m.bot);
  }
  online() {
    return this.members.filter((m) => m.socket);
  }
  join(name, avatar, socket, extra = {}) {
    if (this.humans().length >= this.room()) return null;
    // Mid-round arrivals watch first; nextRound() frees a bot seat for them.
    const m = {
      id: this.nextId++,
      name: this.named(name),
      avatar: clampAvatar(avatar),
      look: PLAIN,
      level: 0,
      side: null,
      team: null,
      ...extra,
      socket,
      token: randomBytes(24).toString("hex"),
      bot: false,
      score: 0,
      inputs: new Map(),
      last: { x: 0, z: 0 },
      // A knockout that is under way takes nobody in.
      gone: this.phase !== "lobby" && CUT.includes(this.settings.mode),
    };
    this.members.push(m);
    this.owner ??= m.id;
    this.appoint();
    this.emptySince = 0;
    this.sync();
    return m;
  }
  // How many people fit in.
  room() {
    return this.solo ? 1 : this.settings.mode === "duo" ? 2 : MAX_PLAYERS;
  }
  // May a stranger walk in, and would they get to play?
  get open() {
    return (
      this.isPublic &&
      !this.ranked &&
      !this.solo &&
      this.online().length > 0 &&
      this.humans().length < this.room() &&
      !(this.phase !== "lobby" && CUT.includes(this.settings.mode))
    );
  }
  // The host is always someone who is here, if anybody is.
  appoint() {
    if (this.ranked) return void (this.host = null);
    if (!this.members.find((x) => x.id === this.host)?.socket)
      this.host = this.online()[0]?.id ?? this.humans()[0]?.id ?? null;
  }
  // Strangers meet in public rooms, so rude names stay outside.
  named(name) {
    return this.isPublic ? publicName(name) : cleanName(name);
  }
  leave(m, now, hard = false) {
    // Pay for a run they just finished still reaches them.
    m.last = m.socket;
    m.socket = null;
    m.goneAt = now;
    if (this.solo) this.settle();
    if (hard) this.remove(m);
    this.appoint();
    if (!this.online().length) this.emptySince = now;
    this.hurry();
    this.tally();
    this.sync();
  }
  remove(m) {
    this.votes.delete(m.id);
    // Running away from a ranked match is the last place.
    if (this.ranked && this.phase !== "lobby") this.rate(m, 99);
    if (m.p && this.phase !== "lobby") {
      m.bot = true;
      m.brain = newBrain(this.settings.difficulty);
      m.temp = true;
      m.token = null;
      m.who = null;
      this.match?.bots.add(m.p.slot);
    } else this.members = this.members.filter((x) => x !== m);
  }
  resume(token, socket) {
    const m = this.members.find((x) => x.token && x.token === token);
    if (!m) return null;
    const old = m.socket;
    m.socket = socket;
    m.goneAt = 0;
    this.emptySince = 0;
    if (
      !this.members.find((x) => x.id === this.host)?.socket ||
      (m.id === this.owner && this.phase === "lobby")
    )
      this.host = m.id;
    this.sync();
    return { m, old };
  }
  configure(s) {
    if (
      this.phase !== "lobby" ||
      this.solo ||
      this.ranked ||
      !s ||
      typeof s !== "object"
    )
      return false;
    const t = this.settings;
    if (
      s.mode === "single" ||
      (WHOLE.includes(s.mode) &&
        s.mode !== "ranked" &&
        !(s.mode === "duo" && this.humans().length > 2))
    )
      t.mode = s.mode;
    if (
      s.map === "random" ||
      courseInfo(s.map)?.plan ||
      COURSES.some((c) => c.id === s.map)
    )
      t.map = s.map;
    if (Number.isInteger(s.bots)) t.bots = Math.max(0, Math.min(11, s.bots));
    if (DIFFICULTY.includes(s.difficulty)) t.difficulty = s.difficulty;
    if (typeof s.teams === "boolean") t.teams = s.teams;
    if (typeof s.gifts === "boolean") t.gifts = s.gifts;
    // Everyone for themselves.
    if (WHOLE.includes(t.mode) && t.mode !== "show") t.teams = false;
    if (s.weather === "mixed" || WEATHERS.includes(s.weather))
      t.weather = s.weather;
    if (typeof s.isPublic === "boolean") this.isPublic = s.isPublic;
    for (const m of this.humans()) m.name = this.named(m.name);
    this.sync();
    return true;
  }
  // Which side someone wants to play on; null leaves it to the draw.
  pick(m, side) {
    if (
      this.phase !== "lobby" ||
      !(this.settings.teams || this.settings.mode === "guards")
    )
      return false;
    m.side = side === 0 || side === 1 ? side : null;
    this.sync();
    return true;
  }
  lobby() {
    return {
      code: this.code,
      isPublic: this.isPublic,
      host: this.host,
      phase: this.phase,
      settings: this.settings,
      // A course that players built: the others have never heard of it.
      plan: courseInfo(this.settings.map)?.plan,
      round: this.round,
      rounds: this.playlist.length,
      ...(this.ranked && { ranked: true, starts: this.starts ?? null }),
      members: this.members.map((m) => ({
        id: m.id,
        name: m.name,
        avatar: m.avatar,
        look: m.guard ? { ...m.look, ...UNIFORM } : m.look,
        level: m.level,
        ...(m.club && { club: m.club }),
        bot: !!m.bot,
        online: !!m.socket || !!m.bot,
        score: m.score,
        side: m.side,
        team: m.team,
        slot: m.p ? m.p.slot : -1,
        gone: !!m.gone,
        guard: !!m.guard,
      })),
    };
  }
  sync() {
    this.emit(null, "lobby", this.lobby());
  }
  start() {
    if (this.phase !== "lobby") return "The match already started.";
    if (this.ranked) {
      const who = this.humans();
      this.settings.difficulty = levelFor(
        who.reduce((n, m) => n + (this.hooks.rating?.(m) || 0), 0) /
          (who.length || 1),
      );
      this.starts = null;
    }
    this.playlist = this.encore ?? this.draw();
    this.encore = null;
    this.fill();
    this.seats = this.members.length;
    for (const m of this.members) {
      m.score = m.fell = 0;
      m.gone = m.rated = m.ran = false;
      m.late = !m.bot && !m.socket;
    }
    this.teamScore = [0, 0];
    this.round = 0;
    this.nextRound();
    return null;
  }
  // The courses of this match.
  draw() {
    const s = this.settings;
    this.challenge = null;
    if (s.mode === "practice") return ["practice"];
    if (s.mode === "daily") {
      this.challenge = dailyChallenge(dayOf(Date.now()));
      return [this.challenge.course];
    }
    if (s.mode === "trial") return [s.map];
    if (s.mode === "duo") return ["duo"];
    if (s.mode === "guards")
      return [
        guarded(s.map) ? s.map : any(COURSES.filter((c) => guarded(c.id))).id,
      ];
    if (s.mode === "single")
      return [s.map === "random" ? any(COURSES).id : s.map];
    const races = shuffled(
      COURSES.filter(
        (c) => c.type === "race" && !special(c) && c.id !== "longhaul",
      ),
    );
    // Everyone for themselves, three times.
    if (s.mode === "ranked")
      return [
        races[0].id,
        any(
          COURSES.filter(
            (c) => c.crown || ["survival", "gallery", "paint"].includes(c.type),
          ),
        ).id,
        races[1].id,
      ];
    if (s.mode === "mela") return [...MELA];
    if (s.mode === "lastlight") return STAGES.map(([id]) => id);
    if (s.mode === "knockout")
      return [
        races[0].id,
        any(COURSES.filter((c) => c.egg || c.type === "climb")).id,
        any(COURSES.filter((c) => c.type === "survival" && c.id !== FINALE)).id,
        FINALE,
      ];
    return [
      races[0].id,
      any(COURSES.filter(special)).id,
      any(COURSES.filter((c) => c.type === "survival" && c.id !== FINALE)).id,
      races[1].id,
      FINALE,
    ];
  }
  // Bots take the empty places.
  fill() {
    const s = this.settings,
      n = this.members.length;
    if (this.solo) {
      if (s.mode === "practice")
        this.members.push(this.bot("Volunteer", { stooge: true }));
      return;
    }
    let want = Math.min(this.room(), n + s.bots);
    if (s.mode === "duo") want = 2;
    // Somebody to stop, and somebody to stop them.
    if (s.mode === "guards") want = Math.max(want, 4);
    // A rope has two ends.
    if (s.teams || this.playlist.includes("tug")) want = Math.max(want, 2);
    // Three against three at least, one of them in goal.
    const kick = ["football", "kabaddi"].some((id) =>
      this.playlist.includes(id),
    );
    if (kick) want = Math.max(6, want + (want % 2));
    if (s.teams || kick) {
      // Equal sides, however the humans have split up.
      const on = [0, 1].map((t) =>
        Math.min(SIDE, this.members.filter((m) => m.side === t).length),
      );
      want = Math.min(
        MAX_PLAYERS,
        2 * Math.max(...on, Math.ceil(want / 2), Math.ceil(n / 2)),
      );
    }
    const names = BOT_NAMES.filter(
      (name) => !this.members.some((m) => m.name === name),
    );
    // Cast bots from bodies nobody else is wearing.
    const bodies = shuffled(
      Array.from({ length: AVATARS }, (_, i) => i).filter(
        (i) => !this.members.some((m) => m.avatar === i),
      ),
    );
    while (this.members.length < want)
      this.members.push(
        this.bot(names.shift() || "Bot", { avatar: bodies.pop() }),
      );
  }
  bot(name, extra) {
    return {
      id: this.nextId++,
      name,
      bot: true,
      temp: true,
      score: 0,
      side: null,
      team: null,
      look: costume(),
      level: 0,
      brain: newBrain(this.settings.difficulty),
      ...extra,
      avatar: extra?.avatar ?? randomInt(AVATARS),
    };
  }
  // Two sides: own choice first, then whoever makes them even.
  split(choice) {
    const size = [0, 0],
      put = (m, t) => ((m.team = t), size[t]++),
      rest = [];
    for (const m of this.members) {
      const want = choice ? (m.team ?? m.side) : null;
      if (want !== null && size[want] < SIDE) put(m, want);
      else rest.push(m);
    }
    rest.sort((a, b) => !!a.bot - !!b.bot);
    for (const m of rest)
      put(m, size[0] === size[1] ? randomInt(2) : size[0] < size[1] ? 0 : 1);
  }
  nextRound() {
    // With sides, a newcomer always replaces a bot so that they stay even.
    const seats = this.settings.teams ? this.seats : MAX_PLAYERS;
    const cut = CUT.includes(this.settings.mode);
    while (
      !cut &&
      this.members.length > seats &&
      this.members.some((m) => m.bot)
    ) {
      // A human always takes priority over a bot seat; the weakest bot goes.
      const bots = this.members.filter((m) => m.bot);
      const out = bots.reduce((a, b) => (b.score <= a.score ? b : a));
      this.members = this.members.filter((m) => m !== out);
      const late = this.members.find((m) => !m.bot && m.team === null);
      if (late) late.team = out.team;
    }
    const id = this.playlist[this.round++],
      rope = courseInfo(id).type === "tug",
      kick = courseInfo(id).type === "football",
      raid = courseInfo(id).type === "kabaddi",
      set = this.settings.weather;
    this.seed =
      this.challenge?.seed ??
      (this.settings.mode === "trial" ? TRIAL_SEED : randomInt(1 << 30));
    this.weather =
      this.challenge?.weather ??
      (this.settings.mode === "lastlight" ? STAGES[this.round - 1][1] : null) ??
      (this.settings.mode === "mela" ? "night" : null) ??
      this.outlook ??
      (this.solo ? "clear" : set === "mixed" ? forecast(this.weather) : set);
    this.outlook = null;
    this.course = buildCourse(id, this.seed, this.weather, !this.gifts());
    // Some places have a weather of their own.
    this.weather = this.course.weather;
    this.world = new World(this.course);
    this.world.onTouch = (part) => {
      if (this.world.touch(part, this.tick))
        this.touches.push([part.id, this.tick]);
    };
    this.touches = [];
    // A retry skips the flight over the course.
    this.tick = -COUNT - (this.again ? 0 : INTRO);
    this.phase = "play";
    this.finishOrder = [];
    this.votes.clear();
    this.last = null;
    this.endAt = this.course.time * TICK;
    if (this.settings.teams) this.split(true);
    else if (rope || kick || raid) this.split(false);
    else for (const m of this.members) m.team = null;
    // Who was knocked out watches from here on.
    const field = this.members.filter((m) => !m.gone);
    for (const m of this.members) if (m.gone) m.p = null;
    const sides = rope || kick || raid,
      slots = sides ? null : shuffled(field.map((_, i) => i)).values();
    this.keep = this.quota(field.length);
    const line = [0, SIDE];
    this.post(field);
    // On the rope and on the pitch, slots 0-5 are the left side and 6-11 the right.
    for (const m of sides ? shuffled(field) : field) {
      const slot = this.solo
        ? +!!m.bot
        : sides
          ? line[m.team]++
          : slots.next().value;
      m.p = newPlayer(
        this.course,
        slot,
        m.stooge ? this.course.stooge : m.guard || 0,
      );
      if (m.team !== null) m.p.team = m.team;
      // Time to look round before the first top arrives.
      if (this.course.tops) m.p.safe = 6;
      if (m.guard) Object.assign(m.p, { guard: 1, pace: 1.06, yaw: 0 });
      // The runners are in this together.
      if (this.settings.mode === "guards") m.p.team = +!!m.guard;
      m.knocks = 0;
      m.struck = null;
      m.inputs = new Map();
      m.last = { x: 0, z: 0 };
      m.shoveAt = 0;
      m.gained = 0;
      m.moved = m.outSent = m.settled = false;
      m.tapped = 0;
      // For the missions of the day.
      m.tale = { falls: 0, gifts: 0, shoves: 0 };
      if (m.bot) m.brain = newBrain(this.settings.difficulty);
    }
    this.players = field.map((m) => m.p);
    this.bomb = this.course.bomb ? new Bomb(this.players) : null;
    this.catch = this.course.catch ? new Catch(this.players) : null;
    this.statue = this.course.statue
      ? new Statue(this.course, this.players)
      : null;
    this.kabaddi = raid
      ? new Kabaddi(this.course, this.players, {
          humans: new Set(
            this.members.filter((m) => !m.bot && m.p).map((m) => m.p.slot),
          ),
          first: this.seed & 1,
        })
      : null;
    this.crown = this.course.crown
      ? new Crown(this.course, this.players)
      : null;
    this.boss = this.course.boss
      ? new Boss(this.players, {
          tough: { easy: 2.5, normal: 3.5, hard: 4.5 }[
            this.settings.difficulty
          ],
        })
      : null;
    this.rumble = this.course.rumble
      ? new Rumble(this.course, this.players)
      : null;
    this.gallery =
      this.course.type === "gallery"
        ? new Gallery(this.course, this.players)
        : null;
    this.paint =
      this.course.type === "paint"
        ? new Paint(this.course, this.players)
        : null;
    this.kursi = this.course.stools
      ? new Kursi(this.course, this.players, { keep: this.keep })
      : null;
    this.tug = rope ? new Tug(this.course, this.players) : null;
    this.match = kick
      ? new Football(this.course, this.players, {
          bots: new Set(this.members.filter((m) => m.bot).map((m) => m.p.slot)),
        })
      : null;
    this.sync();
    this.emit(null, "round", this.roundInfo());
  }
  // Who guards the course this time, and which landing: those who want to first,
  // then bots, and nobody twice in a row who does not ask for it.
  post(field) {
    const was = new Set(field.filter((m) => m.guard).map((m) => m.id));
    for (const m of this.members) m.guard = 0;
    if (this.settings.mode !== "guards") return;
    const last = this.course.checkpoints.length - 1,
      n = Math.min(4, Math.max(1, Math.round(field.length / 4))),
      rank = (m) =>
        m.side === 1 ? 0 : m.bot ? 1 : m.side === 0 ? 4 : was.has(m.id) ? 3 : 2;
    shuffled(field)
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, n)
      .forEach((m, i) => (m.guard = 1 + (i % last)));
  }
  // Power-ups are for races against others.
  gifts() {
    return !this.solo && this.settings.gifts && this.settings.mode !== "duo";
  }
  // How many go on to the next round of a knockout; 0 in any other match.
  quota(n) {
    const share = LEFT[this.settings.mode]?.[this.round - 1];
    if (!CUT.includes(this.settings.mode)) return 0;
    if (!share) return 1;
    return Math.min(n, Math.max(2, Math.round(this.seats * share)));
  }
  roundInfo() {
    return {
      plain: !this.gifts(),
      keep: this.keep,
      course: this.course.id,
      plan: this.course.plan,
      seed: this.seed,
      weather: this.weather,
      mode: this.settings.mode,
      date: this.challenge?.date,
      teams: this.settings.teams,
      tick: this.tick,
      round: this.round,
      rounds: this.playlist.length,
      touched: [...this.world.touched],
      ...(this.paint && { floor: this.paint.floor }),
    };
  }
  // Pulls the trigger, in the games that have one.
  fire(m, d) {
    if (this.phase !== "play" || this.tick <= 0 || !m.p) return;
    const game = this.rumble || this.gallery,
      shot = game?.fire(m.p, this.rumble ? d?.yaw : d?.shot, this.tick);
    if (!shot) return;
    m.moved = true;
    this.emit(null, "fire", { id: m.id, ...shot });
  }
  input(m, list) {
    if (!m.p || !Array.isArray(list) || this.phase !== "play") return;
    for (const i of list.slice(-12)) {
      if (!Array.isArray(i) || !Number.isInteger(i[0])) continue;
      const [tick, x, z, flags] = i;
      // Too late to count for the race, but somebody is there and tries: a slow
      // device must not cost anybody their coins.
      if (tick > this.tick - 20 * TICK && (x || z || flags)) m.moved = true;
      if (tick <= this.tick) {
        // On the rope a tap counts for the beat it was made on, even when it
        // arrives late.
        if (this.tug && flags & 1 && tick > this.tick - 20) this.tap(m, tick);
        continue;
      }
      if (tick > this.tick + 60 || !Number.isFinite(x) || !Number.isFinite(z))
        continue;
      m.inputs.set(tick, {
        x: Math.max(-1, Math.min(1, x)),
        z: Math.max(-1, Math.min(1, z)),
        jump: !!(flags & 1),
        dive: !!(flags & 2),
        ...(this.match && {
          kick: !!(flags & 4),
          pass: !!(flags & 8),
          lob: !!(flags & 16),
          burst: !!(flags & 32),
        }),
      });
    }
  }
  // Packets repeat recent input, so each tap is counted once.
  tap(m, tick) {
    if (tick <= m.tapped || !m.p.rope) return;
    m.tapped = tick;
    m.moved = true;
    this.tug.press(m.p, tick);
  }
  shove(m, quiet = false) {
    if (
      this.phase !== "play" ||
      this.tick < 0 ||
      !m.p ||
      this.tug ||
      this.rumble ||
      this.gallery ||
      this.tick < (m.shoveAt || 0)
    )
      return;
    m.shoveAt = this.tick + 1.4 * TICK;
    if (this.kabaddi) {
      if (this.kabaddi.push(m.p, this.tick)) m.tale.shoves++;
      else m.shoveAt = this.tick + 0.35 * TICK;
      return this.emit(null, "shove", { from: m.id, to: 0 });
    }
    // Nobody is pushed over while they stand still for their life.
    if (this.statue && !music(this.course, this.tick).on) return;
    const button = this.boss ? this.boss.hit(m.p, this.tick) : -1;
    if (button >= 0) {
      m.tale.shoves++;
      this.emit(null, "boss", {
        id: m.id,
        button,
        hp: this.boss.hp,
        max: this.boss.max,
      });
      return;
    }
    const hit = shove(this.players, m.p);
    const target = hit && this.members.find((q) => q.p === hit);
    if (target && m.tale) m.tale.shoves++;
    if (target && m.guard) {
      m.knocks++;
      target.struck = { by: m, until: this.tick + 4 * TICK };
    }
    if (quiet && !target) return;
    this.emit(null, "shove", { from: m.id, to: target ? target.id : 0 });
  }
  // What a bot does in the games of arcadebots.js; false in all others.
  arcade(m, t) {
    const { p, brain } = m,
      level = this.settings.difficulty,
      args = [p, brain, t, level, Math.random];
    if (this.gallery) {
      const shot = galleryShot(this.gallery, ...args);
      if (shot) this.fire(m, { shot });
      brain.does = { x: 0, z: 0 };
    } else if (this.rumble) {
      brain.does = rumbleInput(this.rumble, ...args);
      const yaw = rumbleShot(this.rumble, ...args);
      if (yaw !== null) this.fire(m, { yaw });
    } else if (this.paint) brain.does = paintInput(this.paint, ...args);
    else if (this.kursi) brain.does = kursiInput(this.kursi, ...args);
    else if (this.course.quiz) brain.does = memoryInput(this.course, ...args);
    else return false;
    return true;
  }
  advance() {
    if (this.phase === "results") {
      if (--this.wait <= 0) this.proceed();
      return;
    }
    if (this.phase !== "play") return;
    this.tick++;
    const t = this.tick;
    if (t <= 0) return;
    const { match } = this,
      asked = match && new Map();
    for (const m of this.members) {
      const p = m.p;
      if (!p) continue;
      let inp;
      if (m.stooge) {
        // Stands in the way and looks at whoever is coming.
        inp = { x: 0, z: 0 };
        p.yaw = 0;
      } else if (m.bot && this.course.arena && this.arcade(m, t))
        inp = m.brain.does;
      else if (m.bot)
        inp = p.rope
          ? { jump: botPress(p, t, this.settings.difficulty, Math.random) }
          : match
            ? footInput(match, p, m.brain, t, this.settings.difficulty)
            : m.guard
              ? guardInput(
                  this.world,
                  p,
                  this.players.filter((q) => !q.guard),
                  this.settings.difficulty,
                )
              : this.boss
                ? bossInput(
                    this.boss,
                    this.world,
                    p,
                    m.brain,
                    t,
                    this.settings.difficulty,
                    Math.random,
                  )
                : this.kabaddi
                  ? kabaddiInput(
                      this.kabaddi,
                      p,
                      m.brain,
                      t,
                      this.settings.difficulty,
                      Math.random,
                    )
                  : this.statue
                    ? statueInput(
                        this.course,
                        p,
                        m.brain,
                        t,
                        this.settings.difficulty,
                        Math.random,
                        () => botInput(this.world, p, m.brain, t),
                      )
                    : this.bomb || this.catch || this.crown
                      ? (this.crown ? crownInput : bombInput)(
                          this.bomb || this.catch || this.crown,
                          this.world,
                          p,
                          m.brain,
                          t,
                          this.settings.difficulty,
                          Math.random,
                        )
                      : (this.course.duo &&
                          duoInput(
                            this.world,
                            p,
                            this.players.find((q) => q !== p),
                            m.brain,
                            t,
                          )) ||
                        botInput(this.world, p, m.brain, t);
      else {
        inp = m.inputs.get(t);
        m.inputs.delete(t);
        if (inp) {
          m.last = inp;
          m.miss = 0;
        } else {
          // Late packet: keep the last direction briefly, never repeat actions.
          m.miss = (m.miss || 0) + 1;
          inp =
            m.miss < 15 && m.socket
              ? {
                  x: m.last.x,
                  z: m.last.z,
                  // Still winding up for a shot, still sprinting.
                  kick: m.last.kick,
                  burst: m.last.burst,
                }
              : { x: 0, z: 0 };
        }
      }
      if (p.rope) {
        if (inp.jump) this.tap(m, t);
        continue;
      }
      if (match) {
        asked.set(p.slot, inp);
        // The same button asks a team mate for the ball or shoves a rival.
        if (inp.pass && !p.ball && !match.still())
          if (match.call(p, t)) this.emit(null, "call", { id: m.id });
          else this.shove(m);
        step(this.world, p, footwork(p, inp, match.still()), t);
        continue;
      }
      if (m.bot && this.kabaddi) {
        if (inp.push) this.shove(m, true);
      } else if (m.bot && m.guard && (t + p.slot * 5) % 8 === 0) {
        if (guardShoves(this.settings.difficulty, Math.random))
          this.shove(m, true);
      } else if (m.bot && this.boss) {
        if (
          (t + p.slot * 5) % 10 === 0 &&
          this.boss.near(p) >= 0 &&
          bossPush(this.settings.difficulty, Math.random)
        )
          this.shove(m, true);
      }
      // Rivals shove back when someone is right in front of them.
      else if (
        m.bot &&
        !this.course.duo &&
        !m.stooge &&
        (t + p.slot * 7) % 40 === 0 &&
        !p.done &&
        Math.random() < SHOVY[this.settings.difficulty]
      )
        this.shove(m, true);
      const done = p.done;
      if (done && t > done + 40) inp = { x: 0, z: 0 };
      step(this.world, p, inp, t);
      if (p.ev & EV.SPLASH) {
        m.tale.falls++;
        // Whoever goes swimming soon after a shove owes it to that guard.
        if (m.struck && t < m.struck.until) {
          m.struck.by.knocks++;
          this.emit(null, "knock", { from: m.struck.by.id, to: m.id });
        }
        m.struck = null;
      }
      if (p.ev & EV.GIFT) m.tale.gifts++;
      if (p.done && !done) this.crossed(m, t);
      if (p.out && !m.outSent) {
        m.outSent = true;
        if (!this.tug)
          this.emit(null, "out", {
            id: m.id,
            left: this.players.filter((q) => !q.out).length,
          });
      }
      if (m.inputs?.size > 90) m.inputs.clear();
    }
    const { tug } = this;
    if (tug) {
      tug.step(t);
      if (t >= this.endAt && tug.winner === null) tug.timeUp();
    }
    if (this.rumble) {
      for (const n of this.rumble.step(t, this.endAt))
        this.emit(null, "soak", {
          ...n,
          from: this.idOf(n.ram ?? n.from),
          to: this.idOf(n.to),
        });
    } else if (!this.gallery) separate(this.players);
    for (const n of this.kursi?.step(t) || [])
      this.emit(null, "kursi", {
        ...n,
        ...(n.seat !== undefined && { seat: this.idOf(n.seat) }),
        ...(n.end && { end: n.end.map((s) => this.idOf(s)) }),
      });
    if (this.paint) {
      for (const [slot, x, z] of this.paint.step(t))
        this.emit(null, "splat", { id: this.idOf(slot), x, z });
      // The floor travels in small lots, and none of them may get lost.
      if (t % 4 === 0 && this.paint.fresh.length)
        this.emit(null, "paint", this.paint.fresh.splice(0));
    }
    this.boss?.step(t);
    const idOf = (slot) => this.members.find((m) => m.p?.slot === slot)?.id;
    if (this.catch) {
      const news = this.catch.step(t);
      if (news)
        this.emit(null, "caught", {
          first: news.first?.map(idOf),
          pass: news.pass?.map(([a, b]) => [idOf(a) ?? 0, idOf(b)]),
          left: this.catch.free.length,
        });
    }
    for (const s of this.statue?.step(t) || [])
      this.emit(null, "moved", { id: idOf(s.slot), out: s.out });
    if (this.kabaddi) {
      for (const n of this.kabaddi.step(t, this.endAt))
        this.emit(
          null,
          "raid",
          Object.fromEntries(
            Object.entries(n).map(([k, v]) => [
              k,
              ["raid", "touch", "grab", "next", "raider"].includes(k)
                ? idOf(v)
                : v,
            ]),
          ),
        );
    }
    if (this.crown) {
      const news = this.crown.step(t),
        id = (slot) => this.members.find((m) => m.p?.slot === slot)?.id ?? 0;
      if (news)
        this.emit(null, "crown", { from: id(news.from), to: id(news.to) });
    }
    if (this.bomb) {
      const news = this.bomb.step(t);
      if (news) {
        const id = (slot) => this.members.find((m) => m.p?.slot === slot)?.id;
        this.emit(null, "bomb", {
          lit: !!news.lit,
          pass: news.pass.map((p) => p.map(id)),
          boom: news.boom.map(id),
        });
      }
    }
    if (match) {
      match.step(t, asked);
      // The clock only runs while the ball does.
      if (match.phase !== 1) this.endAt++;
      else if (t >= this.endAt) this.endAt += match.timeUp(t);
    }
    this.world.prune(t - 3);
    if (this.over(t)) this.finishRound();
  }
  crossed(m, t) {
    this.finishOrder.push(m.id);
    this.emit(null, "finish", {
      id: m.id,
      place: this.finishOrder.length,
      time: +(m.p.done / TICK).toFixed(2),
    });
    // Knockout: the last place is taken, and that is that.
    if (this.keep > 0) {
      if (this.finishOrder.length >= this.keep)
        this.endAt = Math.min(this.endAt, t + 1.5 * TICK);
      return;
    }
    // The clock tightens once the podium is filled.
    if (
      this.finishOrder.length ===
      Math.min(3, this.players.filter((p) => !p.guard).length)
    )
      this.endAt = Math.min(this.endAt, t + LAST_CALL * TICK);
  }
  idOf(slot) {
    return this.members.find((m) => m.p?.slot === slot)?.id;
  }
  over(t) {
    const { tug, match } = this;
    if (match) return match.over;
    if (this.kabaddi) return this.kabaddi.over;
    // Time enough to see the losing side go in.
    if (tug) return tug.winner !== null && t > tug.wonAt + 2.8 * TICK;
    // Time to watch it fall apart.
    if (this.boss?.wonAt) return t > this.boss.wonAt + 3 * TICK;
    if (t >= this.endAt) return true;
    if (this.boss) return false;
    if (this.gallery || this.paint) return false;
    if (this.crown) return this.crown.won !== null;
    if (this.catch) return this.catch.over();
    if (this.solo) {
      const p = this.humans()[0]?.p;
      return !p || (p.done && t > p.done + 1.5 * TICK);
    }
    const active = this.players.filter((p) => !p.done && !p.out && !p.guard);
    if (!this.course.survival) return !active.length;
    // Survival ends when only one contestant, or one side, is left.
    return this.settings.teams
      ? new Set(active.map((p) => p.team)).size < 2
      : // A knockout is decided as soon as only those are left who go on.
        active.length <= Math.max(this.players.length > 1 ? 1 : 0, this.keep);
  }
  finishRound() {
    const { course: c, tug, match, solo } = this,
      raid = this.kabaddi,
      won = tug?.winner ?? match?.winner ?? raid?.winner ?? null,
      feats = (m) => match.tally.get(m.p.slot),
      { teams, difficulty } = this.settings,
      // Someone in the water when time runs out did not survive it.
      stayed = (p) =>
        this.catch
          ? this.catch.worth(p.slot, this.tick)
          : p.out ||
            (c.survival && p.down > 0
              ? this.tick
              : 1e9 + (this.rumble?.worth(p.slot) || 0)),
      crossed = (m) => this.finishOrder.indexOf(m.id),
      rank = this.members.filter((m) => m.p && !m.stooge);
    rank.sort((a, b) => {
      const p = a.p,
        q = b.p;
      if (tug) return (q.team === won) - (p.team === won);
      if (p.guard || q.guard)
        return (p.guard || 0) - (q.guard || 0) || b.knocks - a.knocks;
      if (this.boss)
        return this.boss.hits.get(q.slot) - this.boss.hits.get(p.slot);
      if (match) {
        const [x, y] = [feats(a), feats(b)];
        return (
          (q.team === won) - (p.team === won) ||
          y.goals - x.goals ||
          y.saves - x.saves
        );
      }
      if (raid) {
        const [x, y] = [raid.tally.get(p.slot), raid.tally.get(q.slot)];
        return (
          (q.team === won) - (p.team === won) ||
          y.touches + y.tackles - x.touches - x.tackles
        );
      }
      const points = this.gallery || this.paint;
      if (points) return points.worth(q.slot) - points.worth(p.slot);
      if (c.survival) return stayed(q) - stayed(p);
      if (c.crown)
        return this.crown.held.get(q.slot) - this.crown.held.get(p.slot);
      return (
        (p.done || 1e9) - (q.done || 1e9) ||
        (p.done && crossed(a) - crossed(b)) ||
        stayed(q) - stayed(p) ||
        q.cp - p.cp ||
        p.z - q.z
      );
    });
    // Whoever lasted equally long in a survival round shares the place.
    rank.forEach((m, i) => {
      const above = rank[i - 1];
      m.place =
        i && c.survival && !tug && stayed(above.p) === stayed(m.p)
          ? above.place
          : i + 1;
    });
    // Two's Company: together or not at all.
    const pair = c.duo && rank.every((m) => m.p.done);
    if (c.duo) for (const m of rank) m.place = 1;
    const round = [0, 0];
    rank.forEach((m) => {
      const scored =
        this.boss ||
        this.gallery ||
        this.paint ||
        c.survival ||
        c.crown ||
        c.type === "climb" ||
        m.p.done;
      m.gained = solo
        ? 0
        : tug
          ? TUG_POINTS[+(m.team !== tug.winner)]
          : match
            ? MATCH_POINTS[won < 0 ? 1 : m.team === won ? 0 : 2] +
              Math.min(3, feats(m).goals)
            : raid
              ? MATCH_POINTS[won < 0 ? 1 : m.team === won ? 0 : 2] +
                Math.min(
                  3,
                  raid.tally.get(m.p.slot).touches +
                    raid.tally.get(m.p.slot).tackles,
                )
              : m.guard
                ? Math.min(POINTS[0], m.knocks * 2)
                : c.duo
                  ? pair
                    ? POINTS[0]
                    : 0
                  : this.boss && !this.boss.wonAt
                    ? 3
                    : scored
                      ? POINTS[m.place - 1] || 1
                      : 0;
      m.score += m.gained;
      if (teams) round[m.team] += m.gained;
    });
    // Knockout: the first `keep` stay in. A score that only says how far someone
    // got puts everybody in the right order, also those who left rounds ago.
    if (this.keep) {
      rank.forEach((m, i) => {
        // Whoever shares the first place of the last round shares the title.
        m.through = this.keep > 1 ? i < this.keep : m.place === 1;
        m.gone = !m.through;
        // Level with somebody at the cut, but only one of them goes on.
        if (m.gone && this.keep > 1) m.place = Math.max(m.place, this.keep + 1);
        m.fell = m.place;
        m.score = 1000 - m.place;
      });
    }
    this.teamScore = this.teamScore.map((v, i) => v + round[i]);
    const seconds = (ticks) => +(ticks / TICK).toFixed(c.survival ? 1 : 2);
    const table = rank.map((m) => ({
      id: m.id,
      name: m.name,
      avatar: m.avatar,
      bot: !!m.bot,
      team: m.team,
      place: m.place,
      time: m.p.done
        ? seconds(m.p.done)
        : m.p.out && !tug
          ? seconds(m.p.out)
          : null,
      done: !!m.p.done,
      out: !!m.p.out,
      gained: m.gained,
      score: m.score,
      ...(this.keep && { through: m.through }),
      ...(c.crown && { held: +this.crown.seconds(m.p.slot).toFixed(1) }),
      ...(match && feats(m)),
      ...(raid && raid.tally.get(m.p.slot)),
      ...(this.catch && {
        caught: this.catch.caught.has(m.p.slot)
          ? seconds(this.catch.caught.get(m.p.slot))
          : null,
        catches: this.catch.count.get(m.p.slot),
      }),
      ...((this.gallery || this.paint) && {
        points: (this.gallery || this.paint).worth(m.p.slot),
      }),
      ...(this.rumble && { hits: this.rumble.hits.get(m.p.slot) }),
      ...(m.guard && { guard: true, knocks: m.knocks }),
      ...(this.boss && { hits: this.boss.hits.get(m.p.slot) }),
    }));
    if (this.keep)
      for (const m of this.members.filter((x) => x.gone && !x.p && x.fell))
        table.push({
          id: m.id,
          name: m.name,
          avatar: m.avatar,
          bot: !!m.bot,
          team: null,
          place: m.fell,
          time: null,
          past: true,
          gained: 0,
          score: m.score,
          through: false,
        });
    this.phase = "results";
    for (const m of this.members) m.seen = false;
    // Nobody wants to watch bots play out a knockout.
    const final =
        this.round >= this.playlist.length ||
        (this.keep > 0 && !this.online().some((m) => !m.gone)),
      ahead = (v) => (v[0] === v[1] ? -1 : +(v[1] > v[0])),
      best = ahead(round),
      top = Math.max(...rank.map((m) => m.score));
    this.wait = solo ? Infinity : RESULTS * TICK;
    this.last = {
      table,
      final,
      type: c.type,
      survival: c.survival,
      mode: this.settings.mode,
      date: this.challenge?.date,
      round: this.round,
      rounds: this.playlist.length,
      keep: this.keep,
      course: c.id,
      weather: this.weather,
      wait: solo ? null : this.wait / TICK,
      side: won,
      goals: match ? match.score : raid ? raid.score : null,
      ...(c.catch && { catch: true }),
      ...(this.boss && {
        boss: { won: !!this.boss.wonAt, hp: this.boss.hp, max: this.boss.max },
      }),
      ...(c.duo && {
        duo: {
          time: pair ? seconds(Math.max(...rank.map((m) => m.p.done))) : null,
        },
      }),
      teams: teams ? { round, total: this.teamScore } : null,
      ...(this.ranked && { ranked: true }),
      vote: solo
        ? null
        : final && this.ranked
          ? [{ id: "next" }]
          : final
            ? this.ballot()
            : [{ id: "next" }],
    };
    this.emit(null, "results", this.last);
    this.sync();
    for (const m of rank) if (m.moved) m.ran = true;
    if (final && this.ranked)
      for (const m of this.humans())
        // Whoever never moved a finger comes last.
        this.rate(
          m,
          m.ran ? 1 + rank.filter((x) => x.score > m.score).length : 99,
        );
    // Coins, for those who played rather than watched. An account that is here
    // twice is paid once, for its better place.
    const paid = new Set();
    for (const m of rank) {
      if (m.bot || !m.who || !m.moved || paid.has(m.who)) continue;
      paid.add(m.who);
      if (solo) this.settle();
      else {
        const others = rank.filter((x) => x.who !== m.who);
        this.hooks.round?.(m, {
          points: m.gained,
          won:
            won !== null
              ? m.team === won
              : teams
                ? m.team === best
                : this.boss
                  ? !!this.boss.wonAt
                  : c.duo
                    ? pair
                    : m.guard
                      ? m.knocks >= 8
                      : m.place === 1,
          // Only bots are easy or hard, and nobody is their own rival.
          difficulty: others.some((x) => x.bot) ? difficulty : "normal",
          rivals: others.length,
          tale: {
            ...m.tale,
            type: c.type,
            place: m.guard ? 99 : m.place,
            done: !!m.p.done,
            through: this.keep > 0 && m.through,
          },
          show:
            final &&
            this.playlist.length > 1 &&
            (teams ? m.team === ahead(this.teamScore) : m.score === top),
        });
      }
    }
  }
  // Once for every match, whatever happens to them afterwards.
  rate(m, place) {
    if (!m.who || m.rated || m.bot || !m.p) return;
    m.rated = true;
    const field = this.seats || MAX_PLAYERS;
    this.hooks.ranked?.(m, { place: Math.min(place, field), field });
  }
  // Rooms for one: file a finished run, also when its runner leaves or starts
  // again before the results are up.
  settle() {
    const m = this.humans()[0];
    if (!m?.p?.done || !m.who || !m.moved || m.settled) return;
    m.settled = true;
    const time = +(m.p.done / TICK).toFixed(2);
    if (this.challenge) this.hooks.daily?.(m, this.challenge.date, time);
    else this.hooks.practice?.(m);
  }
  // The replay is over for this player and the table is up. The last one to get
  // there starts the countdown.
  seen(m) {
    if (this.phase !== "results" || this.solo || m.seen) return;
    m.seen = true;
    this.hurry();
  }
  hurry() {
    const here = this.online();
    if (this.phase !== "results" || !here.length || here.some((m) => !m.seen))
      return;
    this.wait = Math.min(this.wait, LOOK * TICK);
    this.emit(null, "wait", { left: this.wait / TICK });
  }
  // What everyone can vote for after the last round.
  ballot() {
    const { mode, weather } = this.settings,
      long = WHOLE.includes(mode),
      now = long ? mode : this.course.id,
      sky = () => (weather === "mixed" ? forecast() : weather),
      more = shuffled(COURSES.filter((c) => c.id !== now)).map((c) => ({
        id: c.id,
        weather: c.always ?? sky(),
      }));
    return [
      {
        id: now,
        again: true,
        weather: long ? null : (this.course.always ?? sky()),
      },
      ...more.slice(0, 2),
      { id: mode === "lastlight" ? "knockout" : "lastlight", weather: null },
    ];
  }
  vote(m, i) {
    if (
      this.phase !== "results" ||
      !Number.isInteger(i) ||
      !this.last?.vote?.[i]
    )
      return false;
    this.votes.set(m.id, i);
    this.tally();
    return true;
  }
  // Votes for each choice, of those who are still here.
  count() {
    return this.last.vote.map(
      (_, i) => this.online().filter((m) => this.votes.get(m.id) === i).length,
    );
  }
  tally() {
    if (this.phase !== "results" || !this.votes.size) return;
    const list = this.count(),
      voters = this.online().length;
    this.emit(null, "votes", { list, voters });
    // Everyone has decided: no reason to wait.
    if (voters && list.reduce((a, b) => a + b) >= voters)
      this.wait = Math.min(this.wait, 1.2 * TICK);
  }
  proceed() {
    if (!this.last.final) return this.nextRound();
    // Newcomers may join before the next one.
    if (this.ranked) return this.toLobby();
    const count = this.count(),
      most = Math.max(...count);
    // Nobody chose: on to another course, or another show. But a room where
    // nobody plays any more goes back to the lobby.
    if (!this.online().some((m) => most || m.moved)) return this.toLobby();
    const list = most
        ? count.flatMap((n, i) => (n === most ? [i] : []))
        : WHOLE.includes(this.settings.mode)
          ? [0]
          : [1, 2],
      pick = this.last.vote[any(list)];
    this.clear();
    if (WHOLE.includes(pick.id)) this.configure({ mode: pick.id });
    else Object.assign(this.settings, { mode: "single", map: pick.id });
    this.outlook = pick.weather;
    this.start();
  }
  // Whoever plays alone, with or without bots, can start over at any moment: the
  // same courses in the same weather.
  restart() {
    if (this.phase === "lobby" || this.humans().length !== 1) return false;
    if (this.ranked) return false;
    const { playlist, weather } = this;
    if (this.solo) this.settle();
    this.clear();
    if (!this.solo) {
      this.encore = playlist;
      if (playlist.length === 1) this.outlook = weather;
    }
    this.again = true;
    this.start();
    this.again = false;
    return true;
  }
  clear() {
    this.phase = "lobby";
    this.members = this.members.filter((m) => !m.bot);
    for (const m of this.members) {
      m.p = m.team = null;
      m.gone = false;
    }
    this.votes.clear();
    this.appoint();
  }
  toLobby() {
    this.clear();
    this.sync();
    this.emit(null, "tolobby", {});
  }
  housekeeping(now) {
    if (this.ranked && this.phase === "lobby") {
      const n = this.online().length;
      if (!n) this.starts = null;
      else {
        // A full room does not wait.
        const left = n >= MAX_PLAYERS ? 1 : (this.starts ?? GATHER + 1) - 1;
        this.starts = left;
        if (left <= 0) {
          this.start();
          return false;
        }
        this.emit(null, "starts", { left, players: n });
      }
    }
    const grace = this.phase === "lobby" ? LOBBY_GRACE : GRACE;
    for (const m of [...this.members]) {
      // Away since the lobby: their time to come back starts with the match.
      if (m.late && !m.socket) m.goneAt = now;
      m.late = false;
      if (!m.bot && !m.socket && m.goneAt && now - m.goneAt > grace)
        (this.remove(m), this.appoint(), this.sync());
    }
    return this.emptySince && now - this.emptySince > grace;
  }
  // Compact public state; each human also gets their full physics state.
  snapshot() {
    const r = (v) => Math.round(v * 100) / 100;
    const list = [];
    for (const m of this.members) {
      const p = m.p;
      if (!p) continue;
      list.push([
        m.id,
        r(p.x),
        r(p.y),
        r(p.z),
        r(p.yaw),
        r(p.vx - (p.gx || 0)),
        r(p.vy),
        r(p.vz - (p.gz || 0)),
        (p.ground ? 1 : 0) |
          (p.stun > 0 ? 2 : 0) |
          (p.dive > 0 ? 4 : 0) |
          (p.down > 0 ? 8 : 0) |
          (p.out ? 16 : 0) |
          (p.done ? 32 : 0) |
          (p.egg ? 64 : 0) |
          (p.lost > 0 ? 128 : 0) |
          (p.rope ? 256 : 0) |
          ((p.boon || 0) << 9) |
          (p.bomb || p.crown ? 2048 : 0) |
          (p.guard ? 4096 : 0) |
          (p.sit ? 8192 : 0) |
          (p.raid ? 16384 : 0),
      ]);
    }
    const s = { t: this.tick, p: list, e: this.endAt };
    if (this.match) s.g = this.match.state();
    if (this.crown) s.g = this.crown.state();
    if (this.boss) s.g = this.boss.state();
    const arcade = this.rumble || this.gallery || this.paint || this.kursi;
    if (arcade) s.g = arcade.state();
    if (this.bomb) s.g = this.bomb.state();
    if (this.catch) s.g = this.catch.state();
    if (this.kabaddi) s.g = this.kabaddi.state();
    if (this.tug) s.g = this.tug.state().map((v) => Math.round(v * 1e3) / 1e3);
    if (this.touches.length) {
      s.x = this.touches;
      this.touches = [];
    }
    return s;
  }
}
export const clampAvatar = (a) =>
  Number.isInteger(a) && a >= 0 && a < AVATARS ? a : randomInt(AVATARS);
