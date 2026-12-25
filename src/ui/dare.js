import { app } from "../app.js";
import { $, clock, closeModal, esc, modal, toast } from "./kit.js";
import { course } from "./labels.js";
import { send } from "./share.js";
import { register } from "../../shared/courses.js";
// "Beat my time": a link that opens the same course with the sender's ghost on it.
export async function dare(run) {
  const r = await app.net.request("dare", {
    ghost: Int16Array.from(run.at).buffer,
    splits: run.splits,
  });
  if (r.error) return toast(r.error);
  send(
    "Beat my time",
    `I ran ${course(run.id).name} in ${clock(run.time)} in HEADLONG. Beat my ghost:`,
    `${location.origin}/?race=${r.code}`,
  );
}
export async function openRace(code) {
  const r = await app.net.request("race", { code });
  if (r.error) return toast(r.error);
  if (r.plan) register(r.plan);
  const c = course(r.course);
  if (!c) return toast("That race is not there any more.");
  const m = modal(
    `<div class="dare"><small>A challenge from ${esc(r.name)}</small><h2>${esc(c.name)}</h2><strong>${clock(r.time)}</strong><p>Their ghost runs the course with you. Finish before it does.</p><div class="row"><button class="go" id="accept">Race the ghost</button><button id="decline">Not now</button></div></div>`,
  );
  $("#accept", m).onclick = () => {
    app.rival = { ...r, course: c.id };
    closeModal();
    app.enter("trial", r.plan ? { plan: r.plan } : { map: r.course });
  };
  $("#decline", m).onclick = closeModal;
}
