// Keeps the game's files on the phone, so it opens fast, and opens at all on a
// bad connection or while the server is still waking up. Playing needs the
// server: nothing here touches /socket.io or /health.
const PAGE = "hl-page-2",
  CODE = "hl-code-1",
  GAME = "hl-game-3";
// Hosts that are waking up may answer with a page of their own.
const ours = (text) => text.includes("/assets/");
const good = (r) => r && r.status === 200 && r.type === "basic";
const put = async (name, key, res) => {
  try {
    await (await caches.open(name)).put(key, res);
  } catch {} // Storage full: carry on without a copy.
};

async function page(event) {
  const cache = await caches.open(PAGE),
    old = await cache.match("/");
  const fresh = fetch("/", { cache: "no-cache" }).then(async (r) => {
    if (!good(r)) {
      if (old) throw new Error("server not ready");
      return r;
    }
    const text = await r.clone().text();
    if (!ours(text)) {
      if (old) throw new Error("server not ready");
      return r;
    }
    // A new release: its code has new names, so the old copies can go.
    if (old && (await old.clone().text()) !== text) await caches.delete(CODE);
    await put(PAGE, "/", r.clone());
    return r;
  });
  if (!old) return fresh;
  // Goes on after the old page was shown, or the new one would never arrive.
  event.waitUntil(fresh.catch(() => {}));
  const late = new Promise((ok) => setTimeout(ok, 4000, old.clone()));
  return Promise.race([fresh.catch(() => old.clone()), late]);
}
// Names under /assets/ change with their content, so a copy never goes stale.
async function code(req) {
  const hit = await caches.match(req, { cacheName: CODE });
  if (hit) return hit;
  const r = await fetch(req);
  if (good(r)) await put(CODE, req, r.clone());
  return r;
}
// A file of the game under a new fingerprint replaces the copy it had before.
async function keep(req, res) {
  const cache = await caches.open(GAME).catch(() => null);
  for (const old of (await cache?.keys(req, { ignoreSearch: true })) || [])
    if (old.url !== (req.url || req)) await cache.delete(old);
  await put(GAME, req, res);
}
// Models, sounds and pictures carry a fingerprint in their address, so a copy
// is right for good. One without is used now and refreshed for next time.
async function game(event) {
  const req = event.request,
    hit = await caches.match(req, { cacheName: GAME });
  if (hit && new URL(req.url).searchParams.has("v")) return hit;
  const fresh = fetch(req).then(async (r) => {
    if (good(r)) await keep(req, r.clone());
    return r;
  });
  if (!hit) return fresh;
  event.waitUntil(fresh.catch(() => {}));
  return hit;
}

self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const r = await fetch("/", { cache: "no-cache" });
      if (!good(r)) throw new Error("server not ready");
      const text = await r.clone().text();
      if (!ours(text)) throw new Error("server not ready");
      await put(PAGE, "/", r);
      await (
        await caches.open(CODE)
      ).addAll([...new Set(text.match(/\/assets\/[^"']+/g) || [])]);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      let stale = false;
      for (const k of await caches.keys())
        if (k.startsWith("hl-") && ![PAGE, CODE, GAME].includes(k)) {
          stale ||= k.startsWith("hl-page-");
          await caches.delete(k);
        }
      await self.clients.claim();
      // Pages from before src/update.js cannot renew themselves.
      if (stale)
        for (const c of await self.clients.matchAll({ type: "window" }))
          c.navigate(c.url).catch(() => {});
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const { request } = e,
    url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate") {
    if (url.pathname === "/") e.respondWith(page(e));
  } else if (request.headers.has("range")) return;
  else if (url.pathname.startsWith("/assets/")) e.respondWith(code(request));
  else if (url.pathname.startsWith("/game/")) e.respondWith(game(e));
});
self.addEventListener("message", (e) => {
  if (!Array.isArray(e.data)) return;
  e.waitUntil(
    (async () => {
      for (const u of e.data) {
        const url = new URL(u, location.origin);
        if (url.origin !== location.origin) continue;
        const name = url.pathname.startsWith("/assets/")
          ? CODE
          : url.pathname.startsWith("/game/")
            ? GAME
            : null;
        if (!name || (await caches.match(url.href, { cacheName: name })))
          continue;
        const r = await fetch(url.href).catch(() => null);
        if (good(r))
          await (name === GAME ? keep(url.href, r) : put(name, url.href, r));
      }
    })(),
  );
});
// An invitation from a friend while the game is closed.
self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data.json();
  } catch {}
  e.waitUntil(
    self.registration.showNotification(d.title || "HEADLONG", {
      body: d.body || "",
      icon: "/icons/192.png",
      badge: "/icons/192.png",
      tag: d.tag,
      renotify: !!d.tag,
      data: { url: d.url || "/" },
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  // Only ever a page of this game.
  const url = new URL(e.notification.data?.url || "/", location.origin);
  if (url.origin !== location.origin) return;
  e.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const c of open)
        try {
          await c.focus();
          return await c.navigate(url.href);
        } catch {}
      return self.clients.openWindow(url.href);
    })(),
  );
});
