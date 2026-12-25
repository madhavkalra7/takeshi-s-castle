import { createHash } from "node:crypto";
import * as webpush from "web-push";

// Notifications on phones that are not playing right now. A device signs up with
// an address at its browser's push service; those addresses are kept under the
// public code of their owner. Without keys in the environment the server makes a
// pair and keeps it in the store.
const HOSTS =
    /^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*notify\.windows\.com)$/,
  DEVICES = 4,
  PAUSE = 60e3, // between two from the same person to the same person
  HOURLY = 12;
export function cleanSubscription(raw) {
  try {
    const url = new URL(raw.endpoint),
      { p256dh, auth } = raw.keys,
      key = (v, min, max) =>
        typeof v === "string" &&
        v.length >= min &&
        v.length <= max &&
        /^[\w-]+=*$/.test(v);
    // The server calls this address: only the real services, never any other.
    if (
      url.protocol !== "https:" ||
      url.port ||
      !HOSTS.test(url.hostname) ||
      url.href.length > 1000 ||
      !key(p256dh, 80, 100) ||
      !key(auth, 16, 40)
    )
      return null;
    return { endpoint: url.href, keys: { p256dh, auth } };
  } catch {
    return null;
  }
}
export class Push {
  constructor(social, { send, now = Date.now, env = process.env } = {}) {
    this.social = social;
    this.now = now;
    this.env = env;
    this.sent = new Map(); // "from>to" -> when; "to" -> [when]
    this.send = send ?? ((...a) => webpush.sendNotification(...a));
  }
  keys() {
    return (this.pair ??= this.open().catch((e) => {
      this.pair = null;
      throw e;
    }));
  }
  async open() {
    const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } =
      this.env;
    if (publicKey && privateKey) return { publicKey, privateKey };
    const kept = await this.social.note("push:keys");
    if (kept) return kept;
    const pair = webpush.generateVAPIDKeys();
    await this.social.keep("push:keys", pair);
    return pair;
  }
  async key() {
    return (await this.keys()).publicKey;
  }
  async reaches(tag) {
    return !!(await this.social.note("push:" + tag))?.length;
  }
  async on(tag, raw) {
    const s = cleanSubscription(raw);
    if (!tag || !s) return { error: "This browser cannot be reached." };
    const list = (await this.social.note("push:" + tag)) ?? [],
      next = [...list.filter((x) => x.endpoint !== s.endpoint), s].slice(
        -DEVICES,
      );
    // One device, one account: the one before hears nothing here any more.
    const device =
        "device:" + createHash("sha256").update(s.endpoint).digest("hex"),
      before = await this.social.note(device);
    if (before?.tag !== tag) {
      if (before) await this.off(before.tag, s.endpoint);
      await this.social.keep(device, { tag });
    }
    if (JSON.stringify(next) !== JSON.stringify(list))
      await this.social.keep("push:" + tag, next);
    return { ok: true };
  }
  async off(tag, endpoint) {
    const list = await this.social.note("push:" + tag);
    if (!list?.length) return { ok: true };
    const next = list.filter((x) => endpoint && x.endpoint !== endpoint);
    await (next.length
      ? this.social.keep("push:" + tag, next)
      : this.social.drop("push:" + tag));
    return { ok: true };
  }
  // -> was anything sent? Never throws.
  async tell(tag, from, { title, body, url = "/", about = "headlong" }) {
    try {
      const now = this.now(),
        pair = `${from}>${tag}>${about}`,
        lately = (this.sent.get(tag) ?? []).filter((t) => now - t < 3600e3);
      if (now - (this.sent.get(pair) ?? -PAUSE) < PAUSE) return false;
      if (lately.length >= HOURLY) return false;
      const list = await this.social.note("push:" + tag);
      if (!list?.length) return false;
      if (this.sent.size > 5000) this.sent.clear();
      this.sent.set(pair, now);
      this.sent.set(tag, [...lately, now]);
      const { publicKey, privateKey } = await this.keys(),
        options = {
          TTL: 600,
          urgency: "high",
          timeout: 8000,
          vapidDetails: {
            subject:
              this.env.VAPID_SUBJECT ||
              "https://github.com/madhavkalra7/takeshi-s-castle",
            publicKey,
            privateKey,
          },
        },
        text = JSON.stringify({ title, body, url, tag: about }),
        done = await Promise.all(
          list.map((s) =>
            this.send(s, text, options).then(
              () => true,
              async (e) => {
                // That device has signed off.
                if ([403, 404, 410].includes(e.statusCode))
                  await this.off(tag, s.endpoint).catch(() => {});
                else console.error("push", e.statusCode ?? e.message);
                return false;
              },
            ),
          ),
        );
      return done.includes(true);
    } catch (e) {
      console.error("push", e.message);
      return false;
    }
  }
}
