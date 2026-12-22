// Installing, full screen and keeping the display awake on phones.
const root = document.documentElement,
  touch = matchMedia("(pointer: coarse)").matches,
  ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
// Read once at launch: page full screen would also match these later.
export const installed =
  navigator.standalone === true ||
  matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
const saved = {
  get on() {
    return sessionStorage.getItem("hl-full") === "1";
  },
  set on(v) {
    if (v) sessionStorage.setItem("hl-full", "1");
    else sessionStorage.removeItem("hl-full");
  },
};
const request = root.requestFullscreen || root.webkitRequestFullscreen,
  current = () =>
    document.fullscreenElement || document.webkitFullscreenElement || null;

let prompt = null,
  refresh = () => {};
export const pwa = {
  // iPhone Safari has no page full screen; the installed app has no bars.
  get canFill() {
    return (
      touch &&
      !installed &&
      !!request &&
      !!(document.fullscreenEnabled || document.webkitFullscreenEnabled)
    );
  },
  get full() {
    return !!current();
  },
  get canInstall() {
    return !installed && (!!prompt || (ios && touch));
  },
  // Called whenever a button should appear, vanish or change its label.
  onChange(fn) {
    refresh = fn;
  },
  async toggleFull() {
    if (current()) {
      saved.on = false;
      return (document.exitFullscreen || document.webkitExitFullscreen).call(
        document,
      );
    }
    await enter();
  },
  // Returns false when the browser needs the steps done by hand (iPhone).
  async install() {
    if (!prompt) return false;
    const p = prompt;
    prompt = null;
    p.prompt();
    await p.userChoice;
    refresh();
    return true;
  },
  awake(on) {
    wantAwake = on;
    hold();
  },
};
async function enter() {
  try {
    await request.call(root, { navigationUI: "hide" });
    saved.on = true;
    // Turns the picture sideways even when the phone's rotation lock is on.
    await window.screen.orientation?.lock?.("landscape");
  } catch {}
}
for (const e of ["fullscreenchange", "webkitfullscreenchange"])
  document.addEventListener(e, () => {
    // Left on purpose (back gesture), not by switching apps or reloading.
    if (!current() && !document.hidden) saved.on = false;
    refresh();
  });
// A reload or an app switch drops full screen; the next tap restores it.
addEventListener(
  "pointerup",
  (e) => {
    if (saved.on && !current() && pwa.canFill && !e.target.closest?.(".fill"))
      enter();
  },
  true,
);

addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  prompt = e;
  refresh();
});
addEventListener("appinstalled", () => {
  prompt = null;
  refresh();
});

// Steering with a held thumb does not always count as activity.
let wantAwake = false,
  lock = null;
async function hold() {
  try {
    if (wantAwake && !lock && !document.hidden) {
      const l = await navigator.wakeLock?.request("screen");
      if (!l) return;
      lock = l;
      l.addEventListener("release", () => (lock = null));
      if (!wantAwake) l.release();
    } else if (!wantAwake) await lock?.release();
  } catch {}
}
document.addEventListener("visibilitychange", hold);

if (import.meta.env.PROD && "serviceWorker" in navigator)
  addEventListener("load", async () => {
    try {
      await navigator.serviceWorker.register("/sw.js");
      const ready = await navigator.serviceWorker.ready;
      // The first visit loaded these before the worker existed.
      setTimeout(
        () =>
          ready.active?.postMessage(
            performance.getEntriesByType("resource").map((r) => r.name),
          ),
        15000,
      );
    } catch {}
  });
