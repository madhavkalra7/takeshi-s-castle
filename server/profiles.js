import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import {
  BONUS,
  CATALOG,
  FREE_EMOTES,
  KINDS,
  PLAIN,
  POINTS,
  cleanLook,
  item,
  levelOf,
  roundCoins,
  xpFor,
} from "../shared/catalog.js";
import { dayOf } from "../shared/daily.js";
import { advance, missionsOf } from "../shared/missions.js";
import {
  AGAIN,
  STEP,
  TRACK,
  league,
  openBox,
  season,
} from "../shared/season.js";
import { change, ranked } from "../shared/ranked.js";
import { FESTIVE } from "../shared/festival.js";
import { cleanName, publicName } from "./names.js";

// Coins, levels, outfits and the daily challenge of everyone who plays. A player
// is the hash of a code that only their own devices know. Changes happen in
// memory and are saved a few seconds later, so the game never waits for the
// store, and nothing in here throws or rejects.
const LINGER = 300e3, // closed profiles stay this long: a round may still pay out
  CROWD = 5000, // with more than this in memory they leave within seconds
  TRUST = { coins: 3000, level: 12 }, // the most a device may say it had
  STREAK = 5, // days after which the streak bonus stops growing
  BOARD = 100, // rows read from the store, for any smaller limit
  LOST = { error: "Your profile is not ready yet. Try again in a moment." };

const whole = (v, most = 1e9) =>
  Number.isFinite(v) ? Math.min(most, Math.max(0, Math.floor(v))) : 0;
const face = (v) => (Number.isInteger(v) && v >= 0 && v < 100 ? v : null);
const isDay = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  dayOf(Date.parse(v) || 0) === v;
// Is there anything to keep? Not for visitors who never earned a coin, nor for a
// claim that was only believed while the database was away.
const earned = (p) => p.data.xp > (p.unsure ? p.from : 0);
const dayBefore = (date, n = 1) => dayOf(Date.parse(date) - n * 864e5);
const has = (d, kind, id) => {
  const i = item(kind, id);
  return !!i && (!i.price || !!d?.owned[kind].includes(id));
};
// The answer, or an error when it takes too long.
const soon = (answer, ms) =>
  Promise.race([
    answer,
    sleep(ms, null, { ref: false }).then(() => {
      throw Error("too slow");
    }),
  ]);
function idOf(key) {
  const code = typeof key === "string" ? key.replace(/[\s-]/g, "") : "";
  return /^[A-HJ-NP-Z2-9]{16}$/i.test(code)
    ? createHash("sha256").update(code.toUpperCase()).digest("hex")
    : null;
}

// What was done of a day's missions.
function questsOf(raw) {
  const date = isDay(raw?.date) ? raw.date : null;
  if (!date) return { date: null, done: {} };
  return {
    date,
    done: Object.fromEntries(
      missionsOf(date)
        .map((m) => [m.id, whole(raw.done?.[m.id], m.need)])
        .filter(([, n]) => n),
    ),
  };
}
// A complete profile, from whatever was stored or sent.
function tidy(raw) {
  const r = Object(raw),
    daily = Object(r.daily),
    stats = Object(r.stats),
    last = isDay(daily.last) ? daily.last : null;
  const d = {
    name: cleanName(r.name),
    avatar: face(r.avatar),
    coins: whole(r.coins),
    xp: whole(r.xp),
    owned: Object.fromEntries(
      KINDS.map((k) => [
        k,
        CATALOG[k]
          .filter((i) => i.price && Array.isArray(r.owned?.[k]))
          .filter((i) => r.owned[k].includes(i.id))
          .map((i) => i.id),
      ]),
    ),
    look: cleanLook(r.look),
    practiced: r.practiced === true,
    quests: questsOf(r.quests),
    daily: {
      last,
      streak: last ? whole(daily.streak) : 0,
      best:
        last && Number.isFinite(daily.best) && daily.best > 0
          ? daily.best
          : null,
    },
    stats: {
      rounds: whole(stats.rounds),
      wins: whole(stats.wins),
      shows: whole(stats.shows),
    },
  };
  const s = Object(r.season),
    l = Object(r.league),
    b = Object(r.box);
  if (/^\d{4}-\d\d$/.test(s.id))
    d.season = {
      id: s.id,
      xp: whole(s.xp),
      got: TRACK.flatMap((_, i) =>
        Array.isArray(s.got) && s.got.includes(i) ? [i] : [],
      ),
    };
  if (isDay(l.week))
    d.league = {
      week: l.week,
      score: whole(l.score),
      tier: whole(l.tier, 4),
      moved: [-1, 1].includes(l.moved) ? l.moved : 0,
    };
  if (isDay(b.last)) d.box = { last: b.last, days: whole(b.days, 9999) };
  const k = Object(r.ranked);
  if (/^\d{4}-\d\d$/.test(k.season))
    d.ranked = {
      season: k.season,
      rp: whole(k.rp, 99999),
      best: whole(k.best, 99999),
      games: whole(k.games),
      wins: whole(k.wins),
    };
  const c = Object(r.club);
  if (/^[A-HJ-NP-Z2-9]{6}$/.test(c.id) && /^[A-Z0-9]{2,4}$/.test(c.tag))
    d.club = { id: c.id, tag: c.tag };
  if (isDay(r.clubPaid)) d.clubPaid = r.clubPaid;
  // Coins from the track or the league that wait to be collected.
  if (whole(r.owed)) d.owed = whole(r.owed, 9999);
  // Their public code for friends, and what they have published.
  if (typeof r.tag === "string" && /^[A-HJ-NP-Z2-9]{8}$/.test(r.tag))
    d.tag = r.tag;
  if (Array.isArray(r.made) && r.made.length)
    d.made = r.made
      .filter((x) => typeof x === "string" && /^(race|course):\w{6}$/.test(x))
      .slice(-30);
  for (const k of KINDS) if (!has(d, k, d.look[k])) d.look[k] = PLAIN[k];
  return d;
}
// The month and the week may have turned since they last played.
function turn(d, today) {
  const { late: a, ...s } = season(d.season, today),
    { late: b, ...l } = league(d.league, today),
    { late: c, ...k } = ranked(d.ranked, today);
  d.season = s;
  d.league = l;
  d.ranked = k;
  if (a + b + c) d.owed = (d.owed || 0) + a + b + c;
}
// What a device says it had, for a server that has forgotten.
function claimed(copy, today, durable) {
  const d = tidy(copy),
    { last, streak } = d.daily,
    xp = Math.min(d.xp, xpFor(TRUST.level)),
    fits = (k) =>
      d.owned[k].filter((i) => (item(k, i).level ?? 1) <= levelOf(xp));
  return tidy({
    ...d,
    xp,
    // Nobody has more coins than they ever earned.
    coins: Math.min(d.coins, TRUST.coins, xp),
    owned: Object.fromEntries(KINDS.map((k) => [k, fits(k)])),
    // A public code belongs to whoever the server knows by it.
    tag: null,
    made: null,
    club: null,
    ranked: d.ranked && {
      ...d.ranked,
      rp: Math.min(900, d.ranked.rp),
      best: Math.min(900, d.ranked.best),
    },
    owed: 0,
    league: d.league && {
      ...d.league,
      tier: Math.min(2, d.league.tier),
      score: Math.min(1000, d.league.score),
    },
    season: d.season && {
      ...d.season,
      xp: Math.min(xp, d.season.xp, STEP * TRACK.length),
    },
    stats: null,
    // No bonus twice in one day. And where nothing lasts, only the device knows how
    // many days in a row it has been: worth 60 coins a day at most.
    daily: durable
      ? last === today && { last, streak: 1 }
      : last >= dayBefore(today) &&
        last <= today && {
          last,
          streak: Math.min(STREAK, Math.max(1, streak)),
        },
  });
}
// The database was away when this player came. What they earned since then (they
// had `from` xp) is added to what it kept; the shopping is undone.
function merged(kept, seen, from) {
  const d = tidy(kept),
    { last, best, streak } = seen.daily;
  d.coins += seen.xp - from;
  d.xp += seen.xp - from;
  if (d.name === "Player") d.name = seen.name;
  d.avatar ??= seen.avatar;
  d.practiced ||= seen.practiced;
  for (const k in d.stats) d.stats[k] += seen.stats[k];
  if (best && last === d.daily.last)
    d.daily.best = Math.min(best, d.daily.best ?? best);
  else if (best && last > (d.daily.last ?? ""))
    d.daily = {
      last,
      best,
      streak: d.daily.last === dayBefore(last) ? d.daily.streak + 1 : streak,
    };
  return d;
}

export class Profiles {
  // Changes are saved after `wait`; `patience` is the longest anyone waits for the
  // database.
  constructor(store, { now = Date.now, wait = 3000, patience = 5000 } = {}) {
    this.store = store;
    this.now = now;
    this.pause = this.wait = wait;
    this.patience = patience;
    this.live = new Map(); // id -> everyone in memory
    this.due = new Set(); // those with something to save
    this.boards = new Map(); // date -> the top of the board, for a moment
  }
  get durable() {
    return this.store.durable;
  }
  get today() {
    return dayOf(this.now());
  }
  // How long a profile that nobody uses stays in memory.
  get linger() {
    return this.live.size > CROWD ? this.wait : LINGER;
  }
  get(who) {
    const p = this.live.get(who);
    return p?.data && !p.gone ? p : null;
  }

  // The id for all other calls, or null when the key is no code. With `only` the
  // account must exist: null when it does not, false when nobody can tell because
  // the database is away.
  async open(key, options) {
    const { name, avatar, copy, only } = Object(options),
      who = idOf(key);
    if (!who) return null;
    // Whoever comes back while their data is being deleted starts afresh.
    while (this.live.get(who)?.gone) await this.live.get(who).gone;
    let kept = null;
    if (only && !this.live.has(who)) {
      kept = await soon(this.store.load(who), this.patience).catch(() => false);
      if (!kept && !this.live.has(who)) return kept;
    }
    let p = this.live.get(who);
    if (!p) {
      p = { id: who, refs: 0, rows: new Map(), saves: 0 };
      p.busy = Promise.resolve();
      this.live.set(who, p);
      p.ready = this.fill(p, copy, kept);
    }
    // Counted before the wait, or someone else's close() would drop it.
    p.refs++;
    await p.ready;
    const d = p.data;
    this.rename(who, d.name === "Player" ? name : d.name, d.avatar ?? avatar);
    return who;
  }
  async fill(p, copy, kept) {
    try {
      kept ||= await soon(this.store.load(p.id), this.patience);
    } catch {
      // There may be a profile that we cannot see: never save over it.
      p.unsure = true;
    }
    p.data =
      !kept && copy && (p.unsure || !this.durable)
        ? claimed(copy, this.today, this.durable)
        : tidy(kept);
    p.from = p.data.xp;
    if (p.unsure || (!kept && p.data.xp)) this.touch(p);
  }
  // That connection is gone, but the room may have coins for them a moment later:
  // the profile can still be used for a while.
  close(who) {
    const p = this.live.get(who);
    if (!p?.refs || --p.refs) return;
    if (p.blank && !earned(p)) return this.drop(p);
    p.left = this.now();
    this.later(this.due.has(p) ? this.pause : this.linger);
  }
  drop(p) {
    this.live.delete(p.id);
    this.due.delete(p);
  }
  // Deletes everything, also from the board. Their other devices, if any are
  // connected, go on with an empty account.
  async forget(who) {
    const p = this.live.get(who),
      job = p?.gone ?? this.erase(who, p);
    // From here on nothing finds this profile any more, and nothing saves it.
    if (p) p.gone = job;
    return job;
  }
  async erase(who, p) {
    await p?.busy.catch(() => {});
    try {
      await this.store.remove(who);
      this.boards.clear();
      if (p) {
        const data = tidy(null);
        Object.assign(p, {
          data,
          from: 0,
          unsure: false,
          gone: null,
          blank: true,
        });
        p.rows.clear();
        if (!p.refs) this.drop(p);
      }
      return { ok: true };
    } catch {
      if (p) {
        p.gone = null;
        this.touch(p);
      }
      return { error: "That did not work just now. Try again in a minute." };
    }
  }

  // Moves everything from the account behind `key` to `who`, if that one is still
  // new. -> {moved, pending} when it did; `pending` means that the database has
  // not heard of it yet. {left} when the old account keeps what it has.
  async adopt(key, who, copy) {
    const later = {
      error: "Your account could not be moved just now. Try again in a minute.",
    };
    if (!idOf(key) || idOf(key) === who) return {};
    let from = await this.open(key, { only: true });
    // Where nothing lasts, the device may know more than the server.
    if (from === null && copy && !this.durable)
      from = await this.open(key, { copy });
    if (!from) return from === false ? later : {};
    const old = this.get(from),
      p = this.get(who),
      stay = (answer) => (this.close(from), answer);
    if (!old || !p) return stay(later);
    if (!old.data.xp || p.data.xp) return stay({ left: old.data.xp > 0 });
    if (old.unsure || p.unsure) return stay(later);
    // Without a pause in between, so that it can only happen once.
    old.moving = true;
    p.data = old.data;
    old.data = tidy(null);
    for (const [date, time] of old.rows) p.rows.set(date, time);
    old.rows.clear();
    this.show(p);
    // The old one stays in memory, empty, until the database has let go of it.
    const done = this.settle(old, p).finally(() => this.close(from));
    return {
      moved: true,
      pending: !(await soon(done, this.patience).catch(() => false)),
    };
  }
  // First the new account is saved, then the old one deleted: again and again if
  // need be, but never the other way round. -> did the first try do?
  async settle(old, p) {
    for (let n = 0; n < 200; n++) {
      if (await this.save(p)) {
        if (old.data.xp) {
          // A round paid out to the old one in the meantime.
          p.data = merged(p.data, old.data, 0);
          old.data = tidy(null);
          continue;
        }
        if ((await this.forget(old.id)).ok) {
          old.moving = false;
          return !n;
        }
      }
      await sleep(Math.min(60e3, this.wait * 2 ** n), null, { ref: false });
    }
    return false;
  }

  view(who) {
    const d = this.get(who)?.data;
    if (!d) return null;
    const { last, streak, best } = d.daily,
      today = this.today,
      { made, ...all } = structuredClone(d);
    turn(all, today);
    return {
      ...all,
      level: levelOf(d.xp),
      // As it counts today: a missed day ends the streak.
      daily: {
        last,
        streak: last >= dayBefore(today) ? streak : 0,
        best: last === today ? best : null,
      },
    };
  }
  badge(who) {
    const d = this.get(who)?.data;
    return d
      ? {
          level: levelOf(d.xp),
          look: { ...d.look },
          ...(d.club && { club: d.club.tag }),
        }
      : null;
  }
  rating(who) {
    const d = this.get(who)?.data;
    return d ? ranked(d.ranked, this.today).rp : 0;
  }
  // A ranked match is over. -> {was, now, delta}
  rate(who, { place, field }) {
    const p = this.get(who);
    if (!p) return null;
    turn(p.data, this.today);
    const r = p.data.ranked,
      was = r.rp,
      delta = change(was, place, field);
    r.rp += delta;
    r.best = Math.max(r.best, r.rp);
    r.games++;
    r.wins += place === 1;
    this.touch(p);
    return { was, now: r.rp, delta, season: r.season };
  }
  rename(who, name, avatar) {
    const p = this.get(who);
    if (!p) return;
    const d = p.data,
      next = { name: cleanName(name), avatar: face(avatar) ?? d.avatar };
    if (next.name === d.name && next.avatar === d.avatar) return;
    Object.assign(d, next);
    this.show(p);
  }
  buy(who, kind, id) {
    const p = this.get(who);
    if (!p) return LOST;
    const d = p.data,
      i = KINDS.includes(kind) && item(kind, id);
    if (!i) return { error: "That is not in the shop." };
    if (!i.price) return { error: "That one is free. Just put it on." };
    if (i.season && !has(d, kind, id))
      return { error: "That one is on the season track." };
    if (has(d, kind, id)) return { error: "You already have that." };
    if (i.level > levelOf(d.xp))
      return { error: `Reach level ${i.level} first.` };
    const short = i.price - d.coins;
    if (short > 0)
      return { error: `You need ${short} more coin${short > 1 ? "s" : ""}.` };
    d.coins -= i.price;
    d.owned[kind].push(id);
    d.look[kind] = id;
    this.show(p);
    return { ok: true };
  }
  // Kinds that are not mentioned stay as they are.
  wear(who, look) {
    const p = this.get(who);
    if (!p) return LOST;
    if (!look || typeof look !== "object")
      return { error: "That does not exist." };
    const next = { ...p.data.look };
    for (const k of KINDS) {
      const id = look[k],
        i = item(k, id);
      if (id === undefined) continue;
      if (!i) return { error: "That does not exist." };
      if (!has(p.data, k, id)) return { error: `Buy “${i.name}” first.` };
      next[k] = id;
    }
    p.data.look = next;
    this.show(p);
    return { ok: true };
  }
  canPlay(who, dance) {
    return (
      FREE_EMOTES.includes(dance) || has(this.get(who)?.data, "dance", dance)
    );
  }

  // Everything earned goes through here: a coin is also a point of experience.
  pay(p, lines, counts = true) {
    const d = p.data,
      was = levelOf(d.xp),
      coins = lines.reduce((sum, l) => sum + l.coins, 0);
    d.coins += coins;
    d.xp += coins;
    if (counts) {
      turn(d, this.today);
      d.season.xp += coins;
      d.league.score += coins;
    }
    const level = levelOf(d.xp),
      levelUp = level > was;
    if (levelUp) this.show(p);
    else this.touch(p);
    return {
      coins,
      xp: coins,
      lines,
      level,
      levelUp,
      unlocked: KINDS.flatMap((kind) =>
        CATALOG[kind]
          .filter((i) => i.level > was && i.level <= level)
          .map(({ id, name }) => ({ kind, id, name })),
      ),
    };
  }
  // `won` is this round, `show` a whole show; neither counts without rivals.
  round(who, result) {
    const p = this.get(who),
      r = Object(result),
      rivals = whole(r.rivals),
      won = !!r.won && rivals > 0,
      show = !!r.show && rivals > 0,
      difficulty = ["easy", "hard"].includes(r.difficulty)
        ? r.difficulty
        : "normal";
    if (!p) return null;
    const part = roundCoins({ points: 0, won: false, difficulty, rivals }),
      points = whole(r.points, POINTS[0]),
      rest = roundCoins({ points, won, difficulty, rivals }) - part,
      lines = [{ text: rivals ? "Taking part" : "Solo run", coins: part }];
    if (rest)
      lines.push({ text: won ? "Round won" : "Your result", coins: rest });
    if (show) lines.push({ text: "Champion", coins: BONUS.show });
    // The room tells what happened in the round: that is what missions are about.
    if (r.tale && rivals) {
      const { quests, won: earned } = advance(p.data.quests, this.today, {
        ...r.tale,
        rivals,
        won,
        show,
        difficulty,
      });
      p.data.quests = quests;
      for (const m of earned)
        lines.push({ text: `Mission: ${m.text}`, coins: m.coins });
    }
    if (r.festival && rivals)
      lines.push({
        text: r.festival,
        coins: Math.ceil(lines.reduce((n, l) => n + l.coins, 0) * FESTIVE),
      });
    p.data.stats.rounds++;
    p.data.stats.wins += won;
    p.data.stats.shows += show;
    return this.pay(p, lines);
  }
  // Collects a step of the track, the box of the day, or what is owed.
  claim(who, what, i, rand = Math.random) {
    const p = this.get(who),
      today = this.today;
    if (!p) return LOST;
    const d = p.data;
    turn(d, today);
    const give = (coins, text, more) => ({
      ok: true,
      ...more,
      gain: this.pay(p, [{ text, coins }], false),
    });
    if (what === "box") {
      const r = openBox(d.box, today, rand);
      if (!r) return { error: "The next box comes tomorrow." };
      d.box = r.box;
      return give(r.coins, `Daily box: day ${r.box.days}`, { big: r.big });
    }
    if (what === "owed") {
      const n = d.owed || 0;
      if (!n) return { error: "There is nothing to collect." };
      delete d.owed;
      return give(n, "Rewards collected");
    }
    const step = what === "season" && Number.isInteger(i) && TRACK[i];
    if (!step) return { error: "That does not exist." };
    if (d.season.xp < (i + 1) * STEP)
      return { error: "Play a little more for that one." };
    if (d.season.got.includes(i)) return { error: "You have that already." };
    d.season.got.push(i);
    if (step.coins) return give(step.coins, `Season step ${i + 1}`);
    if (has(d, step.kind, step.id)) return give(AGAIN, `Season step ${i + 1}`);
    d.owned[step.kind].push(step.id);
    this.touch(p);
    return { ok: true, item: step };
  }
  practice(who) {
    const p = this.get(who);
    if (!p || p.data.practiced) return null;
    p.data.practiced = true;
    return this.pay(p, [{ text: "Warm-up done", coins: BONUS.practice }]);
  }

  // `date` is the day the run was started for; it may end after midnight.
  async daily(who, date, time) {
    const p = this.get(who),
      today = this.today;
    if (!p || (date !== today && date !== dayBefore(today))) return null;
    if (!Number.isFinite(time) || time < 1 || time > 3600) return null;
    const d = p.data.daily,
      secs = Math.round(time * 100) / 100;
    let day = 0; // which one in a row, if this is the first finish for its date
    if (date === d.last) d.best = Math.min(d.best ?? secs, secs);
    else if (date > (d.last ?? "")) {
      day = d.last === dayBefore(date) ? d.streak + 1 : 1;
      p.data.daily = { last: date, streak: day, best: secs };
    } else if (d.streak < 2) {
      // Yesterday's, while today's is already done on another device.
      day = 1;
      d.streak = 2;
    }
    const gain = day
      ? this.pay(p, [
          { text: "Daily challenge", coins: BONUS.daily },
          {
            text: `Streak: day ${day}`,
            coins: BONUS.streak * Math.min(STREAK, day),
          },
        ])
      : null;
    p.rows.set(date, Math.min(p.rows.get(date) ?? secs, secs));
    // On the board before the answer, for they will look at it next. But nobody
    // waits long for their coins.
    await soon(this.save(p), Math.min(2000, this.patience)).catch(() => {});
    return gain;
  }
  async board(date, who, limit) {
    const p = this.get(who),
      today = this.today,
      most = Math.min(BOARD, whole(limit) || 20);
    if (!isDay(date) || date > today) date = today;
    if (date < dayBefore(today, 30))
      return { date, rows: [], me: null, count: 0 };
    const read = async () => {
      // Their own last time first, also when it is still on its way.
      await p?.busy.catch(() => {});
      if (p?.rows.size && !(await this.save(p))) throw Error("not saved");
      const { rows, count } = await this.top(date),
        i = rows.findIndex((r) => r.id === who);
      let me = null;
      if (i >= 0) me = { place: i + 1, time: rows[i].time };
      else if (p && count > rows.length)
        me = await this.store.dailyRank(date, who);
      return {
        date,
        rows: rows.slice(0, most).map(({ id, ...row }, i) => ({
          place: i + 1,
          ...row,
          look: { ...row.look },
          me: id === who,
        })),
        me,
        count,
      };
    };
    return soon(read(), this.patience).catch(() => ({
      error: "The board is not available right now. Try again.",
    }));
  }
  // Shared by everyone who looks within half a minute; a new time ends it early.
  top(date) {
    const seen = this.boards.get(date);
    if (seen && this.now() - seen.at < 30e3) return seen.list;
    const list = Promise.all([
      this.store.daily(date, BOARD),
      this.store.dailyCount(date),
    ]).then(([rows, count]) => ({
      count: Math.max(count, rows.length),
      rows: rows.map(({ id, name, look, level, time }) => ({
        id,
        name,
        level,
        look: cleanLook(look),
        time,
      })),
    }));
    if (this.boards.size > 9) this.boards.clear();
    this.boards.set(date, { at: this.now(), list });
    list.catch(() => this.boards.delete(date));
    return list;
  }

  // Saving -------------------------------------------------------------------
  touch(p) {
    p.left = this.now();
    this.queue(p);
  }
  queue(p) {
    this.due.add(p);
    this.later();
  }
  // A new name, outfit or level shows on the board too.
  show(p) {
    const { last, best } = p.data.daily;
    if (best && last >= dayBefore(this.today) && !p.rows.has(last))
      p.rows.set(last, best);
    this.touch(p);
  }
  later(ms = this.pause) {
    const at = performance.now() + ms;
    if (this.timer && this.at <= at) return;
    clearTimeout(this.timer);
    this.at = at;
    this.timer = setTimeout(() => this.sweep(), ms);
    this.timer.unref?.();
  }
  async sweep() {
    this.timer = null;
    if (this.sweeping) return this.later();
    this.sweeping = true;
    const fine = await this.saveAll();
    this.sweeping = false;
    this.pause = fine ? this.wait : Math.min(60e3, this.pause * 2);
    let idle = false;
    for (const p of this.live.values()) {
      if (p.refs || p.saves || p.gone || (this.due.has(p) && earned(p)))
        continue;
      if (this.now() - p.left < this.linger) idle = true;
      else this.drop(p);
    }
    if (this.due.size) this.later();
    else if (idle) this.later(this.linger);
  }
  // Three at a time. After three failures the database is away: leave the rest.
  async saveAll() {
    const queue = [...this.due];
    let fails = 0;
    const work = async () => {
      while (queue.length && fails < 3)
        if (!(await this.save(queue.shift()))) fails++;
    };
    await Promise.all([work(), work(), work()]);
    return !fails;
  }
  // One write at a time per player, so that an older state never lands last.
  async save(p) {
    this.due.delete(p);
    p.saves++;
    p.busy = p.busy.catch(() => {}).then(() => this.write(p));
    try {
      await p.busy;
      return true;
    } catch {
      if (!p.gone) this.queue(p);
      return false;
    } finally {
      p.saves--;
    }
  }
  async write(p) {
    // What is stored under a moving account is still the only copy.
    if (p.gone || p.moving) return;
    if (p.unsure) {
      const kept = await this.store.load(p.id);
      p.data = merged(kept, p.data, p.from);
      p.unsure = false;
    }
    for (const [date, time] of p.rows) {
      const { name, look, xp } = p.data;
      // Taken off the list first: it may be put back while this is under way.
      p.rows.delete(date);
      try {
        await this.store.addDaily(date, p.id, {
          name: publicName(name),
          look: { ...look },
          level: levelOf(xp),
          time,
        });
      } catch (e) {
        p.rows.set(date, Math.min(p.rows.get(date) ?? time, time));
        throw e;
      }
      this.boards.delete(date);
    }
    if (earned(p)) await this.store.save(p.id, p.data);
  }
  async flush() {
    clearTimeout(this.timer);
    this.timer = null;
    const all = async () => {
      await Promise.allSettled(
        [...this.live.values()].flatMap((p) => [p.busy, p.gone]),
      );
      while (this.due.size && (await this.saveAll()));
    };
    await Promise.race([all(), sleep(8000, null, { ref: false })]);
    await this.store.flush();
  }
}
