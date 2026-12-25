import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, client } from "./helpers.js";
let srv;
const open = [];
const join = async () => (open.push(await client(srv.url)), open.at(-1));
before(async () => (srv = await startServer(3391)));
after(() => (open.forEach((s) => s.close()), srv?.stop()));

test("twelve people share one room, race, and a thirteenth is refused", async () => {
  const host = await join(),
    a = await host.ask("enter", { mode: "create", name: "Host", avatar: 1 });
  assert.match(a.lobby.code, /^[A-Z2-9]{5}$/);
  const rest = await Promise.all(Array.from({ length: 11 }, join));
  for (const [i, s] of rest.entries())
    assert.ok(
      (
        await s.ask("enter", {
          mode: "join",
          code: a.lobby.code.toLowerCase(),
          name: "P" + i,
        })
      ).ok,
    );
  assert.match(
    (await (await join()).ask("enter", { mode: "join", code: a.lobby.code }))
      .error,
    /12 players/,
  );
  assert.match((await rest[0].ask("start")).error, /host/);
  assert.match((await rest[0].ask("settings", { map: "sweep" })).error, /host/);
  assert.ok((await host.ask("settings", { map: "logdrive", bots: 5 })).ok);
  const all = [host, ...rest],
    rounds = Promise.all(all.map((s) => s.next("round")));
  assert.ok((await host.ask("start")).ok);
  const infos = await rounds;
  assert.ok(
    infos.every((r) => r.course === "logdrive" && r.seed === infos[0].seed),
  );
  const snap = await rest[4].next("s");
  assert.equal(snap.p.length, 12);
  assert.ok(snap.me && Number.isFinite(snap.me.x));
  // Everyone runs; the server must move them all from their own inputs.
  let tick = snap.t;
  all.forEach((s) =>
    s.on("s", (m) => {
      tick = m.t;
      s.last = m;
      s.emit(
        "in",
        Array.from({ length: 10 }, (_, i) => [m.t + 2 + i, 0, -1, 0]),
      );
    }),
  );
  while (tick < 100) await new Promise((r) => setTimeout(r, 100));
  for (const s of all)
    assert.ok(
      s.last.me.z < -7 || s.last.me.cp > 0 || s.last.me.down > 0,
      `z=${s.last.me.z}`,
    );
  // Late joiners are turned away only while the room is full.
  rest[10].close();
});
test("a dropped player gets the same seat back", async () => {
  const s = await join(),
    r = await s.ask("enter", {
      mode: "solo",
      name: "Ann",
      settings: {
        mode: "single",
        map: "splinter",
        bots: 11,
        difficulty: "easy",
      },
    });
  assert.ok((await s.ask("start")).ok);
  s.close();
  const back = await join(),
    again = await back.ask("enter", {
      mode: "resume",
      code: r.lobby.code,
      token: r.token,
    });
  assert.equal(again.id, r.id);
  assert.equal(again.round.course, "splinter");
  assert.equal(again.lobby.members.length, 12);
  assert.ok((await back.next("s")).me);
  assert.ok(
    (
      await (
        await join()
      ).ask("enter", { mode: "resume", code: r.lobby.code, token: "x" })
    ).error,
  );
});
test("open rooms are listed for everybody, private and full ones are not", async () => {
  const people = [];
  const come = async (d) => {
      const s = await join();
      people.push(s);
      return [s, await s.ask("enter", { name: "P" + people.length, ...d })];
    },
    [host, open] = await come({ mode: "create", isPublic: true }),
    [, closed] = await come({ mode: "create" }),
    [, pair] = await come({
      mode: "create",
      isPublic: true,
      settings: { mode: "duo" },
    }),
    watcher = await join(),
    codes = async () => (await watcher.ask("rooms")).map((r) => r.code),
    find = async (code) =>
      (await watcher.ask("rooms")).find((r) => r.code === code);
  assert.deepEqual(
    [open, closed, pair].map((r) => r.lobby.isPublic),
    [true, false, true],
  );
  assert.equal((await codes()).includes(closed.lobby.code), false);
  const row = await find(open.lobby.code);
  assert.equal(row.players, 1);
  assert.equal(row.most, 12);
  assert.ok(row.host);
  // Two is a full house there.
  assert.ok(await find(pair.lobby.code));
  await come({ mode: "join", code: pair.lobby.code });
  assert.equal(await find(pair.lobby.code), undefined);
  // The host shuts the door again.
  await host.ask("settings", { isPublic: false });
  assert.equal(await find(open.lobby.code), undefined);
  for (const s of [...people, watcher]) s.close();
});
test("quick match fills an open public room, never a private one", async () => {
  const priv = await (
    await join()
  ).ask("enter", { mode: "create", name: "Private" });
  const one = await (await join()).ask("enter", { mode: "quick", name: "One" }),
    two = await (await join()).ask("enter", { mode: "quick", name: "Two" });
  assert.equal(one.lobby.code, two.lobby.code);
  assert.notEqual(one.lobby.code, priv.lobby.code);
});
test("the host seat moves on when the host leaves", async () => {
  const h = await join(),
    r = await h.ask("enter", { mode: "create", name: "H" }),
    g = await join(),
    j = await g.ask("enter", { mode: "join", code: r.lobby.code, name: "G" });
  const moved = g.next("lobby");
  await h.ask("leave");
  assert.equal((await moved).host, j.id);
});
test("garbage input is ignored and names are cleaned", async () => {
  const s = await join();
  for (const bad of [
    null,
    5,
    "x",
    [],
    { mode: "nope" },
    { mode: "join", code: {} },
    { mode: "resume", token: {} },
  ])
    assert.ok((await s.ask("enter", bad)).error);
  const r = await s.ask("enter", {
    mode: "create",
    name: "<b>Zed\u0000</b>" + "x".repeat(50),
    avatar: 9999,
  });
  const m = r.lobby.members[0];
  assert.ok(m.name.length <= 16 && !/[<>\u0000]/.test(m.name) && m.avatar < 15);
  await s.ask("settings", {
    map: "__proto__",
    bots: 1e9,
    difficulty: "x",
    mode: 4,
  });
  await s.ask("start");
  for (const bad of [
    null,
    "x",
    [[NaN]],
    [[1, "a", 2, 3]],
    [[1e9, 1, 1, 1]],
    [null],
    [{}],
  ])
    s.emit("in", bad);
  s.emit("shove", {});
  assert.ok((await s.next("s")).p.length > 0);
  assert.equal((await fetch(srv.url + "/health")).status, 200);
  assert.doesNotMatch(srv.log, /error/i);
});
