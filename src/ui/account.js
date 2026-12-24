import { $, closeModal, esc, toast } from "./kit.js";
import { cleanLook } from "../../shared/catalog.js";
import { GOOGLE, bust } from "./icons.js";
import { panel } from "./panel.js";
import { chip } from "./rewards.js";
import { many, readCode } from "./rules.js";

const HIDDEN = "••••-••••-••••-••••";

export function openAccount(app) {
  let seen = false,
    typed = "";
  const box = panel("account", "Your account", '<div class="page"></div>'),
    page = $(".page", box),
    find = (s) => $(s, page);
  const canSend = () =>
    !!navigator.share && matchMedia("(pointer: coarse)").matches;
  const goods = (p) =>
    p
      ? [
          `level ${p.level}`,
          many(p.coins, "coin"),
          many(
            Object.values(p.owned || {}).reduce((n, l) => n + l.length, 0),
            "bought item",
          ),
        ]
      : [];
  // Worth asking twice before this account leaves the device?
  const worth = (p) => !!p && (p.coins > 0 || p.xp > 0);
  const show = (html, focus) => {
    page.innerHTML = html;
    (focus ? find(focus) : box).focus({ preventScroll: true });
    $("#modal").scrollTop = 0;
  };
  async function copy() {
    try {
      await navigator.clipboard.writeText(app.code);
      toast("Code copied. Keep it somewhere safe.");
    } catch {
      // No clipboard here: show the code, selected, to copy by hand.
      if (!seen) reveal(true);
      const at = find(".code output");
      if (at) getSelection().selectAllChildren(at);
      toast("Copying is blocked here. Write the code down instead.");
    }
  }
  function reveal(on) {
    seen = on;
    const out = find(".code output"),
      b = find(".look");
    if (!out) return;
    out.textContent = on ? app.code : HIDDEN;
    out.classList.toggle("off", !on);
    b.textContent = on ? "Hide" : "Show code";
    b.setAttribute("aria-pressed", on);
  }

  function home(problem, focus) {
    const p = app.profile,
      s = p?.stats;
    show(
      `<h2>Your account</h2>
      <section class="own">
        <p>${
          app.signedIn
            ? `You are signed in with Google${app.signedIn === "yes" ? "" : ` as <b>${esc(app.signedIn)}</b>`}. Sign in on any other device to find the same coins, level and outfits there.`
            : `${app.google ? "Sign in with Google to find your coins, level and outfits on every device. As a guest, you have this player code" : "Your coins, level and outfits belong to this player code"}. Type it on another phone or computer to open the same account there. Anyone who has it can play as you.`
        }</p>
        ${app.google && !app.signedIn ? `<button class="google">${GOOGLE}Sign in with Google</button>` : ""}
        ${p ? `<div class="holds">${bust(cleanLook(p.look))}<p><b>${esc(p.name)}</b>${chip(app)}</p>${s ? `<small>${many(s.rounds, "round")}, ${many(s.wins, "win")}</small>` : ""}</div>` : ""}
        ${
          app.signedIn
            ? '<div class="pair"><button class="out">Sign out</button></div>'
            : app.code
              ? `<div class="code"><output aria-label="Player code"></output><button class="look">Show code</button></div>
        <div class="pair"><button class="copy">Copy</button>${canSend() ? '<button class="send">Send to myself</button>' : ""}</div>`
              : "<p><b>You get your code when you play your first round.</b></p>"
        }
      </section>
      <section class="other">
        <form novalidate><label for="other-code">I have a code</label>
        <div class="pair entry"><input id="other-code" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="XXXX-XXXX-XXXX-XXXX" aria-describedby="other-hint" value="${esc(typed)}"><button>Use it</button></div>
        <p id="other-hint" class="fine" aria-live="polite">This replaces the account now on this device${app.signedIn ? "" : ", so save its code first"}.</p></form>
        <button class="erase">Delete my data</button>
        ${app.durable === false ? '<p class="fine">This server keeps accounts only until it restarts. This device has its own copy and brings yours back the next time you play.</p>' : ""}
      </section>`,
      focus,
    );
    if (find(".google")) find(".google").onclick = app.signIn;
    if (find(".out"))
      find(".out").onclick = async (e) => {
        e.target.disabled = true;
        await app.signOut();
        toast("Signed out. You are playing as a guest.");
        if (page.isConnected) home();
      };
    if (app.code && !app.signedIn) {
      reveal(seen);
      find(".look").onclick = () => reveal(!seen);
      find(".copy").onclick = copy;
      if (canSend())
        find(".send").onclick = () =>
          navigator
            .share({
              title: "HEADLONG",
              text: "My HEADLONG player code: " + app.code,
            })
            .catch(() => {});
    }
    const field = find("#other-code"),
      hint = find("#other-hint"),
      calm = hint.textContent,
      wrong = (text) => {
        hint.textContent = text || calm;
        hint.classList.toggle("bad", !!text);
        field.setAttribute("aria-invalid", !!text);
      };
    if (problem) wrong(problem);
    field.oninput = () => {
      // Tidied while typing at the end; left alone while fixing the middle.
      const r = readCode(field.value);
      if (field.selectionStart === field.value.length) field.value = r.text;
      typed = field.value;
      wrong(/never|long/.test(r.wrong) ? r.wrong : "");
    };
    find("form").onsubmit = (e) => {
      e.preventDefault();
      const r = readCode(field.value);
      typed = field.value = r.text;
      if (!r.ok)
        return (wrong(r.wrong || "Type your code first."), field.focus());
      if (r.text === app.code)
        return wrong("That is the code this device already uses.");
      if (worth(app.profile)) swap(r.text);
      else use(r.text);
    };
    find(".erase").onclick = erase;
  }

  // Both ways to lose an account ask first.
  function swap(code) {
    const p = app.profile;
    show(
      `<h2>Switch accounts?</h2>
      <p><b>${esc(p.name)}</b> leaves this device: ${goods(p).join(", ")}. You can only come back to it ${app.signedIn ? "by signing in with Google" : "with its code"}.</p>
      ${app.signedIn ? "" : '<div class="pair"><button class="copy">Copy its code first</button></div>'}
      <div class="pair"><button class="back">Stay here</button><button class="act go">Switch</button></div>`,
      ".back",
    );
    if (find(".copy")) find(".copy").onclick = copy;
    find(".back").onclick = () => home("", "#other-code");
    find(".act").onclick = () => use(code);
  }
  async function use(code) {
    const b = find(".act") || find("form button");
    b.disabled = true;
    b.textContent = "One moment…";
    const r = await app.useCode(code);
    if (!page.isConnected) return r?.error && toast(r.error);
    if (r?.error) return home(r.error, "#other-code");
    typed = "";
    seen = false;
    toast(app.profile ? `Welcome back, ${app.profile.name}.` : "Welcome back.");
    home();
  }
  function erase() {
    const p = app.profile;
    show(
      `<h2>Delete my data?</h2>
      <p>This deletes ${p ? `<b>${esc(p.name)}</b> for good: ${goods(p).join(", ")}` : "your account for good, with its coins, level and outfits"}, and your times on the daily board. Nobody can bring it back, not even with the code.</p>
      <label class="check"><input type="checkbox"> Yes, delete everything</label>
      <p class="bad" role="alert"></p>
      <div class="pair"><button class="back">Keep my account</button><button class="danger" disabled>Delete for good</button></div>`,
      ".back",
    );
    find(".back").onclick = () => home("", ".erase");
    find("input").onchange = (e) =>
      (find(".danger").disabled = !e.target.checked);
    find(".danger").onclick = async () => {
      const b = find(".danger");
      b.disabled = true;
      b.textContent = "Deleting…";
      const r = await app.forget();
      if (!r?.error) {
        toast("Your data is deleted. You start fresh.");
        return page.isConnected && closeModal();
      }
      if (!page.isConnected) return toast(r.error);
      find(".bad").textContent = r.error;
      b.disabled = false;
      b.textContent = "Delete for good";
    };
  }
  home();
}
