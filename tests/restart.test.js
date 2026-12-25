// Every deploy restarts the server. Nobody may lose their room over it.
import test from "node:test";
import assert from "node:assert/strict";
import { client, startServer } from "./helpers.js";

const PORT = 3433;
test("a room survives a restart of the server, with its host and settings", async () => {
  let server = await startServer(PORT),
    [ann, bob] = [await client(server.url), await client(server.url)];
  const a = await ann.ask("enter", {
      mode: "create",
      name: "Ann",
      avatar: 3,
      settings: { map: "gully", bots: 4, difficulty: "hard" },
    }),
    { code } = a.lobby,
    b = await bob.ask("enter", { mode: "join", code, name: "Bob" }),
    { settings } = b.lobby;
  server.stop();
  await new Promise((r) => server.child.once("exit", r));
  server = await startServer(PORT);
  try {
    [ann, bob] = [await client(server.url), await client(server.url)];
    const back = { settings, isPublic: false };
    // The guest happens to be the first one back.
    const b2 = await bob.ask("enter", {
      mode: "resume",
      code,
      token: b.token,
      back: { ...back, name: "Bob", host: false },
    });
    assert.ok(b2.ok && b2.back);
    assert.equal(b2.lobby.code, code);
    assert.equal(b2.lobby.settings.map, "gully");
    assert.equal(b2.lobby.settings.difficulty, "hard");
    const a2 = await ann.ask("enter", {
      mode: "resume",
      code,
      token: a.token,
      back: { ...back, name: "Ann", avatar: 3, host: true },
    });
    assert.equal(a2.lobby.host, a2.id, "the host is the host again");
    assert.equal(a2.lobby.members.length, 2);
    // Only once: nobody else can take the job by saying so.
    const eve = await client(server.url),
      e = await eve.ask("enter", {
        mode: "resume",
        code,
        token: "x",
        back: { ...back, name: "Eve", host: true },
      });
    assert.equal(e.lobby.host, a2.id);
    // The new seats hold like any other.
    const again = await client(server.url),
      r = await again.ask("enter", { mode: "resume", code, token: a2.token });
    assert.ok(r.ok && !r.back);
    for (const bad of [
      { back: null },
      { back: 5 },
      { code: "AB", back },
      { code: "ABCDEFG", back },
      { code: "ZZZZZ", back: { settings: { mode: "trial" } } },
      { code: "ZZZZZ" },
    ]) {
      const s = await client(server.url);
      assert.ok(
        (await s.ask("enter", { mode: "resume", code, token: "x", ...bad }))
          .error,
        JSON.stringify(bad),
      );
      s.close();
    }
    for (const s of [ann, bob, eve, again]) s.close();
  } finally {
    server.stop();
  }
});
