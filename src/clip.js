// Records the replay as a short film to share: the picture with its caption, and
// the sound of the game.
const TYPES = [
  "video/mp4;codecs=avc1.42E01F,mp4a.40.2",
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];
export const canFilm = () =>
  typeof MediaRecorder !== "undefined" &&
  !!HTMLCanvasElement.prototype.captureStream &&
  TYPES.some((t) => MediaRecorder.isTypeSupported(t));
export class Clip {
  // light: a slower device gets a smaller picture
  constructor(source, { title, name, light, audio }) {
    this.source = source;
    this.title = title;
    this.name = name;
    this.audio = audio;
    const k = (light ? 960 : 1280) / Math.max(source.width, source.height),
      even = (v) => Math.max(2, Math.round((v * k) / 2) * 2);
    this.canvas = document.createElement("canvas");
    this.canvas.width = even(source.width);
    this.canvas.height = even(source.height);
    this.pen = this.canvas.getContext("2d", { alpha: false });
    this.parts = [];
    this.began = performance.now();
    this.next = 0;
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)),
      stream = this.canvas.captureStream(30);
    this.type = type.split(";")[0];
    if (audio?.ctx && audio.out) {
      this.tap = audio.ctx.createMediaStreamDestination();
      audio.out.connect(this.tap);
      const [track] = this.tap.stream.getAudioTracks();
      if (track) stream.addTrack(track);
    }
    this.recorder = new MediaRecorder(stream, {
      mimeType: type,
      videoBitsPerSecond: light ? 2.5e6 : 5e6,
    });
    this.recorder.ondataavailable = (e) =>
      e.data.size && this.parts.push(e.data);
    this.draw();
    this.recorder.start(1000);
  }
  // Right after the game has drawn, while its picture is still there.
  frame(now) {
    if (this.done || now < this.next) return;
    this.next = now + 30;
    this.draw();
  }
  draw() {
    const { pen: c, canvas } = this,
      w = canvas.width,
      h = canvas.height,
      u = Math.min(w, h) / 100,
      bar = Math.round(h * 0.1);
    c.drawImage(this.source, 0, 0, w, h);
    c.fillStyle = "#05090a";
    c.fillRect(0, 0, w, bar);
    c.fillRect(0, h - bar, w, bar);
    c.textBaseline = "middle";
    c.fillStyle = "#f3efe6";
    c.font = `italic 800 ${u * 6}px "Barlow Condensed", sans-serif`;
    c.textAlign = "left";
    c.fillText("HEADLONG", u * 4, bar / 2);
    c.textAlign = "right";
    c.font = `600 ${u * 3.4}px "DM Sans", sans-serif`;
    c.fillText(location.host, w - u * 4, bar / 2);
    c.textAlign = "left";
    c.shadowColor = "rgba(0,0,0,.7)";
    c.shadowBlur = u * 2;
    c.font = `italic 800 ${u * 10}px "Barlow Condensed", sans-serif`;
    c.fillText(this.title, u * 4, h - bar - u * 13, w - u * 8);
    c.font = `600 ${u * 4.6}px "DM Sans", sans-serif`;
    c.fillText(this.name, u * 4, h - bar - u * 5, w - u * 8);
    c.shadowBlur = 0;
  }
  // -> File, or null when there is too little to see
  stop() {
    return (this.done ||= new Promise((ok) => {
      const long = performance.now() - this.began,
        end = () => {
          if (this.tap)
            try {
              this.audio.out.disconnect(this.tap);
            } catch {}
          const blob = new Blob(this.parts, { type: this.type });
          this.parts = [];
          ok(
            long > 1500 && blob.size > 2000
              ? new File(
                  [blob],
                  `headlong.${this.type.includes("mp4") ? "mp4" : "webm"}`,
                  { type: this.type },
                )
              : null,
          );
        };
      this.recorder.onstop = end;
      this.recorder.onerror = end;
      if (this.recorder.state === "inactive") end();
      else this.recorder.stop();
    }));
  }
}
