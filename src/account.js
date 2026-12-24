import { app } from "./app.js";
import { store, toast } from "./ui/kit.js";
import { AVATARS } from "./people.js";
import { PLAIN } from "../shared/catalog.js";
// The player's account is a random code that lives on this device. The server
// keeps coins and outfits under it and only ever stores the code's hash.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const dashed = (s) => s.match(/.{4}/g).join("-");
const fresh = () =>
  dashed(
    Array.from(
      crypto.getRandomValues(new Uint8Array(16)),
      (v) => ALPHABET[v & 31],
    ).join(""),
  );
// Forgives lower case, spaces and missing dashes; null when it cannot be one.
export function tidy(text) {
  const s = String(text ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return s.length === 16 && [...s].every((c) => ALPHABET.includes(c))
    ? dashed(s)
    : null;
}
const saved = () => {
  try {
    return JSON.parse(store("profile"));
  } catch {
    return null;
  }
};
let code = tidy(store("key"));
if (!code) store("key", (code = fresh()));
// Back from Google? The address says how it went; it goes back to what it was,
// for it may hold an invitation.
let back = new URLSearchParams(location.search).get("signin"),
  arriving = null;
if (back)
  history.replaceState(
    {},
    "",
    location.pathname + (sessionStorage.getItem("hl-from") ?? ""),
  );
sessionStorage.removeItem("hl-from");
const TROUBLE = {
  cancelled: "You are not signed in. You can keep playing as a guest.",
  off: "Google sign-in is not set up on this server.",
  failed: "Signing in with Google did not work. Please try again.",
};
// Guests who left something on this device when somebody signed in.
function guests(list) {
  if (list) return store("guests", JSON.stringify(list.slice(-9)));
  try {
    return [JSON.parse(store("guests")) ?? []].flat();
  } catch {
    return [];
  }
}
// Another tab signed in or out: two accounts on one device would lose coins.
addEventListener("storage", (e) => {
  if (e.key !== "hl-key" || !e.newValue) return;
  const follow = () => {
    if (store("key") === code) return;
    if (app.screen === "home") location.reload();
    else setTimeout(follow, 1000);
  };
  follow();
});
const about = () => ({ name: store("name") || "Player", avatar: app.avatar });

export const account = {
  // The last known state, so that coins show before the server answers.
  profile: saved(),
  durable: true,
  ready: false,
  // Does the server know Google?
  google: false,
  change: () => {},
  // Someone else plays on this device from now on.
  swapped: () => {},
  // Their address, when they are signed in with Google (or just "yes").
  get signedIn() {
    return store("google");
  },
  get code() {
    return code;
  },
  get look() {
    return account.profile?.look || PLAIN;
  },
  set(profile) {
    if (!profile) return;
    account.profile = profile;
    store("profile", JSON.stringify(profile));
    account.change();
  },
  take(r) {
    account.durable = r.durable !== false;
    account.google = !!r.google;
    account.ready = true;
    account.set(r.profile);
  },
  // Opens the account on the server. Runs on every (re)connection.
  async hello() {
    if (await account.arrive()) return {};
    const r = await app.net.request("hello", {
      key: code,
      ...about(),
      copy: account.profile,
    });
    if (!r.error) account.take(r);
    return r;
  },
  signIn() {
    // Someone did already, in another tab.
    if (store("google")) return location.reload();
    sessionStorage.setItem("hl-from", location.search);
    location.href = "/auth/google";
  },
  // The second half of signing in. -> true when it opened the account
  async arrive() {
    if (back) {
      const how = back;
      back = null;
      if (how === "done")
        arriving = await fetch("/auth/claim", { method: "POST" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
      if (!arriving) toast(TROUBLE[how] ?? TROUBLE.failed);
    }
    if (!arriving) return false;
    const { key, email } = arriving,
      // Only a guest brings something along, never another Google player.
      guest = !store("google") && key !== code,
      before = { code, profile: account.profile },
      r = await app.net.request(
        "hello",
        {
          key,
          ...about(),
          google: true,
          ...(guest && { move: code, guest: account.profile }),
        },
        20000,
      );
    if (r.error) {
      // Offline: once more on the next connection.
      if (app.net.socket.connected) {
        arriving = null;
        toast(r.error);
      }
      return false;
    }
    arriving = null;
    // What stays behind, or might still, is there again after signing out.
    if (guest && (r.left || r.pending)) guests([...guests(), before]);
    store("google", email || "yes");
    store("key", (code = key));
    become(r);
    toast(
      r.left
        ? `Welcome back, ${r.profile.name}. Your guest progress stays on this device.`
        : r.moved
          ? "Signed in. Your coins and outfits came along."
          : `Signed in. Welcome, ${r.profile.name}.`,
    );
    return true;
  },
  // Back to playing as a guest; the account stays with Google.
  async signOut() {
    const all = guests(),
      last = all.pop();
    guests(all);
    restart(last);
    const r = await account.hello();
    if (last && r.profile) become(r);
    else account.swapped();
  },
  // Switches this device to the account behind another code.
  async use(text) {
    const next = tidy(text);
    if (!next) return { error: "A player code has 16 letters and digits." };
    if (next === code) return { error: "That is already your code." };
    const r = await app.net.request("hello", {
      key: next,
      ...about(),
      only: true,
    });
    if (r.error) return r;
    store("key", (code = next));
    localStorage.removeItem("hl-google");
    become(r);
    return {};
  },
  async forget() {
    // The server tries twice on a slow database before it gives up.
    const r = await app.net.request("forget", {}, 20000);
    if (r.error) return r;
    restart();
    await account.hello();
    return {};
  },
};
// This device becomes that player: the name and the contestant come along.
function become(r) {
  const { name, avatar } = r.profile;
  if (name !== "Player") store("name", name);
  if (AVATARS[avatar]) store("avatar", (app.avatar = avatar));
  account.take(r);
  account.swapped();
}
// A guest again: the one from before signing in, or a new one.
function restart(guest) {
  for (const k of ["profile", "google"]) localStorage.removeItem("hl-" + k);
  account.profile = null;
  store("key", (code = tidy(guest?.code) ?? fresh()));
  if (guest?.profile) account.set(guest.profile);
}
