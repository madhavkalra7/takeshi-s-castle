// Plays the built game in a real browser: two players in one room, then a
// solo round on a phone-sized screen. Needs `npm run build` first.
// Set BROWSER_CHANNEL=chrome to use an installed Chrome.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { startServer } from "./helpers.js";

// Three browsers on one busy processor: the race must not be over before all of
// them have seen it.
process.env.LAST_CALL_SECONDS = 100;
const server = await startServer(3417),
  url = server.url + "/";
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL,
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  const problems = [];
  const open = async (name, options, path = "") => {
    const page = await (await browser.newContext(options)).newPage();
    page.setDefaultTimeout(120000);
    page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
    page.on(
      "response",
      (r) =>
        r.status() >= 400 && problems.push(`${name}: ${r.status()} ${r.url()}`),
    );
    await page.addInitScript(
      (n) => (
        localStorage.setItem("hl-name", n),
        localStorage.setItem("hl-quality", "low"),
        sessionStorage.setItem("hl-film", "1") // straight to the menu
      ),
      name,
    );
    await page.goto(url + path);
    return page;
  };
  const on = (page, screen) =>
    // The menu can only be used once the title is out of the way.
    page.waitForFunction(
      (s) =>
        window.__hl?.screen === s &&
        (s !== "home" || document.querySelector("#cover").className === "off"),
      screen,
    );
  const small = { viewport: { width: 480, height: 270 } };

  const host = await open("Host", small);
  await on(host, "home");
  await host.click("#create");
  await on(host, "lobby");
  const code = (await host.textContent("#copy")).match(/[A-Z0-9]{5}$/)[0];
  const guest = await open("Guest", small);
  await on(guest, "home");
  await guest.fill("#code", code);
  await guest.click("#join button");
  await on(guest, "lobby");
  await host.click("#start");
  await Promise.all([on(host, "play"), on(guest, "play")]);
  await host.waitForFunction(() => __hl.net.serverTick > 30);
  const z = () => host.evaluate(() => __hl.net.me.z);
  const before = await z();
  await host.keyboard.down("KeyW");
  await host.waitForFunction((b) => __hl.net.me.z < b - 1.5, before);
  assert.ok(
    (await guest.evaluate(() => __hl.net.ghosts.size)) === 11,
    "guest sees eleven rivals",
  );
  // A third player arrives mid-round: watching, with no stray body on show.
  const late = await open("Late", small, "?room=" + code);
  await on(late, "home");
  await late.click("#join button");
  await on(late, "play");
  await late.waitForFunction(() => __hl.net.ghosts.size === 12);
  await late.waitForFunction(
    () => __hl.people.get(__hl.net.id)?.root.visible === false,
  );
  await late.waitForFunction(
    () => document.querySelector("#watch").textContent,
  );
  // Refreshing the page mid-round returns to the same body.
  const seat = await guest.evaluate(() => __hl.net.id);
  await guest.reload();
  await on(guest, "play");
  await guest.waitForFunction((id) => __hl.net.id === id && __hl.net.me, seat);
  // One of them may still be loading a contestant when the other is done.
  const groups = (page) =>
    page.evaluate(
      () => __hl.scene.children.filter((o) => o.type === "Group").length,
    );
  let built;
  for (let i = 0; i < 40; i++) {
    built = [await groups(guest), await groups(host)];
    if (built[0] === built[1]) break;
    await new Promise((ok) => setTimeout(ok, 500));
  }
  assert.equal(built[0], built[1], "scenery is built once");
  for (const p of [host, guest, late]) await p.context().close();

  // Refreshing in the lobby keeps the room.
  const alone = await open("Alone", small);
  await on(alone, "home");
  await alone.click("#create");
  await on(alone, "lobby");
  const mine = await alone.textContent("#copy");
  await alone.reload();
  await on(alone, "lobby");
  assert.equal(await alone.textContent("#copy"), mine);
  // An answer that comes too late does not cost anybody their seat.
  await alone.evaluate(() => {
    const { net } = __hl,
      ask = net.request.bind(net);
    let late = 2;
    window.__resumed = 0;
    net.request = async (event, data, ...rest) => {
      if (data?.mode !== "resume") return ask(event, data, ...rest);
      if (late-- > 0) return { error: "late", late: true };
      const r = await ask(event, data, ...rest);
      window.__resumed = r.error ? -1 : 1;
      return r;
    };
    net.socket.disconnect().connect();
  });
  await alone.waitForFunction(() => window.__resumed);
  assert.equal(await alone.evaluate(() => window.__resumed), 1);
  await on(alone, "lobby");
  assert.equal(await alone.textContent("#copy"), mine);
  await alone.context().close();

  const phone = await open("Phone", {
    viewport: { width: 390, height: 700 },
    hasTouch: true,
    isMobile: true,
  });
  await on(phone, "home");
  await phone.click("#solo");
  await phone.click("#modal [data-map=sweep]");
  await on(phone, "play");
  assert.ok(await phone.isVisible(".t-jump"), "touch buttons are shown");
  // The opening film: plays once per tab, with a button when the browser holds
  // the sound back, ends on the title, and any key or tap cuts it short.
  const opening = async (script) => {
    const page = await (await browser.newContext(small)).newPage();
    page.on("pageerror", (e) => problems.push("film: " + e.message));
    await page.addInitScript(() => localStorage.setItem("hl-quality", "low"));
    if (script) await page.addInitScript(script);
    await page.goto(url, { waitUntil: "commit" });
    return page;
  };
  const act = (page, name) =>
      page.waitForSelector(`#cover[data-act=${name}]`, { state: "attached" }),
    lifted = (page) =>
      page.waitForFunction(
        () => document.querySelector("#cover").className === "off",
      );
  // The page notes how far the film was when the title came: on a busy machine it
  // is gone before anybody outside can ask.
  const film = await opening(() =>
    addEventListener("DOMContentLoaded", () => {
      const cover = document.querySelector("#cover");
      new MutationObserver(() => {
        if (cover.dataset.act === "title")
          window.__film ??= cover.querySelector("video")?.currentTime;
      }).observe(cover, { attributes: true });
    }),
  );
  // Chromium without the H.264 codec goes to the title at once.
  if (
    await film.evaluate(() =>
      document
        .createElement("video")
        .canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"'),
    )
  ) {
    await act(film, "film");
    const video = (f) =>
      film.evaluate((k) => document.querySelector("#cover video")[k], f);
    if (await video("muted")) {
      await film.press("#loud", "Enter");
      assert.equal(await video("muted"), false);
      assert.equal(await film.getAttribute("#cover", "data-act"), "film");
    }
    await film.waitForFunction(() => window.__film !== undefined);
    assert.ok(
      (await film.evaluate(() => window.__film)) >= 3.7,
      "the title came early",
    );
    await lifted(film);
    await on(film, "home");
    await film.waitForSelector("#cover video", { state: "detached" });

    // The page itself presses the button the moment it is there: with two games
    // on one processor a click from outside may take longer than the film.
    const hasty = await opening(() =>
      addEventListener("DOMContentLoaded", () => {
        const cover = document.querySelector("#cover"),
          skip = document.querySelector("#skip");
        new MutationObserver((_m, eye) => {
          if (cover.dataset.act !== "film" || skip.hidden) return;
          eye.disconnect();
          window.__skipped = skip.offsetWidth > 0;
          skip.click();
        }).observe(cover, { attributes: true, subtree: true });
      }),
    );
    // A film that is not running after six seconds gives way to the title by
    // itself, and then there is nothing to skip.
    await hasty.waitForFunction(
      () =>
        window.__skipped ||
        document.querySelector("#cover").dataset.act === "title",
    );
    assert.notEqual(await hasty.evaluate(() => window.__skipped), false);
    assert.equal(await hasty.getAttribute("#cover", "data-act"), "title");
    await lifted(hasty);
    await hasty.context().close();
  }
  await film.reload();
  await lifted(film);
  assert.equal(await film.getAttribute("#cover", "data-act"), "title");
  assert.equal(await film.locator("#cover video").count(), 0);
  // A round that resumes while the film still runs must not stay covered.
  await film.click("#practice");
  await on(film, "play");
  await lifted(film);
  await film.evaluate(() => sessionStorage.removeItem("hl-film"));
  await film.reload();
  await on(film, "play");
  await lifted(film);
  await film.context().close();

  assert.deepEqual(problems, []);
  console.log("browser test passed");
} finally {
  await browser?.close();
  server.stop();
}
