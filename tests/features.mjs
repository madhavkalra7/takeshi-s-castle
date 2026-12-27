// Everything around the races in a real browser: the warm-up, the shop, one
// account on two devices, the daily challenge, and a team match with chat,
// podium and vote. Needs `npm run build` first; rounds last a few seconds here.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { startServer } from "./helpers.js";
import { courseInfo } from "../shared/courses.js";
import { dailyChallenge, dayOf } from "../shared/daily.js";
import { PHRASES } from "../shared/catalog.js";

const server = await startServer(3419, "tests/short.mjs"),
  url = server.url + "/";
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL,
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  const problems = [];
  const open = async (name, saved = {}, path = "", options = {}) => {
    const page = await (
      await browser.newContext({
        viewport: { width: 640, height: 360 },
        ...options,
      })
    ).newPage();
    page.setDefaultTimeout(120000);
    page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
    page.on(
      "response",
      (r) =>
        r.status() >= 400 && problems.push(`${name}: ${r.status()} ${r.url()}`),
    );
    await page.addInitScript(
      (all) => {
        if (sessionStorage.getItem("seen")) return;
        sessionStorage.setItem("seen", "1");
        sessionStorage.setItem("hl-film", "1"); // straight to the menu
        for (const k in all) localStorage.setItem("hl-" + k, all[k]);
      },
      { name, quality: "low", ...saved },
    );
    await page.goto(url + path);
    return page;
  };
  const on = (page, screen) =>
      // The menu can only be used once the title is out of the way.
      page.waitForFunction(
        (s) =>
          window.__hl?.app.screen === s &&
          (s !== "home" ||
            document.querySelector("#cover").className === "off"),
        screen,
      ),
    says = (page, where, text) =>
      page.waitForFunction(
        ([w, t]) => document.querySelector(w)?.textContent.includes(t),
        [where, text],
      ),
    gone = (page, where) => page.waitForSelector(where, { state: "detached" });

  // A newcomer is pointed at the warm-up, which explains one move at a time.
  const one = await open("Ann", {
    // This server forgets on restart, so a device may bring its copy back.
    profile: JSON.stringify({ coins: 500, xp: 500, level: 4 }),
  });
  await on(one, "home");
  assert.match(await one.textContent("#practice"), /New/);
  await one.click("#practice");
  await on(one, "play");
  await says(one, "#coach", "Run");
  await one.keyboard.down("KeyW");
  await says(one, "#coach", "Jump");
  await one.keyboard.up("KeyW");
  const was = await one.evaluate(() => __hl.net.serverTick);
  await one.click("#again");
  await one.waitForFunction((t) => __hl.net.serverTick < t, was);
  await one.click("#menu");
  await one.click("#quit");
  await on(one, "home");

  // The shop: look, buy, wear.
  await says(one, "#account .coins", "500");
  await one.click("#outfit");
  await one.click("#tab-hat");
  await one.click(".dock [data-id=cap]");
  await one.click(".dock .act");
  await says(one, ".dock .purse", "320");
  await says(one, ".dock [data-id=cap]", "Wearing");
  await one.click(".dock [data-id=crown]");
  assert.equal(
    await one.getAttribute(".dock .act", "aria-disabled"),
    "true",
    "the crown needs a higher level",
  );
  await one.keyboard.press("Escape");
  await gone(one, ".dock");

  // The same account on a second device, by its code.
  await one.click("#account");
  await one.click(".account .look");
  const code = await one.textContent(".account output");
  assert.match(code, /^([A-HJ-NP-Z2-9]{4}-?){4}$/);
  await one.keyboard.press("Escape");
  const two = await open("Bea");
  await on(two, "home");
  await two.click("#account");
  await two.fill("#other-code", "AAAA-BBBB-CCCC-DDDD");
  await two.click(".account form button");
  await says(two, "#other-hint", "No account has that code");
  await two.fill("#other-code", code.toLowerCase());
  await two.click(".account form button");
  await says(two, ".account .holds", "320");
  await two.keyboard.press("Escape");
  assert.equal(
    await two.evaluate(() => __hl.app.panel.profile.look.hat),
    "cap",
  );

  // Today's challenge. Two seconds are not enough for anyone.
  const today = dailyChallenge(dayOf(Date.now()));
  await one.click("#daily");
  await says(one, ".daily h2", courseInfo(today.course).name);
  await one.waitForSelector(".daily .board .say");
  await one.click(".daily .act");
  await on(one, "play");
  assert.deepEqual(
    await one.evaluate(() => [__hl.net.course.id, __hl.net.course.weather]),
    [today.course, today.weather],
  );
  await says(one, ".results.solo h2", "Out of time");
  await one.click("#home");
  await on(one, "home");

  // A team match between the two, with bots to fill it up.
  await one.click("#create");
  await on(one, "lobby");
  const room = await one.evaluate(() => __hl.app.lobby.code);
  await two.goto(url + "?room=" + room);
  await on(two, "home");
  await two.click("#join button");
  await on(two, "lobby");
  await one.click("#match");
  await one.check("#teams");
  await one.click("#modal [data-sky=night]");
  await one.click("#done");
  await two.click("[data-side='1']");
  await one.waitForFunction(() =>
    __hl.app.lobby.members.some((m) => m.side === 1),
  );
  await one.click("#start");
  // Coins are for those who play, not for those who watch. At once, also when
  // the other one is still loading: the round is over in seconds, and a busy
  // machine needs most of them for the rest.
  await Promise.all([
    on(one, "play").then(() => one.keyboard.down("KeyW")),
    on(two, "play"),
  ]);
  assert.equal(await two.evaluate(() => __hl.net.course.weather), "night");
  await one.keyboard.press("KeyC");
  await one.keyboard.press("Digit1");
  await says(two, "#feed", PHRASES[0]);
  // A few seconds later: the table, both sides, a podium, and the vote.
  for (const p of [one, two]) await p.waitForSelector(".results.final");
  await one.keyboard.up("KeyW");
  assert.equal(await one.locator(".results .rows tr").count(), 12);
  assert.equal(await one.locator(".results .sides b").count(), 2);
  await one.waitForFunction(() => __hl.app.act === "podium");
  await says(one, "#gain", "coin").catch(async (e) => {
    e.message += await one.evaluate(() =>
      JSON.stringify([
        __hl.app.screen,
        __hl.net.course?.id,
        !!__hl.app.results,
        document.querySelector("#gain")?.innerHTML,
      ]),
    );
    throw e;
  });
  const next = await one.evaluate(() => __hl.app.results.vote[1].id);
  // The vote is open for five seconds: too short for a careful click on a busy
  // machine.
  await Promise.all(
    [one, two].map((p) =>
      p.evaluate(() =>
        document.querySelector(".votes [data-vote='1']").click(),
      ),
    ),
  );
  for (const p of [one, two])
    await p.waitForFunction(
      (id) => __hl.app.screen === "play" && __hl.net.course.id === id,
      next,
    );

  // Tug of War: all twelve are there to be seen, holding the rope.
  await one.context().close();

  // Signing in with Google. `two` has coins as a guest, which come along; a new
  // device then finds them under the same Google account.
  // The step on Google's own page is skipped: straight back, as Bea.
  const withGoogle = (page) =>
    page.route("**/auth/google", async (route) => {
      const r = await route.fetch({ maxRedirects: 0 }),
        q = new URL(r.headers().location).searchParams,
        to = `${q.get("redirect_uri")}?state=${q.get("state")}&code=bea.${q.get("nonce")}`;
      return route.fulfill({
        contentType: "text/html",
        headers: { "set-cookie": r.headers()["set-cookie"] },
        body: `<script>location.replace(${JSON.stringify(to)})</script>`,
      });
    });
  await two.context().close();
  const four = await open("Dee", {
      profile: JSON.stringify({ coins: 400, xp: 400, level: 3 }),
    }),
    five = await open("Eve", {}, "?room=ABCDE"),
    // A second tab of the same guest follows along.
    six = await four.context().newPage();
  await six.goto(url);
  await on(six, "home");
  for (const p of [four, five]) {
    await withGoogle(p);
    await on(p, "home");
    await p.click("#signin");
    await says(p, "#toast", "Signed in");
    assert.equal(
      await p.evaluate(() => __hl.app.panel.signedIn),
      "bea@example.com",
    );
    assert.equal(await p.evaluate(() => __hl.app.panel.profile.coins), 400);
    assert.equal(await p.inputValue("#name"), "Dee");
    assert.equal(await p.isVisible("#signin"), false);
  }
  assert.equal(five.url(), url + "?room=ABCDE");
  await five.click("#account");
  await says(five, ".account .own", "bea@example.com");
  await five.click(".account .out");
  await says(five, "#toast", "Signed out");
  assert.equal(await five.evaluate(() => __hl.app.panel.profile.coins), 0);
  await five.waitForSelector(".account .google");
  await six.waitForFunction(
    () => window.__hl?.app.panel.code === localStorage.getItem("hl-key"),
  );
  assert.equal(
    await six.evaluate(() => __hl.app.panel.code),
    await four.evaluate(() => __hl.app.panel.code),
  );
  assert.equal(await six.evaluate(() => __hl.app.panel.profile.coins), 400);
  await four.context().close();
  await five.context().close();

  const three = await open("Cy");
  await on(three, "home");
  // The box of the day, the season and the builder open and work.
  await three.click("#missions");
  await three.click("[data-claim=box]");
  await says(three, "#toast", "coins");
  await three.click("[data-tab=season]");
  assert.equal(await three.locator(".track li").count(), 15);
  await three.click("[data-tab=league]");
  await says(three, ".rank", "Division 5");
  await three.keyboard.press("Escape");
  // On a small screen the builder is behind the time trials.
  await three.click("#trial");
  await three.click("#own");
  await three.click("#padd");
  await three.click("[data-add=barrels]");
  assert.equal(await three.locator(".steps li:not(.more)").count(), 4);
  await three.click("#ptest");
  await on(three, "play");
  assert.equal(
    await three.evaluate(() => __hl.net.course.plan.list.at(-1)[0]),
    "barrels",
  );
  await three.evaluate(() => __hl.app.leave());
  await on(three, "home");
  // Who made it, one click from the home screen.
  await three.click("#about");
  assert.match(await three.textContent("#modal"), /Developed by Madhav Kalra/);
  assert.deepEqual(
    await three.$$eval(".links a", (l) => l.map((a) => new URL(a.href).host)),
    ["www.linkedin.com", "www.instagram.com", "github.com", "madhavkalra.dev"],
  );
  await three.keyboard.press("Escape");
  await three.waitForFunction(() => !document.querySelector(".links"));
  await three.click("#solo");
  await three.click("[data-map=tug]");
  await on(three, "play");
  await three.waitForFunction(
    () =>
      __hl.net.me?.rope &&
      [...__hl.people.values()].filter((p) => p.body && p.root.visible)
        .length === 12,
  );
  // Alone among bots, the settings offer the same match again.
  const seed = await three.evaluate(() => __hl.app.round.seed);
  await three.click("#menu");
  await three.click('[data-rate="30"]');
  assert.deepEqual(
    await three.evaluate(() => [
      __hl.app.saver,
      localStorage.getItem("hl-rate"),
    ]),
    [true, "30"],
  );
  await three.click("#rematch");
  await three.waitForFunction(
    (old) =>
      __hl.app.screen === "play" &&
      __hl.app.round.seed !== old &&
      __hl.net.course.id === "tug",
    seed,
  );
  await three.context().close();

  // Football: the ball leaves the foot at once and the score is on screen.
  const seven = await open("Dee");
  await on(seven, "home");
  await seven.click("#solo");
  await seven.click("[data-map=football]");
  await on(seven, "play");
  await seven.waitForFunction(() => __hl.net.me?.ball && __hl.net.tick > 10);
  await seven.keyboard.down("Space");
  await seven.waitForFunction(() => document.querySelector(".power.on"));
  await seven.keyboard.up("Space");
  await seven.waitForFunction(
    () => !__hl.net.me.ball && __hl.foot.track?.owner !== __hl.net.me.slot,
  );
  assert.equal(await seven.locator("#pitch .score i").count(), 2);
  // The machine takes knocks, and the pair is told what to do.
  const eight = await open("Eli");
  await on(eight, "home");
  const start = (settings) =>
    eight.evaluate(
      (x) => __hl.app.enter("solo", { settings: { bots: 11, ...x } }),
      settings,
    );
  await start({ map: "grinder", mode: "single" });
  await on(eight, "play");
  await eight.waitForFunction(() => __hl.net.game?.[0] < __hl.net.game?.[1]);
  await eight.evaluate(() => __hl.app.leave());
  await on(eight, "home");
  await start({ mode: "duo" });
  await on(eight, "play");
  await eight.waitForFunction(() => __hl.net.ghosts.size === 1);
  // The newer games: who raids, who catches, and music that stops.
  for (const [map, sign] of [
    [
      "kabaddi",
      () =>
        __hl.net.game?.[0] === 1 &&
        /raid|breath|Touch/i.test(document.querySelector("#sub").textContent),
    ],
    [
      "pakdam",
      () =>
        __hl.net.game?.[1] > 0 &&
        /free/.test(document.querySelector("#place").textContent),
    ],
    [
      "gallery",
      () => {
        __hl.input.held.fire = true;
        return /[1-9].*·/.test(document.querySelector("#place").textContent);
      },
    ],
    ["rumble", () => __hl.net.game?.length === 24 && __hl.arcade.view.cars],
    ["memory", () => !!document.querySelector("#sub .sign")],
    ["lattu", () => __hl.arcade.view.tops?.count === 7],
    ["kursi", () => __hl.net.game?.length > 2 && __hl.app.audio.paused],
    ["riot", () => __hl.arcade.view.tally().size > 5],
    [
      "statue",
      () => document.body.classList.contains("still") && __hl.app.audio.paused,
    ],
    [
      "statue",
      () =>
        !document.body.classList.contains("still") && !__hl.app.audio.paused,
    ],
  ]) {
    if ((await eight.evaluate(() => __hl.net.course?.id)) !== map) {
      await eight.evaluate(() => __hl.app.leave());
      await on(eight, "home");
      await start({ map, mode: "single" });
      await on(eight, "play");
    }
    await eight.waitForFunction(sign);
  }
  await eight.context().close();

  // The clapping of a match does not follow anyone to the menu.
  await seven.waitForFunction(() => __hl.app.audio.buffers.applause);
  const claps = () =>
    seven.evaluate(
      () => [...__hl.app.audio.live].filter((o) => o.n === "applause").length,
    );
  await seven.evaluate(() => __hl.app.audio.play("applause", 0.8));
  assert.ok((await claps()) > 0);
  await seven.evaluate(() => __hl.app.leave());
  await on(seven, "home");
  await seven.waitForFunction(
    () => ![...__hl.app.audio.live].some((o) => o.n === "applause"),
    null,
    { timeout: 5000 },
  );
  assert.equal(await seven.evaluate(() => __hl.app.audio.level), 0);
  assert.deepEqual(problems, []);
  console.log("features test passed");
} finally {
  await browser?.close();
  server.stop();
}
