import { SOLO, app, isHost, member, touch } from "../app.js";
import { account } from "../account.js";
import { $, $$, clock, closeModal, esc, modal, store, toast } from "./kit.js";
import { ICON, WEATHER, card, course, grid, levels, skies } from "./labels.js";
import { openMissions, tally, waiting } from "./missions.js";
import { MEDALS, NAMES, bestTrial, medal } from "../trial.js";
import { bindTalk, talkButton } from "./talk.js";
import { copy } from "./share.js";
import { GOOGLE } from "./icons.js";
import { chip } from "./rewards.js";
import { openAccount } from "./account.js";
import { openDaily } from "./daily.js";
import { openFriends, openInvite, showPals } from "./friends.js";
import { listRooms, openRooms } from "./rooms.js";
import { openBuilder } from "./build.js";
import { openRanked, rankName, rankedLobby } from "./ranked.js";
import { openClub } from "./clubs.js";
import { push } from "../push.js";
import { count } from "../count.js";
import { voiceOn, commentary } from "../commentary.js";
import { openWardrobe } from "./wardrobe.js";
import { pwa } from "../pwa.js";
import { AVATARS } from "../people.js";
import { ORDER, RATES } from "../quality.js";
import { file } from "../files.js";
import { COURSES } from "../../shared/courses.js";
import { TEAMS } from "../../shared/catalog.js";
import { dailyChallenge, dayOf } from "../../shared/daily.js";

// Buttons that depend on the phone: shown only where they really work.
const phoneButtons = () =>
  (pwa.canInstall ? '<button class="install">Install</button>' : "") +
  (pwa.canFill
    ? `<button class="fill">${pwa.full ? "Exit full screen" : "Full screen"}</button>`
    : "");
function bindPhone(root = document) {
  $$(".fill", root).forEach((b) => (b.onclick = () => pwa.toggleFull()));
  $$(".install", root).forEach(
    (b) =>
      (b.onclick = async () => {
        if (await pwa.install()) return;
        modal(
          "<h2>Install HEADLONG</h2><p>On iPhone and iPad this puts the game on your home screen, where it opens without the browser bars.</p><dl><dt>1</dt><dd>Tap the Share button in Safari.</dd><dt>2</dt><dd>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</dd><dt>3</dt><dd>Open HEADLONG from the home screen and turn the phone sideways.</dd></dl>",
        );
      }),
  );
}
pwa.onChange(() => {
  $$(".phone").forEach((e) => (e.innerHTML = phoneButtons()));
  bindPhone();
});
// Marks the chosen button of a segmented control and reports its value.
const pick = (root, name, done) =>
  $$(`[data-${name}]`, root).forEach(
    (b) =>
      (b.onclick = () => {
        $$(`[data-${name}]`, root).forEach((x) => {
          x.classList.toggle("on", x === b);
          x.setAttribute("aria-pressed", x === b);
        });
        done(b.dataset[name]);
      }),
  );
const chosen = (id) =>
  ["show", "knockout", "lastlight", "mela", "guards", "duo"].includes(id)
    ? { mode: id }
    : { mode: "single", map: id };

const who = () => `<u>Contestant </u>${app.avatar + 1} of ${AVATARS.length}`;
export function home() {
  const code = new URLSearchParams(location.search).get("room") || "",
    day = dailyChallenge(dayOf(Date.now())),
    rookie = !account.profile?.practiced && store("practiced") !== "1",
    party = app.festival,
    ui = $("#ui");
  ui.className = "home";
  const tile = (id, shot, title, text, cls = "") =>
    `<button id="${id}" class="mode ${cls}"><img src="${file(`shots/${shot}.webp`)}" alt=""><span><b>${title}</b><small>${text}</small></span></button>`;
  ui.innerHTML = `<section class="hero"><h1>HEADLONG</h1><p>Twelve contestants. ${COURSES.length} obstacle courses. One very cold lake.</p>${party ? `<div class="party"><span><b>${party.name}</b>${party.text} 25% more coins in every match.</span>${party.plan ? '<button id="party">Play</button>' : ""}</div>` : ""}
  <label for="name">Your name</label><input id="name" maxlength="16" autocomplete="nickname" value="${esc(store("name") || "")}" placeholder="Player">
  <button class="launch${code ? "" : " go"}" id="solo">${ICON.play}<span>Play<small>against bots</small></span></button>
  <div class="row"><button id="ranked">${ICON.trophy}<span>Ranked<small>${rankName()}</small></span></button><button id="rooms">${ICON.globe}<span>Open rooms<small>Play with anyone</small></span><i class="n"></i></button></div>
  <div class="row"><button id="create">Create room</button><form id="join"><input id="code" maxlength="5" placeholder="CODE" aria-label="Room code" value="${esc(code)}"><button class="${code ? "go" : ""}">Join</button></form></div></section>
  <div class="ways${rookie ? " rookie" : ""}">${tile("mela", "fair", "Midnight Mela", "Six games, one is left", "wide")}${tile("daily", day.course, "Daily race", course(day.course).name)}${tile("trial", "splinter", "Time trial", "Beat your ghost")}${tile("practice", "springs", "Warm-up", rookie ? "New? Start here" : "Learn the moves", rookie ? "new" : "")}${tile("builder", "crossfire", "Builder", "Make a course")}</div>
  <section class="wardrobe"><button id="prev" aria-label="Previous contestant">‹</button><span>${who()}</span><button id="next" aria-label="Next contestant">›</button><button id="outfit">Outfit</button></section>
  <nav><button id="missions">${ICON.gift}<span>Rewards</span> <b>${tally(account.profile)}</b><i class="dot" ${waiting(account.profile) ? "" : "hidden"}></i></button><button id="friends">${ICON.friends}<span>Friends</span></button><button id="club">${ICON.club}<span>Club</span></button><button id="account" aria-label="Your account">${chip(app.panel)}</button><button id="signin" aria-label="Sign in with Google" hidden>${GOOGLE}<span>Sign in</span></button><button id="help" aria-label="How to play">${ICON.help}<span>How to play</span></button><button id="settings">${ICON.gear}<span>Settings</span></button><button id="about">${ICON.info}<span>About</span></button><span class="phone">${phoneButtons()}</span></nav>`;
  bindPhone(ui);
  $("#solo").onclick = soloDialog;
  $("#rooms").onclick = () => (count("panel:rooms"), openRooms());
  listRooms().then((l) => {
    if (l?.length && $("#rooms .n")) $("#rooms .n").textContent = l.length;
  });
  $("#mela").onclick = () => (
    count("panel:mela"),
    app.enter("solo", { settings: { mode: "mela", bots: 11 } })
  );
  $("#create").onclick = () => app.enter("create");
  $("#join").onsubmit = (e) => (
    e.preventDefault(),
    app.enter("join", { code: $("#code").value })
  );
  $("#friends").onclick = () => (count("panel:friends"), openFriends());
  $("#ranked").onclick = () => (count("panel:ranked"), openRanked());
  $("#club").onclick = () => (count("panel:club"), openClub());
  $("#builder").onclick = () => (count("panel:builder"), openBuilder());
  if ($("#party"))
    $("#party").onclick = () =>
      app.enter("solo", {
        plan: party.plan,
        settings: { mode: "single", bots: 11, weather: "night" },
      });
  $("#daily").onclick = () => openDaily(app.panel);
  $("#trial").onclick = trialDialog;
  $("#missions").onclick = () => (
    count("panel:rewards"),
    openMissions(account.profile, soloDialog)
  );
  $("#practice").onclick = () => app.enter("practice");
  $("#outfit").onclick = () => openWardrobe(app.panel);
  $("#account").onclick = () => openAccount(app.panel);
  $("#signin").onclick = account.signIn;
  refreshChip();
  $("#help").onclick = help;
  $("#settings").onclick = settings;
  $("#about").onclick = about;
  const turn = (d) => {
    app.avatar = (app.avatar + d + AVATARS.length) % AVATARS.length;
    store("avatar", app.avatar);
    app.audio.play("click", 0.5);
    $(".wardrobe span").innerHTML = who();
    app.cast().then(() => [...app.people.values()][0]?.play("wave"));
  };
  $("#prev").onclick = () => turn(-1);
  $("#next").onclick = () => turn(1);
}
export function refreshChip() {
  const el = $("#account");
  if (!el) return;
  el.innerHTML = chip(app.panel);
  if ($("#ranked small")) $("#ranked small").textContent = rankName();
  if ($("#missions b")) $("#missions b").textContent = tally(account.profile);
  if ($("#missions .dot"))
    $("#missions .dot").hidden = !waiting(account.profile);
  if ($("#signin")) $("#signin").hidden = !account.google || !!account.signedIn;
}

// Every race, with the medal won and the next one to go for.
export function trialDialog() {
  const list = COURSES.filter((c) => MEDALS[c.id]).map((c) => {
    const time = bestTrial(c.id),
      won = medal(c.id, time);
    return card(
      c,
      false,
      `${won >= 0 ? `<i class="medal m${won}"></i>${NAMES[won]} · ` : ""}${time ? clock(time) : `Gold ${clock(MEDALS[c.id][0])}`}`,
    );
  });
  const sheet = modal(
    `<h2>Time trial</h2><p>Alone on the course, always the same layout. Your best run comes along as a ghost.</p><p><button id="own">Build your own course</button></p><div class="grid">${list.join("")}</div>`,
  );
  $("#own").onclick = () => openBuilder();
  $$("[data-map]", sheet).forEach(
    (b) => (b.onclick = () => app.enter("trial", { map: b.dataset.map })),
  );
}
export function soloDialog() {
  let difficulty = store("level") || "normal",
    weather = store("weather") || "mixed";
  const sheet = modal(
    `<h2>Play vs bots</h2><div class="options">${levels(difficulty)}${skies(weather)}<label class="check"><input type="checkbox" id="teams" ${store("teams") === "1" ? "checked" : ""}> Teams, 6 against 6</label><label class="check"><input type="checkbox" id="gifts" ${store("gifts") === "0" ? "" : "checked"}> Power-ups</label></div>${grid()}`,
  );
  pick(sheet, "level", (v) => store("level", (difficulty = v)));
  pick(sheet, "sky", (v) => store("weather", (weather = v)));
  $("#teams").onchange = (e) => store("teams", e.target.checked ? "1" : "0");
  $("#gifts").onchange = (e) => store("gifts", e.target.checked ? "1" : "0");
  $$("[data-map]", sheet).forEach(
    (b) =>
      (b.onclick = () =>
        app.enter("solo", {
          settings: {
            ...chosen(b.dataset.map),
            bots: 11,
            difficulty,
            weather,
            teams: $("#teams").checked,
            gifts: $("#gifts").checked,
          },
        })),
  );
}

const send = (d) =>
  app.net.request("settings", d).then((r) => r.error && toast(r.error));
const room = () => app.lobby.settings;
const now = () => (room().mode === "single" ? room().map : room().mode);
const bots = () => Math.min(room().bots, 12 - app.lobby.members.length);

export function lobbyUI() {
  const { lobby } = app,
    s = room(),
    host = isHost(),
    humans = lobby.members.length,
    ui = $("#ui"),
    mine = member(app.net.id)?.side ?? null;
  ui.className = "lobby";
  if (lobby.ranked) {
    ui.innerHTML = `<header><button id="leave">${ICON.back}<span>Leave</span></button><div class="corner">${talkButton()}<button id="settings" aria-label="Settings">${ICON.menu}</button></div></header><aside>${rankedLobby(lobby)}</aside>`;
    $("#leave").onclick = app.leave;
    $("#settings").onclick = settings;
    return bindTalk();
  }
  ui.innerHTML = `<header><button id="leave">${ICON.back}<span>Leave</span></button><button id="copy" title="Copy invite link"><small>Room code · tap to copy invite</small>${lobby.code}</button><div class="corner"><button id="invite">Invite<i></i></button>${talkButton()}<button id="settings" aria-label="Settings">${ICON.menu}</button></div></header>
  <aside><h2>${course(now()).name}</h2><p>${course(now()).blurb}</p>
  ${
    s.teams
      ? `<div class="seg pickside" role="group" aria-label="Your team">${TEAMS.map((t, i) => `<button data-side="${i}" class="${mine === i ? "on" : ""}" aria-pressed="${mine === i}" style="--c:${t.css}">${t.name} <b>${lobby.members.filter((m) => m.side === i).length}</b></button>`).join("")}</div>`
      : s.mode === "guards"
        ? `<div class="seg pickside" role="group" aria-label="What you want to be">${["Runner", "Guard"].map((t, i) => `<button data-side="${i}" class="${mine === i ? "on" : ""}" aria-pressed="${mine === i}" style="--c:${i ? "#4d5b66" : "#e8622a"}">${t} <b>${lobby.members.filter((m) => m.side === i).length}</b></button>`).join("")}</div>`
        : ""
  }
  <small class="sum">${humans} of ${s.mode === "duo" ? 2 : 12} players${s.mode === "duo" ? (humans < 2 ? ", or a bot as your partner" : "") : bots() ? `, ${bots()} ${s.difficulty} bots` : ""} · ${s.weather === "mixed" ? "any weather" : WEATHER[s.weather].toLowerCase()}</small>
  ${
    host
      ? `<div class="seg who" role="group" aria-label="Who can join">${[
          [0, "Private"],
          [1, "Open to all"],
        ]
          .map(
            ([v, t]) =>
              `<button data-open="${v}" class="${+lobby.isPublic === v ? "on" : ""}" aria-pressed="${+lobby.isPublic === v}">${t}</button>`,
          )
          .join(
            "",
          )}</div><div class="row"><button id="pick">Course</button><button id="match">Match options</button></div><button class="go" id="start">Start</button>`
      : `<p class="host">${esc(member(lobby.host)?.name || "The host")} picks the course and starts the match.${lobby.isPublic ? " Anybody can join this room." : ""}</p>`
  }</aside><div id="pals" hidden></div>`;
  showPals();
  $("#leave").onclick = app.leave;
  $("#settings").onclick = settings;
  $("#invite").onclick = openInvite;
  $("#copy").onclick = async () => {
    if (
      !(await copy(location.origin + "/?room=" + lobby.code, "Invite copied."))
    )
      toast("Share this code: " + lobby.code);
  };
  bindTalk();
  $$("[data-side]", ui).forEach(
    (b) =>
      (b.onclick = () => {
        const side = +b.dataset.side;
        app.net.request("team", { team: mine === side ? null : side });
      }),
  );
  if (!host) return;
  $$("[data-open]", ui).forEach(
    (b) =>
      (b.onclick = () => {
        send({ isPublic: b.dataset.open === "1" });
        toast(
          b.dataset.open === "1"
            ? "Anybody can find and join this room now."
            : "Only people with the code can join.",
        );
      }),
  );
  $("#pick").onclick = () => {
    const sheet = modal(`<h2>Choose a course</h2>${grid(now())}`);
    $$("[data-map]", sheet).forEach(
      (b) => (b.onclick = () => (send(chosen(b.dataset.map)), closeModal())),
    );
  };
  $("#match").onclick = matchOptions;
  $("#start").onclick = async (e) => {
    e.target.disabled = true;
    app.audio.play("gong", 0.5);
    const r = await app.net.request("start");
    if (r.error) (toast(r.error), (e.target.disabled = false));
  };
}
function matchOptions() {
  const s = room(),
    sheet =
      modal(`<h2>Match options</h2><div class="line"><span>Bots</span><button data-b="-1" aria-label="Fewer bots">−</button><b id="bots">${bots()}</b><button data-b="1" aria-label="More bots">+</button></div>
  ${levels(s.difficulty)}<label>Weather</label>${skies(s.weather)}
  <label class="check"><input type="checkbox" id="teams" ${s.teams ? "checked" : ""}> Two teams, points added up</label>
  <label class="check"><input type="checkbox" id="gifts" ${s.gifts ? "checked" : ""}> Power-ups in races</label>
  <button class="go" id="done">Done</button>`);
  let n = bots();
  $$("[data-b]", sheet).forEach(
    (b) =>
      (b.onclick = () => {
        n = Math.max(
          0,
          Math.min(12 - app.lobby.members.length, n + +b.dataset.b),
        );
        $("#bots").textContent = n;
        send({ bots: n });
      }),
  );
  pick(sheet, "level", (difficulty) => send({ difficulty }));
  pick(sheet, "sky", (weather) => send({ weather }));
  $("#teams").onchange = (e) => send({ teams: e.target.checked });
  $("#gifts").onchange = (e) => send({ gifts: e.target.checked });
  $("#done").onclick = closeModal;
}

// Who made it, and where to find him.
const LINKS = [
  ["LinkedIn", "madhav-kalra", "https://www.linkedin.com/in/madhav-kalra"],
  ["Instagram", "@madhavkalra._", "https://www.instagram.com/madhavkalra._/"],
  ["GitHub", "madhavkalra7", "https://github.com/madhavkalra7"],
  ["Portfolio", "madhavkalra.dev", "https://madhavkalra.dev"],
];
export function about() {
  modal(
    `<h2>About</h2><p>HEADLONG is a free obstacle race for the browser: ${COURSES.length} courses, twelve contestants and one very cold lake.</p><p class="maker">Developed by <b>Madhav Kalra</b></p><div class="links">${LINKS.map(
      ([where, who, url]) =>
        `<a href="${url}" target="_blank" rel="noopener noreferrer"><b>${where}</b><span>${who}</span></a>`,
    ).join("")}</div>`,
  );
}
export function help() {
  const keys = [
      ["Move", "WASD or arrow keys. The mouse turns the camera."],
      ["Jump", "Space"],
      [
        "Dive",
        "Q or right click. A dive stretches a jump and tackles anyone it hits, but you slide on landing.",
      ],
      ["Shove", "F or left click, when a rival is right in front of you."],
      ["Chat, wave", "C opens quick chat and dances, T waves."],
      ["Watch others", "Tab, once you have finished or been knocked out."],
    ],
    thumbs = [
      ["Move", "Left thumb stick. Drag anywhere else to turn the camera."],
      [
        "Jump, dive, shove",
        "The buttons on the right. A dive stretches a jump and tackles anyone it hits. Shove works when a rival is right in front of you.",
      ],
      ["Chat", "The speech bubble opens quick chat and dances."],
      ["Watch others", "Tap the name, once you have finished."],
    ],
    games = [
      ["Races", "Fall in and you restart from your last checkpoint."],
      ["Survival", "One splash and you are out."],
      [
        "Knockout",
        "Only the first few go through to the next round. The last round leaves one champion.",
      ],
      [
        "Last Light",
        "Six stages from morning to night. The slowest leave after each, and the last three race to the lighthouse.",
      ],
      [
        "Bomb Tag",
        "Touch somebody to hand the bomb over. Whoever holds it when the fuse runs out is gone.",
      ],
      [
        "Crown Chase",
        "Touch whoever wears the crown to take it. Longest reign wins.",
      ],
      [
        "Midnight Mela",
        "Six games in one night: the fair, spinning tops, stools, pictures, paint and the rickshaws. Whoever is out stays out.",
      ],
      [
        "Kursi",
        "Run while the music plays. When it stops, get onto a stool before the others do.",
      ],
      [
        "Lattu",
        "The tops wind up as time goes by. Stay between them, not in their way.",
      ],
      [
        "Rickshaw Rumble",
        "Hit the pots from behind or the side: the windscreen stops the rest. Three cracks and you are out. Boost to ram.",
      ],
      [
        "Balloon Gallery",
        "Balloons 1, stars 3, bombs cost 2. From the third hit in a row each is worth one more.",
      ],
      [
        "Memory Floor",
        "Remember where the pictures are. One is called: stand on it before the rest drops.",
      ],
      [
        "Colour Riot",
        "Your own colour is quick to run on, other colours are sticky. Dives and buckets paint more at once.",
      ],
      [
        "Power-ups",
        "Orange makes you faster, green jumps higher, blue takes one hit for you.",
      ],
      [
        "Egg Run",
        "Hard knocks, dives and long drops break the egg. Then it is back to the last nest.",
      ],
      [
        "High Tide",
        "The water rises. If it covers your checkpoint, the next fall is your last.",
      ],
      [
        "Tug of War",
        `${touch() ? "Tap Pull" : "Press Space"} on every beat of the drum.`,
      ],
      [
        "Lake Football",
        touch()
          ? "Hold Shoot for power and let go before the red. The buttons change when you have the ball: Pass, Lob, Shoot. Without it: Call, Dive, Jump. Sprint runs out of breath."
          : "Hold Space to shoot and let go before the red. F passes, Q lobs, Shift sprints. Without the ball F asks for it or shoves, Q dives in head first.",
      ],
      [
        "The Grinder",
        "Everybody together. Shove a button of the machine while it glows, and jump over the arms.",
      ],
      [
        "Guards!",
        "A few of you stand on the landings and shove the others back. In the lobby you can ask to be one.",
      ],
      [
        "Two's Company",
        "Yellow plates open the way while somebody stands on them. Hold it for your partner, then change over.",
      ],
      [
        "Ranked",
        "Three rounds with points at stake. Rise from Bronze to Champion; every month a new season begins.",
      ],
      [
        "Kabaddi",
        `One raider crosses the line, touches people and runs home before the breath is gone. The others hold on with ${touch() ? "Grab" : "F"}: two together are enough. A raider who is held breaks free with the same button.`,
      ],
      [
        "Statue!",
        "Run while the music plays, stand still when it stops. The lamp turns yellow just before. The first slip sends you back, the second one out.",
      ],
      [
        "Pakdam-Pakdai",
        "Whoever has a red ring catches, and whoever is caught catches too. Stay free the longest.",
      ],
      ["Rain", "Wet boards are slippery. Brake early."],
    ],
    list = (l) =>
      `<dl>${l.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join("")}</dl>`;
  modal(
    `<h2>How to play</h2>${list(touch() ? thumbs : keys)}${list(games)}<p>Every round pays coins for outfits and dances. Gamepads work too.</p>`,
  );
}

// What the screen can show, and what a higher rate costs.
const rateNote = () =>
  app.rate > (app.hz || 60)
    ? `This screen shows ${app.hz || 60} a second right now. For more, raise the refresh rate in the settings of your phone or computer.`
    : app.rate === 30
      ? "Saves the most battery."
      : app.rate > 60
        ? "Smoother, but it uses more battery. The game goes lower by itself when the device gets too slow."
        : "The resolution adapts on its own to hold this.";
export function settings() {
  const { audio, input, lobby } = app,
    // Only bots around: nobody else minds starting over.
    rematch =
      app.screen === "play" &&
      lobby &&
      !lobby.ranked &&
      !SOLO.includes(lobby.settings.mode) &&
      lobby.members.filter((m) => !m.bot).length === 1;
  modal(`<h2>Settings</h2><label>Graphics</label><div class="seg">${ORDER.map((q) => `<button data-q="${q}" class="${q === app.quality ? "on" : ""}">${q}</button>`).join("")}</div><label>Frames a second</label><div class="seg" id="rates">${RATES.map((n) => `<button data-rate="${n}" class="${n === app.rate ? "on" : ""}" aria-pressed="${n === app.rate}">${n}</button>`).join("")}</div><p>${rateNote()}</p>
  ${[
    ["music", "Music", audio.vol.music, 1],
    ["sfx", "Sound effects", audio.vol.sfx, 1],
    ["sens", "Camera speed", input.sens, 2.5],
  ]
    .map(
      ([k, n, v, m]) =>
        `<label for="r-${k}">${n}</label><input type="range" id="r-${k}" min="${k === "sens" ? 0.2 : 0}" max="${m}" step=".05" value="${v}">`,
    )
    .join("")}
  ${[
    ["auto", "Camera turns with me", input.auto],
    ["flip", "Turn up and down the other way", input.flip],
    ...(input.touch || input.onPad ? [["buzz", "Vibration", input.buzz]] : []),
  ]
    .map(
      ([k, n, on]) =>
        `<label class="check"><input type="checkbox" id="${k}" ${on ? "checked" : ""}> ${n}</label>`,
    )
    .join("")}
  ${["on", "off"].includes(push.state) ? `<label class="check"><input type="checkbox" id="bell" ${push.state === "on" ? "checked" : ""}> Notify me when a friend invites me</label>` : ""}
  <label class="check"><input type="checkbox" id="voice" ${voiceOn() ? "checked" : ""}> Commentator</label><div class="phone">${phoneButtons()}</div>${app.screen === "home" ? '<div class="row"><button id="how">How to play</button><button id="warm">Warm-up</button></div>' : ""}<label class="check"><input type="checkbox" id="mute" ${store("mute") === "1" ? "checked" : ""}> Hide other players' chat</label><label class="check"><input type="checkbox" id="fps" ${store("fps") === "1" ? "checked" : ""}> Show frame rate</label>${rematch ? '<button id="rematch">Rematch</button>' : ""}${lobby ? '<button id="quit">Leave match</button>' : ""}`);
  $$("[data-q]").forEach(
    (b) =>
      (b.onclick = () => (store("quality", b.dataset.q), location.reload())),
  );
  $("#r-music").oninput = (e) => audio.set("music", +e.target.value);
  $("#r-sfx").oninput = (e) => audio.set("sfx", +e.target.value);
  $("#r-sens").oninput = (e) => (
    (input.sens = +e.target.value),
    store("sens", input.sens)
  );
  for (const k of ["auto", "flip", "buzz"])
    if ($("#" + k))
      $("#" + k).onchange = (e) => (
        (input[k] = e.target.checked),
        store(k, e.target.checked ? "1" : "0")
      );
  if ($("#how")) $("#how").onclick = help;
  if ($("#warm")) $("#warm").onclick = () => app.enter("practice");
  $("#voice").onchange = (e) => (
    store("voice", e.target.checked ? "1" : "0"),
    e.target.checked || commentary.clear()
  );
  if ($("#bell"))
    $("#bell").onchange = async (e) => {
      const on = e.target.checked,
        error = on ? await push.turnOn() : await push.turnOff();
      if (error) (toast(error), (e.target.checked = false));
    };
  $("#mute").onchange = (e) => store("mute", e.target.checked ? "1" : "0");
  $("#fps").onchange = (e) => (
    store("fps", e.target.checked ? "1" : "0"),
    document.body.classList.toggle("fps", e.target.checked)
  );
  pick($("#modal"), "rate", (n) => {
    app.setRate(+n);
    $("#rates + p").textContent = rateNote();
  });
  bindPhone($("#modal"));
  if (rematch)
    $("#rematch").onclick = async () => {
      closeModal();
      if (!(await app.rematch()).ok)
        toast("No rematch just now. Try again in a second.");
    };
  if (lobby) $("#quit").onclick = app.leave;
}
