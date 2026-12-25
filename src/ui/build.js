import { app } from "../app.js";
import { $, $$, esc, store, toast } from "./kit.js";
import { panel } from "./panel.js";
import { send } from "./share.js";
import { buildCourse, register } from "../../shared/courses.js";
import { MOST, PIECES, SKIES, tidyPlan } from "../../shared/plans.js";
// The course builder: stretches in a row, seen from above, tried out at once and
// published under a link.
const POWER = ["Easy", "Medium", "Hard"];
const FIRST = {
  name: "",
  sky: "lakeside",
  seed: 1,
  list: [
    ["logs", 0],
    ["doors", 0],
    ["springs", 0],
  ],
};
const read = (k, or) => {
  try {
    return JSON.parse(store(k)) ?? or;
  } catch {
    return or;
  }
};
export function openBuilder(start) {
  let plan = tidyPlan(start || read("plan", null) || FIRST) || tidyPlan(FIRST),
    adding = false;
  if (plan.name === "My course") plan.name = "";
  const box = panel(
    "build",
    "Course builder",
    `<h2>Build a course</h2><div class="plan"><div class="left"><label for="pname">Name</label><input id="pname" maxlength="24" placeholder="My course"><div class="skies"></div><ol class="steps"></ol><div class="stock"></div></div>
    <figure><canvas width="240" height="640" aria-label="The course from above"></canvas><figcaption></figcaption></figure></div>
    <footer class="row"><button id="ptest" class="go">Test run</button><button id="prace">Race bots</button><button id="pshare">Publish</button></footer>
    <form class="open"><label for="pcode">Play a course by its code</label><div class="row"><input id="pcode" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="CODE"><button>Open</button></div></form><div class="mine"></div>`,
  );
  $("#pname", box).value = plan.name;
  $("#pname", box).oninput = (e) => ((plan.name = e.target.value), save());
  const full = () => tidyPlan({ ...plan, by: store("name") || "" }),
    save = () => store("plan", JSON.stringify(plan));
  function draw() {
    save();
    $(".skies", box).innerHTML =
      `<div class="seg" role="group" aria-label="Sky">${Object.entries(SKIES)
        .map(
          ([id, t]) =>
            `<button data-sky="${id}" class="${plan.sky === id ? "on" : ""}" aria-pressed="${plan.sky === id}">${t}</button>`,
        )
        .join("")}</div>`;
    $(".steps", box).innerHTML =
      plan.list
        .map(
          ([id, k], i) =>
            `<li><span><b>${PIECES[id].name}</b><small>${PIECES[id].text}</small></span><button data-power="${i}" class="p${k}">${POWER[k]}</button><button data-up="${i}" aria-label="Move up" ${i ? "" : "disabled"}>↑</button><button data-cut="${i}" aria-label="Remove">×</button></li>`,
        )
        .join("") +
      (plan.list.length < MOST
        ? `<li class="more"><button id="padd">${adding ? "Close" : "+ Add a stretch"}</button></li>`
        : '<li class="more"><small>Eight stretches are the most.</small></li>');
    $(".stock", box).innerHTML = adding
      ? Object.entries(PIECES)
          .map(
            ([id, p]) =>
              `<button data-add="${id}"><b>${p.name}</b><small>${p.text}</small></button>`,
          )
          .join("")
      : "";
    const none = !plan.list.length;
    for (const id of ["ptest", "prace", "pshare"])
      $("#" + id, box).disabled = none;
    map();
    $$("[data-sky]", box).forEach(
      (b) => (b.onclick = () => ((plan.sky = b.dataset.sky), draw())),
    );
    $$("[data-power]", box).forEach(
      (b) =>
        (b.onclick = () => {
          const s = plan.list[+b.dataset.power];
          s[1] = (s[1] + 1) % 3;
          draw();
        }),
    );
    $$("[data-up]", box).forEach(
      (b) =>
        (b.onclick = () => {
          const i = +b.dataset.up;
          plan.list.splice(i - 1, 0, plan.list.splice(i, 1)[0]);
          draw();
        }),
    );
    $$("[data-cut]", box).forEach(
      (b) => (b.onclick = () => (plan.list.splice(+b.dataset.cut, 1), draw())),
    );
    $$("[data-add]", box).forEach(
      (b) =>
        (b.onclick = () => {
          if (plan.list.length >= MOST) return;
          plan.list.push([b.dataset.add, 0]);
          app.audio.play("wood01", 0.5);
          if (plan.list.length >= MOST) adding = false;
          draw();
        }),
    );
    if ($("#padd", box))
      $("#padd", box).onclick = () => ((adding = !adding), draw());
  }
  // The real course, seen from above with the start at the bottom.
  function map() {
    const c = $("canvas", box),
      x = c.getContext("2d");
    x.clearRect(0, 0, c.width, c.height);
    const p = full();
    if (!p) return void ($("figcaption", box).textContent = "Empty");
    const course = buildCourse(register(p).id, p.seed, "clear", true),
      long = 4 - course.endZ,
      k = Math.min(c.width / 30, c.height / long),
      X = (v) => c.width / 2 + v * k,
      Z = (v) => c.height - (4 - v) * k,
      TINT = {
        rail: null,
        bark: null,
        deck: "#c99a63",
        crate: "#a97842",
        tramp: "#e8622a",
        shot: null,
        rock: "#8a7f73",
        dirt: "#9a7a52",
        bank: "#6d6153",
        steel: "#7e8b91",
        belt: "#4a555a",
        hedge: "#3f7a3c",
        lily: "#55a04a",
      };
    for (const q of course.parts) {
      const col = q.mat in TINT ? TINT[q.mat] : q.hit ? "#d8432f" : "#b9b2a2";
      if (!col) continue;
      x.fillStyle = col;
      const w = (q.shape === "box" ? q.s[0] : q.rot?.[2] ? q.h / 2 : q.r) * k,
        d = (q.shape === "box" ? q.s[2] : q.r) * k;
      if (q.shape === "box" || q.rot?.[2])
        x.fillRect(X(q.p[0]) - w, Z(q.p[2]) - d, w * 2, Math.max(1, d * 2));
      else {
        x.beginPath();
        x.arc(X(q.p[0]), Z(q.p[2]), Math.max(1, w), 0, 7);
        x.fill();
      }
    }
    x.fillStyle = "#e8622a";
    x.fillRect(X(-7), Z(course.finishZ) - 1, 14 * k, 3);
    $("figcaption", box).textContent = `${Math.round(-course.finishZ)} m`;
  }
  $("#ptest", box).onclick = () => (
    full(),
    app.enter("trial", { plan: full() })
  );
  $("#prace", box).onclick = () =>
    app.enter("solo", { plan: full(), settings: { mode: "single", bots: 11 } });
  $("#pshare", box).onclick = async (e) => {
    e.target.disabled = true;
    const r = await app.net.request("publish", { plan: full() });
    e.target.disabled = false;
    if (r.error) return toast(r.error);
    store(
      "built",
      JSON.stringify(
        [{ code: r.code, name: full().name }, ...read("built", [])].slice(
          0,
          12,
        ),
      ),
    );
    send(
      "Your course is out",
      `I built a HEADLONG course: ${full().name}. Come and race:`,
      `${location.origin}/?course=${r.code}`,
    );
  };
  $(".open", box).onsubmit = (e) => {
    e.preventDefault();
    openCourse($("#pcode", box).value);
  };
  const built = read("built", []);
  $(".mine", box).innerHTML = built.length
    ? `<h3>Published</h3>${built.map((b) => `<button data-mine="${esc(b.code)}">${esc(b.name)} <small>${esc(b.code)}</small></button>`).join("")}`
    : "";
  $$("[data-mine]", box).forEach(
    (b) => (b.onclick = () => openCourse(b.dataset.mine)),
  );
  draw();
}
// Someone else's course: race it, or against the clock.
export async function openCourse(code) {
  const r = await app.net.request("course", { code });
  if (r.error) return toast(r.error);
  const info = register(r.plan);
  if (!info) return toast("That course is not there any more.");
  const box = panel(
    "built",
    info.name,
    `<small>A course by ${esc(r.plan.by || "somebody")}</small><h2>${esc(info.name)}</h2><p>${esc(r.plan.list.map(([id]) => PIECES[id].name).join(", "))}.</p><div class="row"><button class="go" id="crace">Race bots</button><button id="cfriends">With friends</button></div><div class="row"><button id="ctrial">Against the clock</button><button id="ccopy">Change a copy</button></div>`,
  );
  $("#crace", box).onclick = () =>
    app.enter("solo", {
      plan: r.plan,
      settings: { mode: "single", bots: 11 },
    });
  $("#cfriends", box).onclick = () =>
    app.enter("create", { plan: r.plan, settings: { mode: "single" } });
  $("#ctrial", box).onclick = () => app.enter("trial", { plan: r.plan });
  $("#ccopy", box).onclick = () => openBuilder({ ...r.plan, name: "" });
}
