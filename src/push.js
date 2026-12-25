// Notifications of friends' invitations while the game is closed. Asked for only
// when somebody wants them, and kept in step with the account of this device.
import { app } from "./app.js";
import { store } from "./ui/kit.js";
import { installed } from "./pwa.js";
const able =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window,
  ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const bytes = (s) =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );
const same = (a, b) =>
  a &&
  a.byteLength === b.length &&
  new Uint8Array(a).every((v, i) => v === b[i]);
const worker = () =>
  Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, no) => setTimeout(no, 6000, Error("no worker"))),
  ]);
export const push = {
  // "on", "off", "denied", "install" (iPhones only tell installed games) or
  // "none".
  get state() {
    if (!able) return ios && !installed ? "install" : "none";
    if (Notification.permission === "denied") return "denied";
    return Notification.permission === "granted" && store("push") === "1"
      ? "on"
      : "off";
  },
  // -> an error to show, or nothing.
  async turnOn() {
    if ((await Notification.requestPermission()) !== "granted")
      return "Your browser did not allow notifications.";
    store("push", "1");
    const error = await this.sync();
    if (error) store("push", "0");
    return error;
  },
  // Tells the server where this device is reached, also after a change of
  // accounts or keys.
  async sync() {
    if (this.state !== "on") return;
    try {
      const { key, error } = await app.net.request("push:key");
      if (error) return error;
      const reg = await worker(),
        mine = bytes(key);
      let to = await reg.pushManager.getSubscription();
      if (to && !same(to.options.applicationServerKey, mine)) {
        await to.unsubscribe();
        to = null;
      }
      to ??= await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: mine,
      });
      const r = await app.net.request("push:on", { to: to.toJSON() });
      return r.error;
    } catch (e) {
      console.warn("push", e.message);
      return "Notifications could not be switched on here.";
    }
  },
  async turnOff() {
    store("push", "0");
    try {
      const to = await (await worker()).pushManager.getSubscription();
      if (!to) return;
      await app.net.request("push:off", { endpoint: to.endpoint });
      await to.unsubscribe();
    } catch {}
  },
};
