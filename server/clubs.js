import { randomInt } from "node:crypto";
import { dayOf } from "../shared/daily.js";
import { weekOf } from "../shared/season.js";
import { CLUB_SIZE, PRIZES, cleanFlag } from "../shared/clubs.js";
import { publicName } from "./names.js";

// Clubs live beside friends in the same store: one note for each club, and one
// list of all of them for the weekly table. Coins earned in matches are points.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
  LIST = "clubs:all",
  MOST = 2000,
  NOTYET = { error: "Your account is not ready yet." },
  GONE = { error: "That club is not there any more." };
const plain = (v) => (typeof v === "string" ? v : "");
export class Clubs {
  constructor(social, profiles, now = Date.now) {
    this.social = social;
    this.profiles = profiles;
    this.now = now;
    this.queue = Promise.resolve();
  }
  get week() {
    return weekOf(dayOf(this.now()));
  }
  // One change after the other: they touch the same list.
  inTurn(job) {
    const run = this.queue.then(job);
    this.queue = run.catch(() => {});
    return run;
  }
  // The list, turned to this week: last week's best are kept for their prizes.
  async all() {
    const old = await this.social.note(LIST),
      { week } = this;
    if (old?.week === week) return old;
    const rows = old?.rows ?? {},
      top = Object.entries(rows)
        .filter(([, r]) => r.score > 0)
        .sort((a, b) => b[1].score - a[1].score)
        .slice(0, PRIZES.length)
        .map(([id, r]) => ({ id, name: r.name, flag: r.flag, score: r.score })),
      list = {
        week,
        last: old ? { week: old.week, top } : null,
        rows: Object.fromEntries(
          Object.entries(rows).map(([id, r]) => [id, { ...r, score: 0 }]),
        ),
      };
    await this.social.keep(LIST, list);
    return list;
  }
  async club(id) {
    const c = id ? await this.social.note("club:" + id) : null;
    if (c && c.week !== this.week) {
      c.prev = { week: c.week, by: c.by };
      c.week = this.week;
      c.by = {};
    }
    return c;
  }
  mine(who) {
    return this.profiles.get(who)?.data ?? null;
  }
  // Writes a club, and its line in the list.
  async file(c) {
    const list = await this.all();
    if (!c.members.length) {
      delete list.rows[c.id];
      await this.social.drop("club:" + c.id);
    } else {
      list.rows[c.id] = {
        name: c.name,
        tag: c.tag,
        flag: c.flag,
        size: c.members.length,
        score: Object.values(c.by).reduce((a, b) => a + b, 0),
      };
      await this.social.keep("club:" + c.id, c);
    }
    await this.social.keep(LIST, list);
  }
  wear(who, c) {
    const p = this.profiles.get(who);
    if (!p) return;
    if (c) p.data.club = { id: c.id, tag: c.tag };
    else delete p.data.club;
    this.profiles.touch(p);
  }
  create(who, raw) {
    return this.inTurn(async () => {
      const d = this.mine(who);
      if (!d?.tag) return NOTYET;
      if (d.club) return { error: "Leave your club first." };
      const name = plain(raw?.name)
          .replace(/[^\p{L}\p{N} .'-]/gu, "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 16)
          .trim(),
        tag = plain(raw?.tag)
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "");
      if (name.length < 3) return { error: "The name needs three letters." };
      if (tag.length < 2 || tag.length > 4)
        return { error: "The short name needs two to four letters." };
      // Both are shown to strangers.
      if (
        [name, tag, name.replace(/ /g, ""), ...name.split(" ")].some(
          (w) => w && publicName(w) === "Player",
        )
      )
        return { error: "Please choose another name." };
      const list = await this.all(),
        rows = Object.values(list.rows);
      if (rows.length >= MOST)
        return { error: "There is no room for more clubs." };
      if (rows.some((r) => r.name.toLowerCase() === name.toLowerCase()))
        return { error: "There is a club with that name already." };
      if (rows.some((r) => r.tag === tag))
        return { error: "Those letters are taken." };
      let id;
      do
        id = Array.from(
          { length: 6 },
          () => ALPHABET[randomInt(ALPHABET.length)],
        ).join("");
      while (list.rows[id]);
      const c = {
        id,
        name,
        tag,
        flag: cleanFlag(raw?.flag),
        owner: d.tag,
        members: [d.tag],
        week: this.week,
        by: {},
      };
      await this.file(c);
      this.wear(who, c);
      return this.look(who);
    });
  }
  join(who, raw) {
    return this.inTurn(async () => {
      const d = this.mine(who);
      if (!d?.tag) return NOTYET;
      if (d.club) return { error: "Leave your club first." };
      const id = plain(raw)
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, ""),
        c = id.length === 6 ? await this.club(id) : null;
      if (!c) return { error: "No club has that code. Check it once more." };
      if (c.members.length >= CLUB_SIZE) return { error: "That club is full." };
      if (!c.members.includes(d.tag)) c.members.push(d.tag);
      await this.file(c);
      this.wear(who, c);
      return this.look(who);
    });
  }
  // Goes, or (as the one who runs it) shows somebody the door.
  leave(who, other) {
    return this.inTurn(async () => {
      const d = this.mine(who),
        c = await this.club(d?.club?.id);
      if (!c) {
        if (d?.club) this.wear(who, null);
        return this.look(who);
      }
      if (other && (c.owner !== d.tag || other === d.tag))
        return { error: "Only the captain can do that." };
      this.out(c, other || d.tag);
      await this.file(c);
      if (!other) this.wear(who, null);
      return this.look(who);
    });
  }
  out(c, tag) {
    c.members = c.members.filter((t) => t !== tag);
    delete c.by[tag];
    if (c.owner === tag) c.owner = c.members[0];
  }
  forget(club, tag) {
    return this.inTurn(async () => {
      const c = await this.club(club?.id);
      if (!c?.members.includes(tag)) return;
      this.out(c, tag);
      await this.file(c);
    });
  }
  // Somebody earned coins in a match.
  score(who, coins) {
    const club = this.mine(who)?.club;
    if (!club || !(coins > 0)) return null;
    return this.inTurn(async () => {
      const { tag } = this.mine(who) ?? {},
        c = await this.club(club.id);
      if (!c?.members.includes(tag)) return this.wear(who, null);
      c.by[tag] = (c.by[tag] || 0) + coins;
      await this.file(c);
    });
  }
  // What the prize of last week is, for those who helped to win it.
  prize(c, list, tag) {
    const at = list.last?.top.findIndex((t) => t.id === c.id) ?? -1;
    return at >= 0 && c.prev?.week === list.last.week && c.prev.by[tag] > 0
      ? { place: at + 1, coins: PRIZES[at], week: list.last.week }
      : null;
  }
  // Everything the panel shows.
  async look(who) {
    const d = this.mine(who);
    if (!d) return NOTYET;
    const list = await this.all(),
      table = Object.entries(list.rows)
        .map(([id, r]) => ({ id, ...r }))
        .sort((a, b) => b.score - a.score || b.size - a.size),
      c = await this.club(d.club?.id);
    // Shown the door while they were away, or the club has gone.
    if (d.club && !c?.members.includes(d.tag)) this.wear(who, null);
    const own = c?.members.includes(d.tag) ? c : null;
    let club = null;
    if (own) {
      const people = await Promise.all(
          own.members.map(async (t) => {
            const card = await this.social.card(t);
            return {
              tag: t,
              name: card?.name ?? "Player",
              look: card?.look,
              level: card?.level ?? 1,
              score: own.by[t] || 0,
              online: this.social.here.has(t),
              captain: t === own.owner,
              me: t === d.tag,
            };
          }),
        ),
        prize = this.prize(own, list, d.tag);
      club = {
        id: own.id,
        name: own.name,
        tag: own.tag,
        flag: own.flag,
        captain: own.owner === d.tag,
        place: table.findIndex((r) => r.id === own.id) + 1,
        people: people.sort((a, b) => b.score - a.score),
        prize: prize && d.clubPaid !== prize.week ? prize : null,
      };
    }
    return {
      ok: true,
      club,
      last: list.last?.top ?? [],
      table: table.slice(0, 20).map(({ id, ...r }) => ({
        ...r,
        mine: id === own?.id,
        // Any club with room takes anybody in.
        id: r.size < CLUB_SIZE ? id : null,
      })),
    };
  }
  collect(who) {
    return this.inTurn(async () => {
      const p = this.profiles.get(who),
        c = await this.club(p?.data.club?.id);
      if (!c) return GONE;
      const prize = this.prize(c, await this.all(), p.data.tag);
      if (!prize || p.data.clubPaid === prize.week)
        return { error: "There is nothing to collect." };
      p.data.clubPaid = prize.week;
      return {
        ok: true,
        gain: this.profiles.pay(
          p,
          [{ text: `Club: place ${prize.place}`, coins: prize.coins }],
          false,
        ),
      };
    });
  }
}
