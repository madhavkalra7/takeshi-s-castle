import { createHash, createHmac, randomBytes } from "node:crypto";

// "Sign in with Google", by redirect: it also works where popups do not, as in
// an installed app. A Google player gets a player code like everyone else, only
// theirs is worked out from their Google id and AUTH_SECRET. So it is the same on
// every device, and nothing about their Google account has to be stored.
const AUTH = "https://accounts.google.com/o/oauth2/v2/auth",
  TOKEN = "https://oauth2.googleapis.com/token",
  ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
  random = () => randomBytes(24).toString("base64url"),
  // Out of a settings page, with the quotes and spaces that came along.
  clean = (v = "") => v.trim().replace(/^(["'])(.*)\1$/, "$2");

export function playerCode(secret, sub) {
  return [
    ...createHmac("sha256", secret)
      .update("google:" + sub)
      .digest(),
  ]
    .slice(0, 16)
    .map((b) => ALPHABET[b & 31])
    .join("")
    .match(/.{4}/g)
    .join("-");
}
const cookies = (req) =>
  Object.fromEntries(
    (req.get("cookie") ?? "").split(/;\s*/).map((c) => c.split(/=(.*)/s)),
  );
// The part in the middle. It comes straight from Google over an encrypted
// connection, so its signature needs no second check.
function claims(token) {
  try {
    return Object(
      JSON.parse(Buffer.from(String(token).split(".")[1], "base64url")),
    );
  } catch {
    return {};
  }
}

export function google(
  env = process.env,
  { log = console.error, ask = fetch, now = Date.now } = {},
) {
  const id = clean(env.GOOGLE_CLIENT_ID),
    key = clean(env.GOOGLE_CLIENT_SECRET),
    secret = clean(env.AUTH_SECRET),
    on = !!(id && key && secret.length >= 16);
  if (!on && (id || key))
    log(
      "Google sign-in is off: it needs GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and an AUTH_SECRET of at least 16 characters.",
    );
  const tickets = new Map(); // what someone who just came back may collect, once
  let asking = 0;

  async function identify(code, back, verifier, nonce) {
    if (asking >= 20) throw Error("too many at once");
    asking++;
    try {
      const r = await ask(TOKEN, {
          method: "POST",
          signal: AbortSignal.timeout(8000),
          body: new URLSearchParams({
            code,
            client_id: id,
            client_secret: key,
            redirect_uri: back,
            grant_type: "authorization_code",
            code_verifier: verifier,
          }),
        }),
        d = Object(await r.json().catch(() => null));
      if (!r.ok) throw Error(String(d.error ?? r.status).slice(0, 60));
      const c = claims(d.id_token);
      if (
        !["https://accounts.google.com", "accounts.google.com"].includes(
          c.iss,
        ) ||
        c.aud !== id ||
        c.nonce !== nonce ||
        !(c.exp * 1000 > now() - 60e3) ||
        typeof c.sub !== "string" ||
        !c.sub
      )
        throw Error("unexpected answer");
      return c;
    } finally {
      asking--;
    }
  }

  function routes(app) {
    const https = (req) =>
        req.secure || /^https\b/.test(req.get("x-forwarded-proto") ?? ""),
      // Google only ever returns to addresses on the list of this client id.
      back = (req) =>
        `http${https(req) ? "s" : ""}://${req.get("host")}/auth/google/callback`,
      cookie = (req, res, name, value, seconds) =>
        res.append(
          "Set-Cookie",
          `${name}=${value}; Path=/auth; Max-Age=${seconds}; HttpOnly; SameSite=Lax${https(req) ? "; Secure" : ""}`,
        ),
      home = (res, how) => res.redirect("/?signin=" + how);
    app.use("/auth", (_req, res, next) => {
      res.set({
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      });
      next();
    });
    app.get("/auth/google", (req, res) => {
      if (!on) return home(res, "off");
      const [state, verifier, nonce] = [
        random(),
        random() + random(),
        random(),
      ];
      cookie(req, res, "hl_signin", [state, verifier, nonce].join("."), 600);
      res.redirect(
        `${AUTH}?${new URLSearchParams({
          client_id: id,
          redirect_uri: back(req),
          response_type: "code",
          scope: "openid email",
          state,
          nonce,
          code_challenge: createHash("sha256")
            .update(verifier)
            .digest("base64url"),
          code_challenge_method: "S256",
          prompt: "select_account",
        })}`,
      );
    });
    app.get("/auth/google/callback", async (req, res) => {
      const [state, verifier, nonce] = (cookies(req).hl_signin ?? "").split(
          ".",
        ),
        { code, error } = req.query;
      cookie(req, res, "hl_signin", "", 0);
      if (!on) return home(res, "off");
      // Only for the browser that set out from here.
      if (!nonce || req.query.state !== state) return home(res, "failed");
      if (error || typeof code !== "string")
        return home(res, error === "access_denied" ? "cancelled" : "failed");
      try {
        const { sub, email } = await identify(code, back(req), verifier, nonce),
          ticket = random();
        for (const [k, t] of tickets) if (t.until < now()) tickets.delete(k);
        tickets.set(ticket, {
          until: now() + 120e3,
          key: playerCode(secret, sub),
          email: typeof email === "string" ? email.slice(0, 120) : "",
        });
        cookie(req, res, "hl_ticket", ticket, 120);
        home(res, "done");
      } catch (e) {
        log(`Google sign-in failed: ${e.message}`);
        home(res, "failed");
      }
    });
    // The page collects the code itself, so that it is never part of an address.
    app.post("/auth/claim", (req, res) => {
      const { hl_ticket } = cookies(req),
        t = tickets.get(hl_ticket);
      tickets.delete(hl_ticket);
      cookie(req, res, "hl_ticket", "", 0);
      if (!t || t.until < now()) return res.status(410).json({ error: "late" });
      res.json({ key: t.key, email: t.email });
    });
  }
  return { on, routes };
}
