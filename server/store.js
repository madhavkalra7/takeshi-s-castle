import dns from "node:dns";
import { mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { dayOf } from "../shared/daily.js";

// Where profiles and the daily board live: MongoDB when MONGODB_URI is set,
// Postgres when DATABASE_URL is, otherwise a file, which free hosts forget on every restart (durable: false).
// `id` is always the hash of a player code, never the code.
const oldest = (date) => dayOf(Date.parse(date) - 30 * 864e5);

// Everything in memory, and written to one file a few seconds after a change.
// Without a file it is simply the memory.
export class FileStore {
  constructor({ wait = 3000, most = 50000, log = console.error } = {}) {
    this.durable = false;
    this.kind = "memory";
    this.least = this.wait = wait;
    this.most = most;
    this.log = log;
    this.people = new Map(); // id -> JSON, those not seen for the longest first
    this.days = new Map(); // date -> rows, fastest first
  }
  async open(dir) {
    await mkdir(dir, { recursive: true });
    const file = join(dir, "profiles.jsonl"),
      text = await readFile(file, "utf8").catch((e) => {
        if (e.code === "ENOENT") return "";
        throw e;
      });
    let bad = 0;
    for (const line of text.split("\n"))
      try {
        if (line) this.read(JSON.parse(line));
      } catch {
        bad++;
      }
    for (const rows of this.days.values()) rows.sort((a, b) => a.time - b.time);
    if (bad) {
      const aside = `${file}.${Date.now()}.bad`;
      await rename(file, aside);
      this.log(
        `Profiles: ${bad} damaged line(s) in ${file}. Kept the rest; the damaged file is now ${aside}`,
      );
    }
    this.file = file;
    this.kind = "file";
    if (bad) {
      // At once: until then the good lines are only in memory.
      this.dirty = true;
      await this.flush();
    }
    return this;
  }
  read({ id, profile, date, name, look, level, time }) {
    if (typeof id !== "string") throw Error("no id");
    if (profile) {
      this.people.delete(id);
      return void this.people.set(id, JSON.stringify(profile));
    }
    if (typeof date !== "string" || !Number.isFinite(time))
      throw Error("no time");
    if (!this.days.has(date)) this.days.set(date, []);
    this.days.get(date).push({ id, name, look, level, time });
  }
  async load(id) {
    const json = this.people.get(id);
    if (!json) return null;
    this.people.delete(id);
    this.people.set(id, json);
    return JSON.parse(json);
  }
  async save(id, data) {
    this.people.delete(id);
    this.people.set(id, JSON.stringify(data));
    if (this.people.size > this.most)
      this.people.delete(this.people.keys().next().value);
    this.changed();
  }
  async remove(id) {
    this.people.delete(id);
    for (const [date, rows] of this.days)
      this.days.set(
        date,
        rows.filter((r) => r.id !== id),
      );
    this.changed();
  }
  async daily(date, limit) {
    return (this.days.get(date) ?? []).slice(0, limit).map((r) => ({ ...r }));
  }
  async dailyCount(date) {
    return this.days.get(date)?.length ?? 0;
  }
  async dailyRank(date, id) {
    const rows = this.days.get(date) ?? [],
      i = rows.findIndex((r) => r.id === id);
    return i < 0 ? null : { place: i + 1, time: rows[i].time };
  }
  async addDaily(date, id, { name, look, level, time }) {
    let rows = this.days.get(date);
    if (!rows) {
      this.days.set(date, (rows = []));
      for (const d of this.days.keys())
        if (d < oldest(date)) this.days.delete(d);
    }
    const i = rows.findIndex((r) => r.id === id),
      row = { id, name, look: { ...look }, level, time };
    if (i >= 0 && rows[i].time <= time)
      rows[i] = { ...row, time: rows[i].time };
    else {
      if (i >= 0) rows.splice(i, 1);
      // Behind everyone who was just as fast before.
      const at = rows.findIndex((r) => r.time > time);
      rows.splice(at < 0 ? rows.length : at, 0, row);
    }
    this.changed();
  }
  changed() {
    this.dirty = true;
    if (this.file && !this.busy)
      this.timer ??= setTimeout(() => this.flush(), this.wait).unref();
  }
  // Never throws: what could not be written is tried again later.
  async flush() {
    clearTimeout(this.timer);
    this.timer = null;
    while (this.busy) await this.busy;
    if (!this.file || !this.dirty) return;
    this.dirty = false;
    const t = performance.now();
    this.busy = this.write().then(
      () => {
        this.told = false;
        // A big file is written less often: at most a twentieth of the time.
        this.wait = Math.max(this.least, (performance.now() - t) * 20);
      },
      (e) => {
        this.dirty = true;
        this.wait = Math.max(this.least, 30e3);
        if (!this.told)
          this.log(
            `Profiles: could not write ${this.file} (${e.code ?? e.message}). Trying again.`,
          );
        this.told = true;
      },
    );
    await this.busy;
    this.busy = null;
    if (this.dirty) this.changed();
  }
  // The whole file under another name, then swapped in: a crash never leaves
  // half a file. In pieces, because the game loop runs on the same thread.
  async write() {
    const part = `${this.file}.${process.pid}.tmp`;
    try {
      const out = await open(part, "w");
      try {
        let text = "";
        for (const line of this.lines()) {
          text += line + "\n";
          if (text.length < 65536) continue;
          await out.appendFile(text);
          text = "";
        }
        await out.appendFile(text);
        await out.sync();
      } finally {
        await out.close();
      }
      await rename(part, this.file);
    } catch (e) {
      await rm(part, { force: true }).catch(() => {});
      throw e;
    }
  }
  // Whoever is saved while this runs comes up again at the end; when the file is
  // read, the last line counts.
  *lines() {
    for (const [id, json] of this.people)
      yield `{"id":${JSON.stringify(id)},"profile":${json}}`;
    for (const [date, rows] of [...this.days])
      for (const row of [...rows]) yield JSON.stringify({ date, ...row });
  }
  async close() {
    await this.flush();
    clearTimeout(this.timer);
    this.file = null;
  }
}

const TABLES = `
  create table if not exists headlong_profiles (
    id text primary key,
    data jsonb not null,
    seen timestamptz not null
  );
  create table if not exists headlong_daily (
    day text not null,
    id text not null,
    secs double precision not null,
    set_at timestamptz not null,
    name text not null,
    look jsonb not null,
    level integer not null,
    primary key (day, id)
  );
  create index if not exists headlong_daily_order
    on headlong_daily (day, secs, set_at, id)`;

// Free databases sleep when nobody plays and drop their connections, so whatever
// goes wrong is tried once more. Every statement here may safely run twice.
const twice = (job) =>
  job().catch(async () => {
    await sleep(300);
    return job();
  });
// What went wrong, without anything that is part of the address.
function why(e, url) {
  let text = [e.code, e.message].filter(Boolean).join(" ") || "no reason given";
  for (const form of [url, unescape(url)])
    for (const secret of form.split(/[^\w.~%-]+/))
      if (secret.length > 2) text = text.replaceAll(secret, "***");
  return text;
}

// What both databases share: a second try, and one complaint per outage.
class Remote {
  constructor(kind, url, log) {
    this.durable = true;
    this.kind = kind;
    this.url = url;
    this.log = log;
    this.told = -Infinity;
    this.swept = "";
  }
  async ask(job) {
    try {
      return await twice(job);
    } catch (e) {
      const now = performance.now();
      if (now - this.told > 600e3) {
        this.told = now;
        this.log(
          `Profiles: the database does not answer (${why(e, this.url)}). Changes stay in memory and are tried again.`,
        );
      }
      throw Error("The database does not answer.");
    }
  }
  // Once a day, as the first time of a new one comes in.
  sweep(date, job) {
    if (date <= this.swept) return;
    this.swept = date;
    this.ask(job).catch(() => {});
  }
  async flush() {}
  async close() {
    await Promise.race([
      this.end().catch(() => {}),
      sleep(3000, null, { ref: false }),
    ]);
  }
}

export class PostgresStore extends Remote {
  constructor(pool, url, log) {
    super("postgres", url, log);
    this.pool = pool;
  }
  async run(sql, args) {
    return (await this.ask(async () => this.pool.query(sql, args))).rows;
  }
  async load(id) {
    const [row] = await this.run(
      "select data from headlong_profiles where id = $1",
      [id],
    );
    return row?.data ?? null;
  }
  async save(id, data) {
    await this.run(
      `insert into headlong_profiles (id, data, seen) values ($1, $2, now())
       on conflict (id) do update set data = excluded.data, seen = excluded.seen`,
      [id, JSON.stringify(data)],
    );
  }
  async remove(id) {
    await this.run("delete from headlong_daily where id = $1", [id]);
    await this.run("delete from headlong_profiles where id = $1", [id]);
  }
  async daily(date, limit) {
    const rows = await this.run(
      `select id, name, look, level, secs from headlong_daily
       where day = $1 order by secs, set_at, id limit $2`,
      [date, limit],
    );
    return rows.map(({ secs, ...row }) => ({ ...row, time: secs }));
  }
  async dailyCount(date) {
    const [row] = await this.run(
      "select cast(count(*) as integer) as n from headlong_daily where day = $1",
      [date],
    );
    return row.n;
  }
  async dailyRank(date, id) {
    const [row] = await this.run(
      `select me.secs, (
         select cast(count(*) as integer) from headlong_daily b
         where b.day = me.day
           and (b.secs, b.set_at, b.id) <= (me.secs, me.set_at, me.id)
       ) as place
       from headlong_daily me where me.day = $1 and me.id = $2`,
      [date, id],
    );
    return row ? { place: row.place, time: row.secs } : null;
  }
  async addDaily(date, id, { name, look, level, time }) {
    await this.run(
      `insert into headlong_daily (day, id, secs, set_at, name, look, level)
       values ($1, $2, $3, now(), $4, $5, $6)
       on conflict (day, id) do update set
         name = excluded.name, look = excluded.look, level = excluded.level,
         set_at = case when excluded.secs < headlong_daily.secs
           then excluded.set_at else headlong_daily.set_at end,
         secs = case when excluded.secs < headlong_daily.secs
           then excluded.secs else headlong_daily.secs end`,
      [date, id, time, name, JSON.stringify(look), level],
    );
    this.sweep(date, async () =>
      this.pool.query("delete from headlong_daily where day < $1", [
        oldest(date),
      ]),
    );
  }
  async end() {
    await this.pool.end();
  }
}

// The same two tables as collections. Everything a player typed goes in as a
// value ($literal, $eq), never as something for the database to work out.
export class MongoStore extends Remote {
  constructor(client, url, log) {
    super("mongodb", url, log);
    this.client = client;
    // Without a name in the address, not the driver's "test".
    const db = client.db(
      /^mongodb(?:\+srv)?:\/\/[^/?]+\/[^?]/.test(url) ? undefined : "headlong",
    );
    this.people = db.collection("headlong_profiles");
    this.days = db.collection("headlong_daily");
  }
  async load(id) {
    const row = await this.ask(() => this.people.findOne({ _id: { $eq: id } }));
    return row?.data ?? null;
  }
  async save(id, data) {
    // As it is now, whatever happens to it before a second try.
    const copy = structuredClone(data);
    await this.ask(() =>
      this.people.replaceOne(
        { _id: { $eq: id } },
        { data: copy, seen: new Date() },
        { upsert: true },
      ),
    );
  }
  async remove(id) {
    await this.ask(() => this.days.deleteMany({ id: { $eq: id } }));
    await this.ask(() => this.people.deleteOne({ _id: { $eq: id } }));
  }
  async daily(date, limit) {
    const rows = await this.ask(() =>
      this.days
        .find({ day: { $eq: date } })
        .sort({ secs: 1, setAt: 1, id: 1 })
        .limit(limit)
        .toArray(),
    );
    return rows.map(({ id, name, look, level, secs }) => ({
      id,
      name,
      look,
      level,
      time: secs,
    }));
  }
  async dailyCount(date) {
    return this.ask(() => this.days.countDocuments({ day: { $eq: date } }));
  }
  async dailyRank(date, id) {
    const me = await this.ask(() =>
      this.days.findOne({ _id: { $eq: `${date} ${id}` } }),
    );
    if (!me) return null;
    const { day, secs, setAt } = me,
      ahead = await this.ask(() =>
        this.days.countDocuments({
          day,
          $or: [
            { secs: { $lt: secs } },
            { secs, setAt: { $lt: setAt } },
            { secs, setAt, id: { $lt: me.id } },
          ],
        }),
      );
    return { place: ahead + 1, time: secs };
  }
  async addDaily(date, id, { name, look, level, time }) {
    await this.ask(() =>
      this.days.updateOne(
        { _id: { $eq: `${date} ${id}` } },
        [
          {
            $set: {
              day: { $literal: date },
              id: { $literal: id },
              name: { $literal: name },
              look: { $literal: look },
              level: { $literal: level },
              secs: { $min: ["$secs", time] },
              // Behind everyone who was just as fast before.
              setAt: {
                $cond: [
                  { $lt: [time, { $ifNull: ["$secs", Infinity] }] },
                  "$$NOW",
                  "$setAt",
                ],
              },
            },
          },
        ],
        { upsert: true },
      ),
    );
    this.sweep(date, () =>
      this.days.deleteMany({ day: { $lt: oldest(date) } }),
    );
  }
  async end() {
    await this.client.close();
  }
}

async function openPostgres(url, timeout, log) {
  const { default: pg } = await import("pg"),
    pool = new pg.Pool({
      connectionString: url,
      max: 3,
      idleTimeoutMillis: 20e3,
      connectionTimeoutMillis: timeout,
      // Not statement_timeout: pooled addresses (Neon's, for one) refuse every
      // connection that asks for it.
      query_timeout: timeout,
      keepAlive: true,
      allowExitOnIdle: true,
    });
  // A database that falls asleep drops its idle connections. Nobody minds, but
  // without a listener it would end the game.
  pool.on("error", () => {});
  try {
    await twice(async () => pool.query(TABLES));
    return new PostgresStore(pool, url, log);
  } catch (e) {
    pool.end().catch(() => {});
    throw e;
  }
}

async function openMongo(url, timeout, log) {
  if (/<[^>]*>/.test(url))
    throw Error("put your own password where the address has <...>");
  const { MongoClient } = await import("mongodb");
  // A client that could not connect stays closed, so each try has its own.
  const attempt = async () => {
    const client = new MongoClient(url, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: timeout,
      connectTimeoutMS: timeout,
      socketTimeoutMS: timeout,
      waitQueueTimeoutMS: timeout,
      // twice() does that, and players do not wait for four tries.
      retryReads: false,
      retryWrites: false,
    });
    // Without a listener, a failure in the background would end the game.
    client.on("error", () => {});
    try {
      const store = new MongoStore(client, url, log);
      await store.days.createIndex({ day: 1, secs: 1, setAt: 1, id: 1 });
      await store.days.createIndex({ id: 1 });
      return store;
    } catch (e) {
      client.close().catch(() => {});
      throw e;
    }
  };
  return attempt().catch(async (e) => {
    // Some home networks refuse the lookup that mongodb+srv needs.
    if (e.syscall === "querySrv" || e.syscall === "queryTxt")
      dns.setServers(["1.1.1.1", "8.8.8.8"]);
    else await sleep(300);
    return attempt();
  });
}

// People paste the address in quotes, or as a whole psql command. And pg checks
// certificates fully in each of these modes, but warns loudly about three.
const bare = (text = "") =>
  text
    .trim()
    .replace(/^psql\s+/, "")
    .replace(/^(["'])(.*)\1$/, "$2");
function address(url) {
  return url.includes("uselibpqcompat=true")
    ? url
    : url.replace(
        /\bsslmode=(prefer|require|verify-ca)\b/,
        "sslmode=verify-full",
      );
}

// Never throws. DATA_DIR is the folder for the file; empty means memory only.
export async function openStore(
  env = process.env,
  { log = console.error, timeout = 8000, wait, most } = {},
) {
  const url = bare(env.MONGODB_URI) || bare(env.DATABASE_URL),
    mongo = /^mongodb(\+srv)?:/.test(url) || !!bare(env.MONGODB_URI);
  if (url)
    try {
      return mongo
        ? await openMongo(url, timeout, log)
        : await openPostgres(address(url), timeout, log);
    } catch (e) {
      log(
        `Profiles: the database cannot be used (${why(e, url)}). They go to a file until the next start.${mongo ? " On Atlas, check the password, and that Network Access lets every address in (0.0.0.0/0)." : ""}`,
      );
    }
  const store = new FileStore({ wait, most, log }),
    dir = env.DATA_DIR ?? "data";
  // Only until the database is back.
  store.standIn = !!url;
  if (dir)
    await store.open(dir).catch((e) => {
      log(
        `Profiles: cannot use the folder ${dir} (${e.code ?? e.message}). They are kept in memory only.`,
      );
    });
  return store;
}
