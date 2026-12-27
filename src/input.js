// Keyboard + mouse, touch and gamepad all feed one input object.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.yaw = Math.PI;
    this.pitch = 0.3;
    this.active = false;
    this.sens = parseFloat(localStorage.getItem("hl-sens")) || 1;
    this.flip = localStorage.getItem("hl-flip") === "1";
    this.buzz = localStorage.getItem("hl-buzz") !== "0";
    // The camera turns after the runner while nobody turns it by hand. Players
    // with a mouse have it off unless they ask for it.
    this.touch = matchMedia("(pointer: coarse)").matches;
    const auto = localStorage.getItem("hl-auto");
    this.auto = auto === null ? this.touch : auto === "1";
    this.follow = true;
    this.idle = 9;
    this.stick = { x: 0, y: 0 };
    this.jump = this.dive = false;
    // Football: buttons that are held, and those pressed since the last tick.
    this.football = false;
    this.held = { kick: false, burst: false, fire: false };
    // Games with a trigger: it is held, not tapped.
    this.gun = this.mouse = false;
    this.pass = this.lob = false;
    this.steer = null;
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
      this.onPad = null;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "Space") this.jump = true;
      if (e.code === "KeyQ") this.dive = true;
      if ((e.code === "KeyF" || e.code === "KeyE") && !this.gun) this.onShove();
      if (e.code === "KeyT") this.onEmote();
      if (e.code === "Tab") (e.preventDefault(), this.onNext());
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => {
      this.keys.clear();
      this.held.kick = this.held.burst = this.held.fire = this.mouse = false;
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
        if (e.button === 0) this.gun ? (this.mouse = true) : this.onShove();
        if (e.button === 2) this.dive = true;
      } else drag = [e.clientX, e.clientY];
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("mouseup", () => ((drag = null), (this.mouse = false)));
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
  // Turns after the runner, gently, and never when they come towards it.
  steerCamera(dt, p) {
    this.idle += dt;
    const pad = this.onPad;
    if (!(this.auto || pad) || !this.follow || this.football || !this.active)
      return;
    if (!p || p.stun > 0 || p.down > 0 || this.idle < 0.9) return;
    const v = Math.hypot(p.vx, p.vz);
    if (v < 2.5) return;
    const d = Math.atan2(p.vx, p.vz) - this.yaw,
      off = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(off) > 2) return;
    this.yaw += off * (1 - Math.exp(-dt * 0.9 * Math.min(1, v / 6)));
  }
  // A knock you can feel: strength 0 to 1, in milliseconds.
  rumble(k, ms) {
    if (!this.buzz) return;
    if (this.onPad)
      this.onPad.vibrationActuator
        ?.playEffect?.("dual-rumble", {
          duration: ms,
          strongMagnitude: k,
          weakMagnitude: k * 0.6,
        })
        ?.catch?.(() => {});
    else if (this.touch) navigator.vibrate?.(Math.round(ms * 0.2));
  }
  look(dx, dy) {
    if (dx || dy) this.idle = 0;
    if (this.flip) dy = -dy;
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
        r = pad.offsetWidth / 2;
      let x = (t.clientX - home.x) / r,
        y = (t.clientY - home.y) / r;
      const l = Math.hypot(x, y);
      if (l > 1) {
        // The ring comes along with a thumb that drifts away.
        if (l > 1.35) {
          home.x += (x - (x / l) * 1.35) * r;
          home.y += (y - (y / l) * 1.35) * r;
          put();
        }
        x /= l;
        y /= l;
      }
      // Nothing in the very middle, and full speed before the very edge.
      const m = Math.min(1, l),
        k = m < 0.14 ? 0 : Math.min(1, (m - 0.14) / 0.66) / m;
      this.stick = { x: x * k, y: y * k };
      knob.style.transform = `translate(${x * r * 0.6}px,${y * r * 0.6}px)`;
    };
    // The stick stands wherever the thumb lands in its corner of the screen.
    const home = { x: 0, y: 0 },
      put = () => {
        pad.style.translate = "none";
        const b = pad.getBoundingClientRect();
        pad.style.translate = `${home.x - b.left - b.width / 2}px ${home.y - b.top - b.height / 2}px`;
      },
      zone = root.querySelector(".reach"),
      down = (e) => {
        const t = e.targetTouches[0];
        home.x = t.clientX;
        home.y = t.clientY;
        put();
        pad.classList.add("held");
        move(e);
      },
      up = (e) => {
        if (e.targetTouches.length) return;
        this.stick = { x: 0, y: 0 };
        knob.style.transform = "";
        pad.style.translate = "";
        pad.classList.remove("held");
      };
    for (const el of [zone, pad]) {
      if (!el) continue;
      el.addEventListener("touchstart", down, { passive: false });
      el.addEventListener("touchmove", move, { passive: false });
      el.addEventListener("touchend", up);
      el.addEventListener("touchcancel", up);
    }
    const hit = (s, fn) =>
      root
        .querySelector(s)
        ?.addEventListener(
          "touchstart",
          (e) => (e.preventDefault(), this.rumble(0.2, 50), fn()),
          {
            passive: false,
          },
        );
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
    if (this.gun)
      return (
        hold(".t-shove", "fire"),
        hit(".t-dive", () => (this.dive = true))
      );
    if (this.football) (hold(".t-jump", "kick"), hold(".t-burst", "burst"));
    hit(".t-jump", () => (this.jump = true));
    hit(".t-dive", () => (this.dive = true));
    hit(".t-shove", () => this.onShove());
  }
  get firing() {
    const k = this.keys;
    return (
      this.active &&
      this.gun &&
      (this.mouse ||
        this.held.fire ||
        k.has("KeyF") ||
        k.has("KeyE") ||
        (this.gun === "still" && k.has("Space")) ||
        !!(this.onPad && this.padFire))
    );
  }
  sample() {
    const k = this.keys,
      on = (...c) => (c.some((x) => k.has(x)) ? 1 : 0);
    let f = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown") - this.stick.y,
      s = on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft") + this.stick.x,
      jump = this.jump,
      dive = this.dive;
    const g = [...(navigator.getGamepads?.() || [])].find((x) => x?.connected);
    if (g) {
      // One round dead zone for both axes, so that slow turns stay smooth.
      const stick = (x = 0, y = 0, curve = 1) => {
          const l = Math.hypot(x, y);
          if (l < 0.16) return [0, 0];
          const m = Math.min(1, (l - 0.16) / 0.78) ** curve / l;
          return [x * m, y * m];
        },
        [lx, ly] = stick(g.axes[0], g.axes[1]),
        [rx, ry] = stick(g.axes[2], g.axes[3], 1.7),
        b = (i) => g.buttons[i]?.pressed;
      f -= ly;
      s += lx;
      this.look(rx * 17, ry * 12);
      if (lx || ly || g.buttons.some((x) => x.pressed)) this.onPad = g;
      if (b(0) && !this.g0) jump = true;
      if (b(1) && !this.g1) dive = true;
      if (b(2) && !this.g2 && !this.gun) this.onShove();
      this.padFire = b(2) || b(7) || b(5);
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
