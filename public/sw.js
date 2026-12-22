// Keeps the game's files on the phone, so it opens fast, and opens at all on a
// bad connection or while the server is still waking up. Playing needs the
// server: nothing here touches /socket.io or /health.
const PAGE = "hl-page-1",
  CODE = "hl-code-1",
  GAME = "hl-game-1";
const good = (r) => r && r.status === 200 && r.type === "basic";
const put = async (name, key, res) => {
  try {
    await (await caches.open(name)).put(key, res);
  } catch {} // Storage full: carry on without a copy.
};

async function page() {
  const cache = await caches.open(PAGE),
    old = await cache.match("/");
  const fresh = fetch("/", { cache: "no-cache" }).then(async (r) => {
    if (!good(r)) {
      if (old) throw new Error("server not ready");
      return r;
    }
    const text = await r.clone().text();
    // A new release: its code has new names, so the old copies can go.
    if (old && (await old.clone().text()) !== text) await caches.delete(CODE);
    await put(PAGE, "/", r.clone());
    return r;
  });
  if (!old) return fresh;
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
// Models, sounds and pictures: use the copy now, refresh it for next time.
async function game(event) {
  const req = event.request,
    hit = await caches.match(req, { cacheName: GAME }),
    fresh = fetch(req).then(async (r) => {
      if (good(r)) await put(GAME, req, r.clone());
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
      for (const k of await caches.keys())
        if (k.startsWith("hl-") && ![PAGE, CODE, GAME].includes(k))
          await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const { request } = e,
    url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate") {
    if (url.pathname === "/") e.respondWith(page());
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
        if (good(r)) await put(name, url.href, r);
      }
    })(),
  );
});
