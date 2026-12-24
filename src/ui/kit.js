// Small helpers every screen uses.
export const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Names come from other players: always pass them through this.
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const store = (k, v) =>
  v === undefined
    ? localStorage.getItem("hl-" + k)
    : localStorage.setItem("hl-" + k, v);
export const clock = (s) =>
  s == null
    ? "–"
    : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
export const nth = (n) =>
  n +
  (n % 100 > 10 && n % 100 < 14
    ? "th"
    : ["th", "st", "nd", "rd"][n % 10] || "th");

let toastTimer;
export function toast(text) {
  const el = $("#toast");
  el.textContent = text;
  el.className = "on";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ""), 3200);
}

let onClose = null;
// Opens a dialog. `html` is trusted markup: escape anything that is not.
export function modal(html, { wide = false, closed = null } = {}) {
  closeModal();
  const m = $("#modal");
  m.innerHTML = `<div class="sheet${wide ? " wide" : ""}" role="dialog" aria-modal="true"><button class="x" aria-label="Close">×</button>${html}</div>`;
  m.className = "on";
  onClose = closed;
  $(".x", m).onclick = closeModal;
  // A handler that returns false would cancel every click inside.
  m.onclick = (e) => {
    if (e.target === m) closeModal();
  };
  return $(".sheet", m);
}
export function closeModal() {
  const m = $("#modal"),
    done = onClose;
  onClose = null;
  m.className = "";
  m.innerHTML = "";
  done?.();
}
addEventListener("keydown", (e) => e.key === "Escape" && closeModal());
