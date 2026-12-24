import { esc } from "./kit.js";
import { icon, picture } from "./icons.js";
import { calm } from "./panel.js";
import { many, number, standing } from "./rules.js";

const bar = (part) =>
  `<i class="xp"><i style="transform:scaleX(${part.toFixed(3)})"></i></i>`;

// Level, the way to the next one, and coins: for the home screen and panels.
export function chip(app) {
  const p = app.profile,
    s = standing(p?.xp);
  return `<span class="chip"><span class="lv">Level <b>${p ? p.level : "–"}</b>${bar(p ? s.part : 0)}</span>${p ? `<span class="sr">${s.have} of ${s.need} to level ${s.level + 1},</span>` : ""}<span class="coins">${icon("coin")}<b>${p ? number(p.coins) : "–"}</b><span class="sr"> coins</span></span></span>`;
}

// Runs a number up or down in a few steps. Returns a way to end it early.
export function tally(el, from, to, ms = 600, tick) {
  const steps = calm()
    ? 1
    : Math.max(1, Math.min(Math.ceil(ms / 45), Math.abs(to - from)));
  let n = 0;
  const show = (k) => (el.textContent = number(from + (to - from) * k)),
    timer = setInterval(() => {
      const k = ++n / steps;
      show(1 - (1 - k) ** 2);
      tick?.(k);
      if (k >= 1) clearInterval(timer);
    }, ms / steps);
  show(0);
  return () => (clearInterval(timer), show(1));
}

// What a round paid, as one line under the results. Call app.set() with the
// new profile first. Any tap or key ends the show; so does the returned call.
export function showGain(app, gain, root) {
  root.innerHTML = "";
  if (!gain || (!gain.coins && !gain.levelUp)) return () => {};
  const p = app.profile,
    // A profile from before the round is recognised by its level.
    late = p && standing(p.xp).level < gain.level,
    xp = p ? p.xp + (late ? gain.xp : 0) : 0,
    to = standing(xp),
    from = standing(xp - gain.xp),
    news = (gain.unlocked || []).filter((u) => u.name),
    quiet = calm();
  root.innerHTML = `<div class="gain" aria-hidden="true"><div class="strip"><div class="paid">${icon("coin")}<b><i>+${number(gain.coins)}</i><span>+<span>0</span></span></b><small>${gain.coins === 1 ? "coin" : "coins"}</small></div>
  <div class="why">${(gain.lines || []).map((l) => `<span>${esc(l.text)} <b>+${number(l.coins)}</b></span>`).join("")}</div>
  ${gain.levelUp ? `<div class="up${news.length > 2 ? " many" : ""}"><b>Level ${gain.level}!</b>${news.length ? `<span class="tell">Unlocked</span>${news.map((u) => `<span class="new">${picture(u.kind, u.id)}${esc(u.name)}</span>`).join("")}` : "<span>Well played.</span>"}</div>` : ""}
  ${p ? `<div class="way"><span>Level ${from.level}</span>${bar(from.part)}<span>${number(to.need - to.have)} to level ${to.level + 1}</span></div>` : ""}</div></div>
  <p class="sr" role="status"></p>`;
  const box = root.querySelector(".strip"),
    fill = box.querySelector(".xp i"),
    timers = [],
    at = (ms, fn) => timers.push(setTimeout(fn, quiet ? 0 : ms)),
    sound = (...a) => app.audio?.play(...a),
    slide = (part, ms) => {
      if (!fill) return;
      fill.style.transition = ms
        ? `transform ${ms}ms cubic-bezier(.3,0,.2,1)`
        : "none";
      fill.style.transform = `scaleX(${part.toFixed(3)})`;
    },
    level = () => {
      box.classList.add("level");
    };
  let left = 0,
    done = false,
    rang = false;
  const stop = tally(
    box.querySelector(".paid span span"),
    0,
    gain.coins,
    quiet ? 0 : 650,
    (k) => {
      // A few clinks, however many coins there are.
      if (performance.now() > left && gain.coins && (k < 1 || quiet)) {
        left = performance.now() + 85;
        sound("coin", 0.16 + 0.1 * k, 0.94 + 0.22 * k);
      }
    },
  );
  const ring = () => rang || ((rang = true), sound("level", 0.55));
  const end = () => {
    if (done) return;
    done = true;
    timers.forEach(clearTimeout);
    stop();
    removeEventListener("pointerdown", end, true);
    removeEventListener("keydown", end, true);
    if (!root.contains(box)) return;
    if (gain.levelUp) (ring(), level());
    slide(to.part, 0);
    box.classList.add("done");
    root.lastElementChild.textContent = `You earned ${many(gain.coins, "coin")}.${gain.levelUp ? ` You reached level ${gain.level}.${news.length ? ` You can now buy: ${news.map((u) => u.name).join(", ")}.` : ""}` : ""}`;
  };
  if (gain.levelUp) {
    at(260, () => slide(1, 640));
    at(920, () => (ring(), level(), slide(0, 0)));
    at(1000, () => slide(to.part, 480));
    at(1500, end);
  } else {
    at(260, () => slide(to.part, 760));
    at(1040, end);
  }
  addEventListener("pointerdown", end, true);
  addEventListener("keydown", end, true);
  return end;
}
