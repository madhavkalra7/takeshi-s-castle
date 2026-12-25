// The installable side of the built game: install checks, opening without a
// connection, updates, full screen and rotation. Needs `npm run build` first.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { startServer } from "./helpers.js";

const PORT = 3418,
  // Service workers need a secure origin; localhost counts as one.
  url = `http://localhost:${PORT}/`;
let server = await startServer(PORT),
  browser;
const phone = {
  viewport: { width: 740, height: 360 },
  hasTouch: true,
  isMobile: true,
};
const open = async (options, path = "") => {
  const context = await browser.newContext({ ...phone, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  await page.addInitScript(() => {
    localStorage.setItem("hl-quality", "low");
    sessionStorage.setItem("hl-film", "1"); // straight to the menu
  });
  await page.goto(url + path);
  return page;
};
const home = (page) =>
  page.waitForFunction(
    () =>
      window.__hl?.screen === "home" &&
      document.querySelector("#cover").className === "off",
  );
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL,
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  const page = await open();
  await home(page);

  // Installable, with every icon the manifest promises.
  const cdp = await page.context().newCDPSession(page);
  const { installabilityErrors } = await cdp.send(
    "Page.getInstallabilityErrors",
  );
  assert.deepEqual(
    installabilityErrors.filter((e) => e.errorId !== "in-incognito"),
    [],
  );
  const manifest = await (await fetch(url + "manifest.webmanifest")).json();
  for (const i of [...manifest.icons, ...manifest.screenshots]) {
    const size = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return `${img.naturalWidth}x${img.naturalHeight}`;
    }, i.src);
    assert.equal(size, i.sizes, i.src);
  }

  // Full screen covers the display, survives a tap-away and leaves cleanly.
  await page.tap("nav .fill");
  await page.waitForFunction(() => document.fullscreenElement);
  await page.waitForFunction(() =>
    /Exit/.test(document.querySelector("nav .fill").textContent),
  );
  const fits = () =>
    page.waitForFunction(() => {
      const c = document.querySelector("#view"),
        b = c.getBoundingClientRect(),
        r = __hl.renderer.getPixelRatio();
      return (
        b.left === 0 &&
        b.top === 0 &&
        b.width === innerWidth &&
        b.height === innerHeight &&
        Math.abs(c.width - innerWidth * r) < 2 &&
        Math.abs(c.height - innerHeight * r) < 2 &&
        Math.abs(__hl.camera.aspect - innerWidth / innerHeight) < 0.01
      );
    });
  await fits();
  await page.tap("nav .fill");
  await page.waitForFunction(() => !document.fullscreenElement);
  await page.tap("#name");
  assert.equal(await page.evaluate(() => !!document.fullscreenElement), false);
  for (const [width, height] of [
    [360, 740],
    [740, 360],
  ]) {
    await page.setViewportSize({ width, height });
    await fits();
  }
  // Reloading (as a graphics change does) returns to full screen on a tap.
  await page.tap("nav .fill");
  await page.waitForFunction(() => document.fullscreenElement);
  await page.reload();
  await home(page);
  await page.tap("#next");
  await page.waitForFunction(() => document.fullscreenElement);

  // An invitation for a closed game shows up, and opens the room when tapped.
  await page
    .context()
    .grantPermissions(["notifications"], { origin: url.slice(0, -1) });
  const workers = await page.context().newCDPSession(page),
    found = new Promise((ok) =>
      workers.on("ServiceWorker.workerRegistrationUpdated", (e) => {
        if (e.registrations[0]) ok(e.registrations[0].registrationId);
      }),
    );
  await workers.send("ServiceWorker.enable");
  await workers.send("ServiceWorker.deliverPushMessage", {
    origin: url.slice(0, -1),
    registrationId: await found,
    data: JSON.stringify({ title: "Asha invites you", url: "/?room=ABCDE" }),
  });
  const shown = async () =>
    page.evaluate(async () => {
      const r = await navigator.serviceWorker.ready;
      return (await r.getNotifications()).map((n) => [n.title, n.data.url]);
    });
  for (let i = 0; i < 40 && !(await shown()).length; i++)
    await page.waitForTimeout(100);
  assert.deepEqual(await shown(), [["Asha invites you", "/?room=ABCDE"]]);

  // With the server gone the game still opens from the phone's own copy.
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.reload();
  await home(page);
  // What the phone has already is not fetched a second time.
  const again = [],
    listen = (r) =>
      r.serviceWorker() &&
      /\/game\/.*\?v=/.test(r.url()) &&
      again.push(r.url());
  page.context().on("request", listen);
  await page.reload();
  await home(page);
  page.context().off("request", listen);
  assert.deepEqual(again, []);
  server.stop();
  await new Promise((r) => server.child.once("exit", r));
  await page.reload();
  await home(page);
  await page.waitForSelector("body.offline", { state: "attached" });
  // Once it is back, the open page reconnects and can play.
  server = await startServer(PORT);
  await page.waitForSelector("body:not(.offline)");
  await page.tap("#solo");
  await page.tap("#modal [data-map=splinter]");
  await page.waitForFunction(() => __hl.screen === "play" && __hl.net.me);
  await page.context().close();

  // iPhone has no install prompt, so the button explains the steps.
  const iphone = await open({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  await home(iphone);
  await iphone.tap("nav .install");
  assert.match(await iphone.textContent("#modal"), /Add to Home Screen/);
  console.log("pwa test passed");
} finally {
  await browser?.close();
  server.stop();
}
