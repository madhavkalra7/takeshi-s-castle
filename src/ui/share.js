import { app, touch } from "../app.js";
import { $, modal, toast } from "./kit.js";
// The phone's own share menu where there is one, otherwise links to copy.
const link = (code) =>
  location.origin + "/" + (code ? `?room=${encodeURIComponent(code)}` : "");
async function native(data) {
  if (!navigator.share || !touch()) return false;
  if (data.files && !navigator.canShare?.(data)) delete data.files;
  try {
    await navigator.share(data);
    return true;
  } catch (e) {
    // Closing the share menu is an answer too.
    return e.name === "AbortError";
  }
}
export async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
    return true;
  } catch {
    return false;
  }
}
function dialog(title, text, url) {
  const m =
    modal(`<h2>${title}</h2><p>Send this link. It opens the game${url.includes("room=") ? " in your room" : ""}.</p>
    <input id="link" readonly aria-label="Link" value="${url}">
    <div class="row"><button class="go" id="copylink">Copy link</button><a class="button" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}">WhatsApp</a></div>`);
  $("#link", m).onfocus = (e) => e.target.select();
  $("#copylink", m).onclick = async () => {
    if (await copy(url, "Link copied.")) return;
    $("#link", m).focus();
    toast("Select the link and copy it.");
  };
}
export async function invite() {
  const { code } = app.lobby,
    text = `Race me in HEADLONG. Room ${code}:`;
  if (!(await native({ title: "HEADLONG", text, url: link(code) })))
    dialog("Invite friends", text, link(code));
}
// Any link of the game with a few words.
export async function send(title, text, url) {
  if (!(await native({ title: "HEADLONG", text, url })))
    dialog(title, text, url);
}
// A film of the last fall. Phones hand it to WhatsApp or Instagram themselves.
export async function film(file, text) {
  if (
    navigator.canShare?.({ files: [file] }) &&
    (await native({
      title: "HEADLONG",
      text: `${text} ${link()}`,
      files: [file],
    }))
  )
    return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast("Clip saved.");
}
// A result, with a picture when the podium has just taken one.
export async function boast(text, photo) {
  const files = photo && [
    new File([photo], "headlong.jpg", { type: "image/jpeg" }),
  ];
  if (await native({ title: "HEADLONG", text, url: link(), files })) return;
  if (photo) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(photo);
    a.download = "headlong.jpg";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    return toast("Picture saved.");
  }
  dialog("Share", text, link());
}
