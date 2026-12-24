// Keyboard + mouse, touch and gamepad all feed one input object.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.yaw = Math.PI;
    this.pitch = 0.3;
    this.active = false;
    this.sens = parseFloat(localStorage.getItem("hl-sens")) || 1;
    this.stick = { x: 0, y: 0 };
    this.jump = this.dive = false;
    // Football: buttons that are held, and those pressed since the last tick.
    this.football = false;
    this.held = { kick: false, burst: false };
    this.pass = this.lob = false;
    this.steer = null;
    this.touch = matchMedia("(pointer: coarse)").matches;
    this.onShove = this.onEmote = this.onNext = () => {};
    addEventListener("keydown", (e) => {
      if (e.target.closest?.("input")) return;
      // Tracked even while a round loads, so a key already held still counts.
      if (!e.ctrlKey && !e.metaKey && !e.altKey) this.keys.add(e.code);
      if (!this.active) return;
      if (
        ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
          e.code,
        )
      )
        e.preventDefault();
      if (e.repeat) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "Space") this.jump = true;
      if (e.code === "KeyQ") this.dive = true;
      if (e.code === "KeyF" || e.code === "KeyE") this.onShove();
      if (e.code === "KeyT") this.onEmote();
      if (e.code === "Tab") (e.preventDefault(), this.onNext());
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => {
      this.keys.clear();
      this.held.kick = this.held.burst = false;
      this.stick = { x: 0, y: 0 };
    });
    canvas.addEventListener(
      "click",
      () =>
        this.active &&
        !this.touch &&
        canvas.requestPointerLock?.()?.catch?.(() => {}),
    );
    let drag = null;
    canvas.addEventListener("mousedown", (e) => {
      if (!this.active) return;
      if (document.pointerLockElement) {
        if (e.button === 0) this.onShove();
        if (e.button === 2) this.dive = true;
      } else drag = [e.clientX, e.clientY];
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("mouseup", () => (drag = null));
    addEventListener("mousemove", (e) => {
      if (!this.active) return;
      if (document.pointerLockElement) this.look(e.movementX, e.movementY);
      else if (drag) {
        this.look(e.clientX - drag[0], e.clientY - drag[1]);
        drag = [e.clientX, e.clientY];
      }
    });
    let look = null;
    canvas.addEventListener(
      "touchstart",
      (e) =>
        (look ||= {
          id: e.changedTouches[0].identifier,
          x: e.changedTouches[0].clientX,
          y: e.changedTouches[0].clientY,
        }),
      { passive: true },
    );
    canvas.addEventListener(
      "touchmove",
      (e) => {
        for (const t of e.changedTouches)
          if (look && t.identifier === look.id && this.active) {
            this.look((t.clientX - look.x) * 1.7, (t.clientY - look.y) * 1.7);
            look.x = t.clientX;
            look.y = t.clientY;
          }
      },
      { passive: true },
    );
    const end = (e) =>
      [...e.changedTouches].some((t) => t.identifier === look?.id) &&
      (look = null);
    canvas.addEventListener("touchend", end);
    canvas.addEventListener("touchcancel", end);
  }
  look(dx, dy) {
    this.yaw -= dx * 0.0024 * this.sens;
    this.pitch = Math.max(
      -0.25,
      Math.min(1.15, this.pitch + dy * 0.0018 * this.sens),
    );
  }
  bindTouch(root) {
    this.stick = { x: 0, y: 0 };
    const pad = root.querySelector(".stick"),
      knob = pad?.firstElementChild;
    if (!pad) return;
    const move = (e) => {
      e.preventDefault();
      const t = e.targetTouches[0],
        b = pad.getBoundingClientRect(),
        r = b.width / 2;
      let x = (t.clientX - b.left - r) / r,
        y = (t.clientY - b.top - r) / r;
      const l = Math.hypot(x, y);
      if (l > 1) ((x /= l), (y /= l));
      this.stick = { x, y };
      knob.style.transform = `translate(${x * r * 0.6}px,${y * r * 0.6}px)`;
    };
    pad.addEventListener("touchstart", move, { passive: false });
    pad.addEventListener("touchmove", move, { passive: false });
    const up = () => (
      (this.stick = { x: 0, y: 0 }),
      (knob.style.transform = "")
    );
    pad.addEventListener("touchend", up);
    pad.addEventListener("touchcancel", up);
    const hit = (s, fn) =>
      root
        .querySelector(s)
        ?.addEventListener("touchstart", (e) => (e.preventDefault(), fn()), {
          passive: false,
        });
    const hold = (s, k) => {
      const b = root.querySelector(s),
        set = (on) => ((this.held[k] = on), b.classList.toggle("held", on));
      this.held[k] = false;
      if (!b) return;
      b.addEventListener("touchstart", (e) => (e.preventDefault(), set(true)), {
        passive: false,
      });
      for (const e of ["touchend", "touchcancel"])
        b.addEventListener(e, () => set(false));
    };
    if (this.football) (hold(".t-jump", "kick"), hold(".t-burst", "burst"));
    hit(".t-jump", () => (this.jump = true));
    hit(".t-dive", () => (this.dive = true));
    hit(".t-shove", () => this.onShove());
  }
  sample() {
    const k = this.keys,
      on = (...c) => (c.some((x) => k.has(x)) ? 1 : 0);
    let f = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown") - this.stick.y,
      s = on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft") + this.stick.x,
      jump = this.jump,
      dive = this.dive;
    const g = navigator.getGamepads?.()[0];
    if (g) {
      const dz = (v) => (Math.abs(v) > 0.18 ? v : 0),
        b = (i) => g.buttons[i]?.pressed;
      f -= dz(g.axes[1]);
      s += dz(g.axes[0]);
      this.look(dz(g.axes[2]) * 13, dz(g.axes[3]) * 9);
      if (b(0) && !this.g0) jump = true;
      if (b(1) && !this.g1) dive = true;
      if (b(2) && !this.g2) this.onShove();
      if (b(5) && !this.g5) this.onNext();
      this.padKick = b(0);
      this.padBurst = b(7) || b(6) || b(4);
      this.g5 = b(5);
      this.g0 = b(0);
      this.g1 = b(1);
      this.g2 = b(2);
    }
    const pass = this.pass;
    this.jump = this.dive = this.pass = false;
    if (!this.active) return { x: 0, z: 0, jump: false, dive: false };
    // The camera stands beside the pitch and never turns.
    if (this.football) this.yaw = Math.PI;
    const l = Math.max(1, Math.hypot(f, s)),
      sy = Math.sin(this.yaw),
      cy = Math.cos(this.yaw);
    const out = {
      x: +((sy * f - cy * s) / l).toFixed(3),
      z: +((cy * f + sy * s) / l).toFixed(3),
      jump,
      dive,
    };
    if (this.football)
      Object.assign(out, {
        kick: !!(on("Space") || this.held.kick || (g && this.padKick)),
        burst: !!(
          on("ShiftLeft", "ShiftRight") ||
          this.held.burst ||
          (g && this.padBurst)
        ),
        pass,
        lob: dive,
      });
    return (this.steer = out);
  }
}
