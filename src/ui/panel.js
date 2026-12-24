import "./panels.css";
import { $, $$, modal } from "./kit.js";

export const calm = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

// A dialog that keeps the keyboard inside while it is open and hands the focus
// back when it closes. `name` becomes a class (and "for-name" on the layer
// behind it), `label` is what is read aloud.
export function panel(name, label, html, closed) {
  let before = document.activeElement;
  const ui = $("#ui"),
    tab = (e) => {
      if (e.key !== "Tab") return;
      const all = $$("button, input, a[href], [tabindex='0']", box).filter(
          (b) => !b.disabled && b.tabIndex >= 0 && b.offsetParent,
        ),
        at = document.activeElement,
        next = e.shiftKey
          ? (at === all[0] || !box.contains(at) || at === box) && all.at(-1)
          : (at === all.at(-1) || !box.contains(at)) && all[0];
      if (next) (e.preventDefault(), next.focus());
    };
  const box = modal(html, {
    closed() {
      removeEventListener("keydown", tab, true);
      ui.inert = false;
      closed?.();
      if (before?.isConnected) before.focus({ preventScroll: true });
    },
  });
  // Opened from another panel, which has just closed and passed the focus on.
  if (!before?.isConnected) before = document.activeElement;
  box.classList.add("panel", name);
  $("#modal").classList.add("for-" + name);
  box.setAttribute("aria-label", label);
  box.tabIndex = -1;
  ui.inert = true;
  addEventListener("keydown", tab, true);
  box.focus({ preventScroll: true });
  return box;
}
