// A new release reaches everybody on its own. Whenever the server answers, its
// page is compared with the one that is open; if another one is out there, the
// game starts again with it, but never in the middle of something.
const ASSET = /\/assets\/[^"']+\.(?:js|css)/g;
let waiting = null;
export async function lookForUpdate(idle) {
  if (!import.meta.env.PROD || waiting) return;
  try {
    // A plain fetch goes past the worker's copy.
    const r = await fetch("/", { cache: "no-store" });
    if (r.status !== 200) return;
    const text = await r.clone().text(),
      names = [...new Set(text.match(ASSET) || [])];
    // Hosts that wake up answer with a page of their own.
    if (!names.length) return;
    const key = names.join();
    if (
      names.every((n) =>
        document.querySelector(`script[src="${n}"], link[href="${n}"]`),
      ) ||
      // Once is enough: never go round in circles.
      sessionStorage.getItem("hl-update") === key
    )
      return;
    if (window.caches)
      for (const k of await caches.keys())
        if (k.startsWith("hl-page-"))
          await (await caches.open(k)).put("/", r.clone());
    const go = () => {
      if (!idle()) return;
      clearInterval(waiting);
      sessionStorage.setItem("hl-update", key);
      location.reload();
    };
    waiting = setInterval(go, 3000);
    go();
  } catch {} // No matter: the next connection asks again.
}
