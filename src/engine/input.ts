export type Device = "kbm" | "gamepad";
export type AimMode = "mouse" | "stick" | "arrows";

export interface FrameInput {
  device: Device;
  // Continuous gameplay state
  moveX: number;
  moveZ: number;
  aimX: number;
  aimZ: number;
  aimMode: AimMode;
  /** True when an explicit aim direction is available (mouse, arrows or right stick). */
  aimActive: boolean;
  mouseX: number;
  mouseY: number;
  fireHeld: boolean;
  // Gameplay edges
  dashPressed: boolean;
  interactPressed: boolean;
  healPressed: boolean;
  hellfirePressed: boolean;
  inventoryPressed: boolean;
  pausePressed: boolean;
  /** Tab cycling in overlays: gamepad RB/RT = next, LB/LT = previous; keyboard E / Q. */
  tabNextPressed: boolean;
  tabPrevPressed: boolean;
  // UI edges
  navUp: boolean;
  navDown: boolean;
  navLeft: boolean;
  navRight: boolean;
  confirmPressed: boolean;
  backPressed: boolean;
  anyPressed: boolean;
  mouseMoved: boolean;
  // Meta
  gamepadConnected: boolean;
  gamepadName: string;
}

const DEADZONE = 0.24;
const NAV_REPEAT_DELAY = 0.38;
const NAV_REPEAT_RATE = 0.13;

function dz(v: number, dzv = DEADZONE): number {
  const a = Math.abs(v);
  if (a < dzv) return 0;
  return Math.sign(v) * Math.min(1, (a - dzv) / (1 - dzv));
}

function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  const tag = t.tagName;
  return (tag === "INPUT" && !t.matches("input.opt-range")) || tag === "TEXTAREA" || tag === "SELECT" || t.isContentEditable;
}

/**
 * Keyboard, mouse and gamepad input. `poll()` is called once per frame and returns
 * edge-triggered flags plus the current continuous state.
 */
export class Input {
  device: Device = "kbm";
  private keys = new Set<string>();
  private pressedKeys = new Set<string>();
  private mouse = {
    x: typeof window !== "undefined" ? window.innerWidth / 2 : 0,
    y: typeof window !== "undefined" ? window.innerHeight * 0.35 : 0,
    down: false,
    justDown: false,
    moved: false,
  };
  private gpPrev: boolean[] = [];
  private gpNow: boolean[] = [];
  private navPadPrev = { up: false, down: false, left: false, right: false };
  private gpName = "";
  private gpConnected = false;
  private suppressedNav = { up: false, down: false, left: false, right: false };
  private navHold = { up: 0, down: 0, left: 0, right: 0 };
  private navNext = { up: 0, down: 0, left: 0, right: 0 };
  private anyEdge = false;
  private gpRumbleOk = true;

  constructor() {
    window.addEventListener("keydown", (e) => {
      if (isTypingTarget(e.target)) {
        if (e.code === "Escape" || e.code === "Enter") (e.target as HTMLElement).blur();
        return;
      }
      // Menu confirmation is dispatched by poll(), including on focused native buttons.
      // Keep Tab native and let the modal handle its own boundaries.
      if (e.code === "Tab") {
        this.setDevice("kbm");
        return;
      }
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code) ||
          (["Enter", "NumpadEnter"].includes(e.code) && e.target instanceof Element &&
           e.target.closest("#ui button, #overlay button, input.opt-range"))) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.pressedKeys.add(e.code);
        this.anyEdge = true;
      }
      this.keys.add(e.code);
      this.setDevice("kbm");
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener("blur", () => {
      this.keys.clear();
      this.clearEdges();
      this.mouse.down = false;
    });

    window.addEventListener("mousemove", (e) => {
      const dx = e.clientX - this.mouse.x;
      const dy = e.clientY - this.mouse.y;
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 1.5) {
        this.mouse.moved = true;
        this.setDevice("kbm");
      }
    });

    window.addEventListener("mousedown", (e) => {
      if (isTypingTarget(e.target)) return;
      if (e.button === 0) {
        this.mouse.down = true;
        this.mouse.justDown = true;
        this.anyEdge = true;
        this.setDevice("kbm");
      }
    });

    window.addEventListener("mouseup", (e) => {
      if (e.button === 0) this.mouse.down = false;
    });

    window.addEventListener("contextmenu", (e) => {
      if (!isTypingTarget(e.target)) e.preventDefault();
    });

    window.addEventListener("gamepadconnected", () => {
      this.refreshGamepadMeta();
      if (this.gpConnected) this.setDevice("gamepad");
    });
    window.addEventListener("gamepaddisconnected", () => {
      this.refreshGamepadMeta();
      if (!this.gpConnected && this.device === "gamepad") this.setDevice("kbm");
    });
    this.refreshGamepadMeta();
    // A gamepad that is already connected when the game boots becomes the active device right
    // away, so prompts show gamepad buttons without needing a button press first.
    if (this.gpConnected) this.device = "gamepad";
  }

  private setDevice(d: Device): void {
    if (this.device === d) return;
    this.device = d;
    window.dispatchEvent(new CustomEvent("hc-device", { detail: d }));
  }

  private activeGamepad(): Gamepad | null {
    if (!navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    for (const p of pads) {
      if (p && p.connected) return p;
    }
    return null;
  }

  private refreshGamepadMeta(): void {
    const pad = this.activeGamepad();
    this.gpConnected = !!pad;
    this.gpName = pad ? pad.id : "";
  }

  /** A direction held across a screen transition must return to neutral before repeating. */
  suppressHeldNavigation(): void {
    Object.assign(this.suppressedNav, this.navPadPrev);
  }

  /** Drops buffered edge inputs (used when closing overlays or the dev console). */
  clearEdges(): void {
    this.suppressHeldNavigation();
    this.pressedKeys.clear();
    this.mouse.justDown = false;
    this.mouse.moved = false;
    this.anyEdge = false;
    // Keep buttons that are still held marked as "already down" so they do not fire a fresh edge.
    this.gpPrev = this.gpNow.slice();
  }

  get gamepadConnected(): boolean {
    return this.gpConnected;
  }

  get gamepadName(): string {
    return this.gpName;
  }

  rumble(strong = 0.6, weak = 0.4, ms = 110): void {
    if (!this.gpRumbleOk) return;
    try {
      const pad = this.activeGamepad() as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: unknown) => Promise<unknown> } }) | null;
      const act = pad?.vibrationActuator;
      if (act?.playEffect) {
        act.playEffect("dual-rumble", {
          startDelay: 0,
          duration: ms,
          strongMagnitude: strong,
          weakMagnitude: weak,
        })?.catch?.(() => {
          this.gpRumbleOk = false;
        });
      }
    } catch {
      this.gpRumbleOk = false;
    }
  }

  poll(dt: number): FrameInput {
    const pad = this.activeGamepad();
    const connected = !!pad;
    if (connected !== this.gpConnected || (pad && pad.id !== this.gpName)) {
      this.gpConnected = connected;
      this.gpName = pad ? pad.id : "";
      // Plugging in a gamepad switches controls and prompts to it immediately; unplugging it
      // falls back to keyboard + mouse. Any key/mouse input also switches back instantly.
      if (connected) this.setDevice("gamepad");
      else if (this.device === "gamepad") this.setDevice("kbm");
      window.dispatchEvent(new CustomEvent("hc-gamepad", { detail: connected }));
    }

    const prev = this.gpPrev;
    const now: boolean[] = [];
    const axes: number[] = [];
    if (pad) {
      for (let i = 0; i < pad.buttons.length; i++) now.push(pad.buttons[i].pressed || pad.buttons[i].value > 0.5);
      for (let i = 0; i < pad.axes.length; i++) axes.push(Math.abs(pad.axes[i]) < 0.01 ? 0 : pad.axes[i]);
      // detect any gamepad activity to switch input device
      let active = false;
      for (let i = 0; i < now.length; i++) if (now[i] && !prev[i]) active = true;
      for (let i = 0; i < axes.length; i++) if (Math.abs(axes[i]) > 0.45) active = true;
      if (active && this.device !== "gamepad") this.setDevice("gamepad");
    }
    const gp = (i: number): boolean => !!now[i];
    const gpEdge = (i: number): boolean => !!now[i] && !prev[i];
    const axis = (i: number): number => axes[i] ?? 0;

    // ---- keyboard / mouse raw ----
    const k = (code: string): boolean => this.keys.has(code);
    const kEdge = (code: string): boolean => this.pressedKeys.has(code);
    const typing = isTypingTarget(document.activeElement);

    let kMoveX = (k("KeyD") ? 1 : 0) - (k("KeyA") ? 1 : 0);
    let kMoveZ = (k("KeyS") ? 1 : 0) - (k("KeyW") ? 1 : 0);
    const kml = Math.hypot(kMoveX, kMoveZ);
    if (kml > 1) {
      kMoveX /= kml;
      kMoveZ /= kml;
    }

    let gMoveX = dz(axis(0));
    let gMoveZ = dz(axis(1));
    const gml = Math.hypot(gMoveX, gMoveZ);
    if (gml > 1) {
      gMoveX /= gml;
      gMoveZ /= gml;
    }

    let gAimX = dz(axis(2), 0.3);
    let gAimZ = dz(axis(3), 0.3);
    const gal = Math.hypot(gAimX, gAimZ);
    const stickActive = gal > 0.01;
    if (gal > 1) {
      gAimX /= gal;
      gAimZ /= gal;
    }

    let arrowX = (k("ArrowRight") ? 1 : 0) - (k("ArrowLeft") ? 1 : 0);
    let arrowZ = (k("ArrowDown") ? 1 : 0) - (k("ArrowUp") ? 1 : 0);
    const al = Math.hypot(arrowX, arrowZ);
    const arrowsActive = al > 0;
    if (al > 1) {
      arrowX /= al;
      arrowZ /= al;
    }

    const useGamepad = this.device === "gamepad" && connected;
    const moveX = useGamepad ? gMoveX : kMoveX;
    const moveZ = useGamepad ? gMoveZ : kMoveZ;

    let aimMode: AimMode = "mouse";
    let aimX = 0;
    let aimZ = 0;
    let aimActive = true;
    if (useGamepad) {
      aimMode = "stick";
      aimX = gAimX;
      aimZ = gAimZ;
      aimActive = stickActive;
    } else if (arrowsActive) {
      aimMode = "arrows";
      aimX = arrowX;
      aimZ = arrowZ;
      aimActive = true;
    }

    // Aiming never fires by itself: the right stick / arrow keys only aim.
    // Firing is LMB on keyboard+mouse or RT on a gamepad (auto-shoot can fire for you).
    const fireHeld = useGamepad ? gp(7) : this.mouse.down;

    // ---- UI navigation edges ----
    const navFromPad = (idx: number, dir: "up" | "down" | "left" | "right"): boolean => {
      // D-pad buttons: 12 up, 13 down, 14 left, 15 right. Left stick also navigates.
      const pressed = gp(idx) || (dir === "up" ? axis(1) < -0.55 : dir === "down" ? axis(1) > 0.55 : dir === "left" ? axis(0) < -0.55 : axis(0) > 0.55);
      const was = this.navPadPrev[dir];
      this.navPadPrev[dir] = pressed;
      if (!pressed) {
        this.suppressedNav[dir] = false;
        this.navHold[dir] = 0;
        this.navNext[dir] = 0;
        return false;
      }
      if (this.suppressedNav[dir]) return false;
      // A fresh press navigates immediately; holding repeats after a short delay.
      if (!was) {
        this.navHold[dir] = 0;
        this.navNext[dir] = NAV_REPEAT_DELAY;
        return true;
      }
      this.navHold[dir] += dt;
      if (this.navHold[dir] < NAV_REPEAT_DELAY) return false;
      this.navNext[dir] -= dt;
      if (this.navNext[dir] <= 0) {
        this.navNext[dir] = NAV_REPEAT_RATE;
        return true;
      }
      return false;
    };

    let navUp = false;
    let navDown = false;
    let navLeft = false;
    let navRight = false;
    if (useGamepad) {
      navUp = navFromPad(12, "up");
      navDown = navFromPad(13, "down");
      navLeft = navFromPad(14, "left");
      navRight = navFromPad(15, "right");
    } else {
      // A release while using the keyboard must also re-arm the pad.
      for (const dir of ["up", "down", "left", "right"] as const) {
        this.navPadPrev[dir] = false;
        this.suppressedNav[dir] = false;
      }
    }
    if (!useGamepad && !typing) {
      navUp = kEdge("ArrowUp") || kEdge("KeyW");
      navDown = kEdge("ArrowDown") || kEdge("KeyS");
      navLeft = kEdge("ArrowLeft") || kEdge("KeyA");
      navRight = kEdge("ArrowRight") || kEdge("KeyD");
    }

    const confirmPressed = useGamepad
      ? gpEdge(0)
      : kEdge("Enter") || kEdge("Space") || kEdge("NumpadEnter");
    // Browser-safe back key: Escape only (Backspace is browser "back" on some setups).
    const backPressed = useGamepad ? gpEdge(1) : kEdge("Escape");

    const out: FrameInput = {
      device: this.device,
      moveX,
      moveZ,
      aimX,
      aimZ,
      aimMode,
      aimActive,
      mouseX: this.mouse.x,
      mouseY: this.mouse.y,
      fireHeld,
      dashPressed: useGamepad ? gpEdge(0) : kEdge("Space") || kEdge("ShiftLeft"),
      interactPressed: useGamepad ? gpEdge(2) : kEdge("KeyE"),
      healPressed: useGamepad ? gpEdge(1) : kEdge("KeyQ"),
      hellfirePressed: useGamepad ? gpEdge(4) : kEdge("KeyF"),
      // I is the inventory key (Tab is left to the browser for accessibility).
      inventoryPressed: useGamepad ? gpEdge(3) : kEdge("KeyI"),
      pausePressed: useGamepad ? gpEdge(9) : kEdge("Escape") || kEdge("KeyP"),
      tabNextPressed: useGamepad ? gpEdge(5) || gpEdge(7) : kEdge("KeyE"),
      tabPrevPressed: useGamepad ? gpEdge(4) || gpEdge(6) : kEdge("KeyQ"),
      navUp,
      navDown,
      navLeft,
      navRight,
      confirmPressed,
      backPressed,
      anyPressed: this.anyEdge || now.some((b, i) => b && !prev[i]),
      mouseMoved: this.mouse.moved,
      gamepadConnected: connected,
      gamepadName: this.gpName,
    };

    // reset edges
    this.pressedKeys.clear();
    this.mouse.justDown = false;
    this.mouse.moved = false;
    this.anyEdge = false;
    this.gpPrev = now;
    this.gpNow = now;
    return out;
  }
}
