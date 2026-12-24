import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import express from "express";
import { google, playerCode } from "../server/google.js";

const ENV = {
  GOOGLE_CLIENT_ID: ' "me.apps.googleusercontent.com" ',
  GOOGLE_CLIENT_SECRET: "s3cret",
  AUTH_SECRET: "a long enough secret",
};
const ID = "me.apps.googleusercontent.com";
// The routes on a server of their own, with a Google that answers `reply`.
async function site(t, env = ENV) {
  const asked = [],
    logs = [],
    s = { asked, logs, time: Date.now(), claims: {}, reply: null };
  const app = express(),
    http = createServer(app);
  s.signin = google(env, {
    log: (l) => logs.push(l),
    now: () => s.time,
    ask: async (url, { body }) => {
      asked.push([url, Object.fromEntries(body)]);
      if (s.reply) return s.reply();
      const c = {
        iss: "https://accounts.google.com",
        aud: ID,
        sub: "1234",
        email: "ann@example.com",
        exp: s.time / 1000 + 3600,
        nonce: s.nonce,
        ...s.claims,
      };
      return Response.json({
        id_token: `x.${Buffer.from(JSON.stringify(c)).toString("base64url")}.y`,
      });
    },
  });
  s.signin.routes(app);
  await new Promise((r) => http.listen(0, "127.0.0.1", r));
  t.after(() => http.close());
  const base = `http://127.0.0.1:${http.address().port}`;
  s.get = (path, cookie = "", more) =>
    fetch(base + path, {
      redirect: "manual",
      ...more,
      headers: { cookie, ...more?.headers },
    });
  s.start = async (headers) => {
    const r = await s.get("/auth/google", "", { headers }),
      to = new URL(r.headers.get("location")),
      q = Object.fromEntries(to.searchParams);
    s.nonce = q.nonce;
    return { to, q, raw: jar(r), cookie: jar(r).split(";")[0] };
  };
  s.finish = async () => {
    const { q, cookie } = await s.start();
    return s.get(`/auth/google/callback?state=${q.state}&code=abc`, cookie);
  };
  return s;
}
const jar = (r, name = "hl_signin") =>
  r.headers.getSetCookie().find((c) => c.startsWith(name + "=")) ?? "";
const went = (r) => [r.status, r.headers.get("location")];

test("google: there and back gives the player code, once", async (t) => {
  const s = await site(t),
    { to, q, raw, cookie } = await s.start({ "x-forwarded-proto": "https" });
  assert.equal(
    to.origin + to.pathname,
    "https://accounts.google.com/o/oauth2/v2/auth",
  );
  assert.equal(q.client_id, ID);
  assert.match(q.redirect_uri, /^https:\/\/.*\/auth\/google\/callback$/);
  assert.equal(q.scope, "openid email");
  assert.match(raw, /HttpOnly; SameSite=Lax; Secure/);
  const back = await s.get(
    `/auth/google/callback?state=${q.state}&code=abc`,
    cookie,
    { headers: { "x-forwarded-proto": "https" } },
  );
  assert.deepEqual(went(back), [302, "/?signin=done"]);
  const [[url, sent]] = s.asked;
  assert.equal(url, "https://oauth2.googleapis.com/token");
  assert.equal(sent.client_secret, "s3cret");
  assert.equal(sent.redirect_uri, q.redirect_uri);
  assert.equal(
    createHash("sha256").update(sent.code_verifier).digest("base64url"),
    q.code_challenge,
  );
  const ticket = jar(back, "hl_ticket").split(";")[0],
    claim = () => s.get("/auth/claim", ticket, { method: "POST" }),
    r = await claim();
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.deepEqual(await r.json(), {
    key: playerCode(ENV.AUTH_SECRET, "1234"),
    email: "ann@example.com",
  });
  assert.equal((await claim()).status, 410);
  assert.deepEqual(s.logs, []);
});
test("google: codes are stable, and look like any other", () => {
  const a = playerCode("one secret of many", "1");
  assert.match(a, /^([A-HJ-NP-Z2-9]{4}-){3}[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(a, playerCode("one secret of many", "1"));
  assert.notEqual(a, playerCode("one secret of many", "2"));
  assert.notEqual(a, playerCode("another secret here", "1"));
});
test("google: only the browser that set out can come back", async (t) => {
  const s = await site(t),
    { q, cookie } = await s.start();
  for (const [query, c] of [
    [`state=${q.state}&code=abc`, ""],
    [`state=${q.state}x&code=abc`, cookie],
    ["state=&code=abc", "hl_signin="],
    ["code=abc", "hl_signin=undefined"],
    [`state=${q.state}`, cookie],
    [`state=${q.state}&code=a&code=b`, cookie],
  ])
    assert.deepEqual(
      went(await s.get("/auth/google/callback?" + query, c)),
      [302, "/?signin=failed"],
      query,
    );
  assert.deepEqual(
    went(
      await s.get(
        `/auth/google/callback?state=${q.state}&error=access_denied`,
        cookie,
      ),
    ),
    [302, "/?signin=cancelled"],
  );
  assert.equal(s.asked.length, 0);
  assert.equal(
    (await s.get("/auth/claim", "", { method: "POST" })).status,
    410,
  );
});
test("google: an answer for someone else is not believed", async (t) => {
  const s = await site(t);
  for (const claims of [
    { aud: "other" },
    { iss: "https://evil.example" },
    { nonce: "old" },
    { exp: s.time / 1000 - 3600 },
    { exp: undefined },
    { sub: "" },
    { sub: { $ne: 1 } },
  ]) {
    s.claims = claims;
    assert.deepEqual(went(await s.finish()), [302, "/?signin=failed"]);
  }
  for (const reply of [
    () => Response.json({ error: "invalid_client" }, { status: 401 }),
    () => new Response("<html>", { status: 200 }),
    () => {
      throw Error("no network");
    },
  ]) {
    s.reply = reply;
    assert.deepEqual(went(await s.finish()), [302, "/?signin=failed"]);
  }
  assert.match(s.logs.join("\n"), /invalid_client/);
  assert.doesNotMatch(s.logs.join("\n"), /s3cret/);
});
test("google: a ticket that waited too long is gone", async (t) => {
  const s = await site(t),
    ticket = jar(await s.finish(), "hl_ticket").split(";")[0];
  s.time += 121e3;
  const r = await s.get("/auth/claim", ticket, { method: "POST" });
  assert.equal(r.status, 410);
});
test("google: without all three settings it is off", async (t) => {
  for (const [env, complaints] of [
    [{}, 0],
    [{ AUTH_SECRET: ENV.AUTH_SECRET }, 0],
    [{ ...ENV, AUTH_SECRET: "short" }, 1],
    [{ ...ENV, GOOGLE_CLIENT_SECRET: "" }, 1],
  ]) {
    const s = await site(t, env);
    assert.equal(s.signin.on, false);
    assert.equal(s.logs.length, complaints);
    assert.deepEqual(went(await s.get("/auth/google")), [302, "/?signin=off"]);
  }
});
