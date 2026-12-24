import { $, $$, toast } from "./kit.js";
import { CATALOG, PLAIN, item } from "../../shared/catalog.js";
import { icon, picture } from "./icons.js";
import { calm, panel } from "./panel.js";
import { chip, tally } from "./rewards.js";
import { many, number, offer } from "./rules.js";

const TABS = { colour: "Colour", hat: "Hat", dance: "Dance" };
const coins = (n) => `${icon("coin")}<span>${number(n)}</span>`;

export function openWardrobe(app, { side = "left" } = {}) {
  let tab = "colour",
    tried = {},
    shown = app.profile,
    busy = false,
    note = null,
    open = true;
  const off = new AbortController(),
    on = (el, type, fn) =>
      el.addEventListener(type, fn, { signal: off.signal });
  const worn = () => app.profile?.look || PLAIN,
    look = () => ({ ...worn(), ...tried }),
    pick = () => look()[tab],
    dress = () => app.tryOn(Object.keys(tried).length ? look() : null);

  const box = panel(
    "dock",
    "Wardrobe",
    `<header><h2>Wardrobe</h2><div class="purse"></div></header>
    <div class="shelf"><div class="seg" role="tablist" aria-label="What to change">${Object.entries(
      TABS,
    )
      .map(
        ([k, name]) =>
          `<button role="tab" id="tab-${k}" data-tab="${k}" aria-controls="items">${name}</button>`,
      )
      .join("")}</div>
    <div class="items" id="items" role="tabpanel"></div>
    <footer><div class="about" aria-live="polite"><b></b><p></p></div><button class="act"></button></footer></div>
    <button class="turn" aria-label="Turn around">${icon("turn")}</button>`,
    () => {
      open = false;
      off.abort();
      clearInterval(watch);
      lens.free = null;
      lens.aim = 0;
      lens.turn = Math.atan2(Math.sin(lens.turn), Math.cos(lens.turn));
      app.dance(null);
      app.tryOn(null);
    },
  );
  const layer = $("#modal"),
    items = $(".items", box),
    act = $(".act", box);
  layer.classList.add(side);

  // The part of the screen the panel leaves free. Read only when that changes.
  const measure = () => {
    // A home stage that follows the panel (stageView below) leaves it more room.
    layer.classList.toggle("lens", performance.now() - lens.seen < 1000);
    const w = innerWidth,
      h = innerHeight,
      b = box.getBoundingClientRect(),
      top = $("header", box).getBoundingClientRect().bottom,
      low = $(".shelf", box).getBoundingClientRect().top;
    lens.free =
      w < h
        ? { x: 0, y: top, w, h: low - top }
        : side === "left"
          ? { x: b.right, y: 0, w: w - b.right, h }
          : { x: 0, y: 0, w: b.left, h };
    lens.w = w;
    lens.h = h;
  };

  const says = (i, d) =>
    ({
      worn: `${icon("tick")}${tab === "dance" ? "In use" : "Wearing"}`,
      own: i.price ? "Yours" : "Free",
      level: `${icon("lock")}Level ${i.level}`,
    })[d.state] || (i.price ? coins(i.price) : "Free");
  function drawItems() {
    items.setAttribute("aria-labelledby", "tab-" + tab);
    items.innerHTML = `<div class="tiles" role="radiogroup" aria-label="${TABS[tab]}">${CATALOG[
      tab
    ]
      .map((i) => {
        const d = offer(app.profile, tab, i.id),
          on = i.id === pick();
        return `<button class="tile ${d.state}" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-id="${i.id}">${picture(tab, i.id)}<b>${i.name}</b><small>${says(i, d)}</small></button>`;
      })
      .join("")}</div>`;
  }
  function drawDeal() {
    const i = item(tab, pick()),
      d = offer(app.profile, tab, i.id),
      dance = tab === "dance",
      [text, hint] = {
        wait: ["Not connected", "Your items appear once the server answers."],
        worn: [
          dance ? "Your dance" : "Wearing it",
          dance ? "You do this on the podium." : "This is what everyone sees.",
        ],
        own: [
          dance ? "Use this dance" : "Wear",
          i.price ? "It is yours already." : "Free for everyone.",
        ],
        level: [
          `Reach level ${d.need}`,
          `You are level ${app.profile?.level}. Then it costs ${number(i.price)} coins.`,
        ],
        poor: [
          `${many(d.need, "coin")} short`,
          "Every round pays coins. The daily challenge pays extra.",
        ],
        buy: [
          `Buy for ${number(i.price)}`,
          `You will have ${many(d.left, "coin")} left.`,
        ],
      }[d.state],
      can = d.state === "buy" || d.state === "own";
    $(".about b", box).textContent = i.name;
    $(".about p", box).textContent = note?.text || hint;
    $(".about p", box).classList.toggle("bad", !!note?.bad);
    act.innerHTML = busy
      ? "One moment…"
      : `${d.state === "worn" ? icon("tick") : d.state === "level" ? icon("lock") : d.state === "buy" ? icon("coin") : ""}<span>${text}</span>`;
    act.className = "act" + (can && !busy ? " go" : "");
    act.setAttribute("aria-disabled", !can || busy);
  }
  function draw() {
    shown = app.profile;
    $(".purse", box).innerHTML = chip(app);
    const inside = items.contains(document.activeElement);
    drawItems();
    if (inside) $("[aria-checked=true]", items)?.focus({ preventScroll: true });
    drawDeal();
  }
  function choose(id, focus) {
    note = null;
    if (id === worn()[tab]) delete tried[tab];
    else tried[tab] = id;
    for (const b of $$(".tile", items)) {
      const on = b.dataset.id === id;
      b.setAttribute("aria-checked", on);
      b.tabIndex = on ? 0 : -1;
      if (on) {
        b.scrollIntoView({ block: "nearest" });
        if (focus) b.focus();
      }
    }
    drawDeal();
    app.audio.play("click", 0.4);
    if (tab === "dance") app.dance(id, true);
    else dress();
  }
  function show(kind, focus) {
    if (tab === "dance" && kind !== "dance") app.dance(null);
    tab = kind;
    note = null;
    for (const b of $$("[data-tab]", box)) {
      const on = b.dataset.tab === kind;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on);
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    }
    drawItems();
    drawDeal();
    items.scrollTop = 0;
    $("[aria-checked=true]", items)?.scrollIntoView({ block: "nearest" });
    if (kind === "dance") app.dance(pick(), true);
  }
  async function take() {
    const kind = tab,
      id = pick(),
      had = app.profile?.coins,
      buying = offer(app.profile, kind, id).state === "buy";
    if (act.getAttribute("aria-disabled") === "true") return;
    busy = true;
    drawDeal();
    const r = buying
      ? await app.net.request("buy", { kind, id })
      : await app.net.request("wear", { look: { ...worn(), [kind]: id } });
    busy = false;
    if (r.profile) app.set(r.profile);
    // Closed while the server was thinking: it still counts, so say so.
    if (!open)
      return (
        (r.error || buying) &&
        toast(r.error || `${item(kind, id).name} is yours.`)
      );
    if (r.error) note = { text: r.error, bad: true };
    else {
      delete tried[kind];
      note = {
        text: buying ? "It is yours, and you are wearing it." : "Done.",
      };
      if (kind === "dance") note.text = "This is your dance now.";
      app.audio.play(buying ? "coin" : "click", 0.5);
      if (buying) {
        app.audio.play("coin", 0.3, 1.12, null, 0.09);
        app.dance(kind === "dance" ? id : "cheer", kind === "dance");
      }
      dress();
    }
    draw();
    if (buying && !r.error)
      tally($(".coins b", box), had, app.profile.coins, 500);
  }

  on($(".seg", box), "click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) (app.audio.play("click", 0.4), show(b.dataset.tab));
  });
  on($(".seg", box), "keydown", (e) => {
    const all = Object.keys(TABS),
      at = all.indexOf(tab),
      to = {
        ArrowRight: all[(at + 1) % all.length],
        ArrowLeft: all.at(at - 1),
        Home: all[0],
        End: all.at(-1),
      }[e.key];
    if (to) (e.preventDefault(), show(to, true));
  });
  on(items, "click", (e) => {
    const b = e.target.closest(".tile");
    if (b) choose(b.dataset.id);
  });
  on(items, "keydown", (e) => {
    const all = $$(".tile", items),
      at = all.indexOf(document.activeElement);
    if (at < 0) return;
    const wide = all.filter((b) => b.offsetTop === all[0].offsetTop).length,
      to = {
        ArrowRight: at + 1,
        ArrowLeft: at - 1,
        ArrowDown: at + wide,
        ArrowUp: at - wide,
        Home: 0,
        End: all.length - 1,
      }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (all[to]) choose(all[to].dataset.id, true);
  });
  on(act, "click", take);
  on($(".turn", box), "click", () => (lens.aim += Math.PI));
  // Beside the panel, a drag turns the contestant and a tap makes them dance.
  let drag = null;
  layer.onclick = null;
  on(layer, "pointerdown", (e) => {
    if (e.target !== layer) return;
    drag = { x: e.clientX, far: 0 };
    layer.setPointerCapture(e.pointerId);
  });
  on(layer, "pointermove", (e) => {
    if (!drag) return;
    lens.aim += (e.clientX - drag.x) * 0.011;
    drag.far += Math.abs(e.clientX - drag.x);
    drag.x = e.clientX;
  });
  on(layer, "pointerup", () => {
    if (drag?.far < 6) app.dance(look().dance, tab === "dance");
    drag = null;
  });
  on(layer, "pointercancel", () => (drag = null));
  on(window, "resize", measure);

  draw();
  show(tab);
  measure();
  // The profile can arrive or change while the panel is open.
  const watch = setInterval(() => {
    if (app.profile !== shown && !busy) (dress(), draw());
    if (performance.now() - lens.seen < 1000 !== layer.matches(".lens"))
      measure();
  }, 400);
}

// The home stage around an open wardrobe ------------------------------------
const lens = { free: null, w: 1, h: 1, k: 0, aim: 0, turn: 0, seen: -1e9 };
const smooth = (k) => k * k * (3 - 2 * k);
// Call once per frame on the home stage, right after its camera is placed.
// While the wardrobe is open it moves that camera so the contestant stands in
// the middle of the free part of the screen. Returns how far to turn them.
export function stageView(camera, dt, [x, y, z] = [-1.15, 2.4, -6.4]) {
  const now = performance.now();
  // Not called for a while: ease in from the home view again.
  if (now - lens.seen > 500) lens.k = 0;
  lens.seen = now;
  const near = 1 - Math.exp(-(calm() ? 60 : 7) * dt);
  lens.k += ((lens.free ? 1 : 0) - lens.k) * near;
  lens.turn += (lens.aim - lens.turn) * near;
  if (lens.free) lens.last = lens.free;
  if (lens.k < 0.003) {
    lens.k = 0;
    return 0;
  }
  const r = lens.last,
    k = smooth(lens.k),
    t = Math.tan((camera.fov * Math.PI) / 360),
    // Far enough for a hat on top and for arms thrown wide.
    far = Math.max(
      2.25,
      (Math.max(2.4 / (0.94 * r.h), 1.75 / (0.96 * r.w)) * lens.h) / (2 * t),
    ),
    nx = (2 * (r.x + r.w / 2)) / lens.w - 1,
    ny = 1 - (2 * (r.y + r.h / 2)) / lens.h,
    rise = 0.28,
    pitch = Math.atan(ny * t) + Math.atan(rise / far),
    aside =
      nx * camera.aspect * t * (far * Math.cos(pitch) + rise * Math.sin(pitch)),
    home = (lens.home ||= {
      p: camera.position.clone(),
      q: camera.quaternion.clone(),
    });
  home.p.copy(camera.position);
  home.q.copy(camera.quaternion);
  const cy = y + 1.08 + rise;
  camera.position.set(x + aside, cy, z - far);
  camera.lookAt(x + aside, cy - Math.sin(pitch), z - far + Math.cos(pitch));
  camera.position.lerp(home.p, 1 - k);
  camera.quaternion.slerp(home.q, 1 - k);
  // Face the lens, a little to one side, plus whatever the player turned.
  return k * (lens.turn - Math.atan(aside / far) - 0.06);
}
