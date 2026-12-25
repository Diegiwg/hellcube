import { CubeRenderer } from "./engine/renderer";
import { Input, FrameInput } from "./engine/input";
import { AudioEngine, SfxName } from "./engine/audio";
import type { MusicTrack } from "./gamedata/audio";
import { PerfMeter } from "./engine/perf";
import { assets } from "./engine/assets";
import { Rng, randomSeed } from "./engine/rng";
import { clamp, Vec3 } from "./engine/math";
import {
  Attr,
  ATTRS,
  ATTR_BASE,
  ATTR_MAX,
  ATTR_FREE_POINTS,
  TRAIT_PICKS,
  BuildStats,
  ConsumableId,
  Equipment,
  Item,
  NodeType,
  Rarity,
  RARITIES,
  Slot,
  WeaponSpec,
} from "./game/types";
import { CHARACTERS, TRAITS, defaultBaseAttrs, getCharacter } from "./game/data/characters";
import {
  CONSUMABLE_DEFS,
  GEAR_BASES,
  WEAPON_BASES,
  consumableBuyPrice,
  generateItem,
  itemStatLines,
} from "./game/data/items";
import { FINAL_ACT, getAct, itemLevelFor } from "./game/data/acts";
import { Campaign, Settings, createCampaign, deleteCampaign, loadCampaign, loadSettings, saveCampaign, saveSettings, validateCreation } from "./game/campaign";
import { RunState, ShopOffer, addConsumable, advanceAct, applyRoguelikeItem, claimPerk, claimReward, createReward, createShop, enterNode, equipFromBag, finishNode, runMaxHp, sellBagItem, sellConsumable, spendAttrPoint, startCampaignRun, startRoguelikeRun, syncRunToCampaign, unequipSlot } from "./game/run";
import { PERKS, PerkDef, getPerk, rollPerk } from "./game/data/perks";
import { emptyTelemetry, formatTelemetry, loadTelemetry, recordRunTelemetry, saveTelemetry } from "./game/telemetry";
import { computeStats, xpToNext } from "./game/stats";
import { Arena, PlayerState } from "./game/arena";
import * as models from "./game/models";
import { Hud } from "./ui/hud";
import { DevConsole } from "./ui/dev";
import { PerfOverlay } from "./ui/perf";
import { paintIcons } from "./ui/icons";
import {
  CreateState,
  HubTab,
  OverlayTab,
  createScreenHtml,
  deathScreenHtml,
  howToScreenHtml,
  hubScreenHtml,
  mapScreenHtml,
  optionsScreenHtml,
  overlayHtml,
  restScreenHtml,
  rewardScreenHtml,
  rlPreviewHtml,
  roguelikeScreenHtml,
  levelUpHtml,
  eventScreenHtml,
  shopScreenHtml,
  titleScreenHtml,
  victoryScreenHtml,
} from "./ui/screens";

type Screen = "title" | "create" | "roguelike" | "hub" | "map" | "reward" | "shop" | "rest" | "event" | "death" | "victory" | "howto" | "options" | "combat";

interface OverlayState {
  tab: OverlayTab;
  /** Mandatory attribute-choice modal shown on campaign level-up. */
  levelUp?: boolean;
}

const ROMAN = ["I", "II", "III"];

function makeIdleInput(device: "kbm" | "gamepad" = "kbm"): FrameInput {
  return {
    device,
    moveX: 0,
    moveZ: 0,
    aimX: 0,
    aimZ: 1,
    aimMode: "stick",
    aimActive: false,
    mouseX: 0,
    mouseY: 0,
    fireHeld: false,
    dashPressed: false,
    interactPressed: false,
    healPressed: false,
    hellfirePressed: false,
    inventoryPressed: false,
    pausePressed: false,
    tabNextPressed: false,
    tabPrevPressed: false,
    navUp: false,
    navDown: false,
    navLeft: false,
    navRight: false,
    confirmPressed: false,
    backPressed: false,
    anyPressed: false,
    mouseMoved: false,
    gamepadConnected: false,
    gamepadName: "",
  };
}

export class App {
  readonly renderer: CubeRenderer;
  readonly input: Input;
  readonly audio: AudioEngine;
  readonly hud: Hud;
  readonly dev: DevConsole;
  readonly perf = new PerfMeter();
  readonly perfOverlay: PerfOverlay;
  readonly assets = assets;
  private runtimeErrorCount = 0;

  settings: Settings;
  campaign: Campaign | null = null;
  run: RunState | null = null;
  arena: Arena | null = null;
  screen: Screen = "title";
  overlay: OverlayState | null = null;
  optionsReturn: Screen = "title";

  // UI state
  create: CreateState;
  rlSelected = "heel";
  /** Character shown in the roguelike detail box while focus/hover moves over the roster (null = selected). */
  private rlPreview: string | null = null;
  private rlHover: string | null = null;
  hubTab: HubTab = "expedition";
  hubShop: ShopOffer | null = null;
  hubIlvl = 1;
  hubBought = new Set<number>();
  startAct = 1;
  shopSold = new Set<number>();
  shopHealUsed = false;
  restChoice: "heal" | "temper" | null = null;
  pendingEvent: { perk: PerkDef; ash: number } | null = null;
  confirmAbandon = false;
  confirmErase = false;
  confirmNewCampaign = false;
  deathAshLost = 0;

  // Debug / dev console
  debug = { frozen: false, timeScale: 1, stepFrames: 0, god: false, fps: 60, frames: 0, fpsT: 0 };

  private ui: HTMLElement;
  private screenRoot: HTMLElement;
  private renderedScreen: Screen | null = null;
  private overlayRoot: HTMLElement;
  private floaters: HTMLElement;
  private vignette: HTMLElement;
  private toastEl: HTMLElement;
  private toastT = 0;
  private toastSetAt = 0;
  private lastToastScreen = "";
  private focusEl: HTMLElement | null = null;
  private navActive = false;
  private overlayOpener?: string;
  private revealFrame = 0;
  private time = 0;
  private lastTime = 0;

  constructor() {
    const canvas = document.getElementById("gl") as HTMLCanvasElement;
    this.renderer = new CubeRenderer(canvas);
    this.input = new Input();
    this.audio = new AudioEngine();
    this.audio.setAudioPack(assets.audioPack);
    this.settings = loadSettings();
    this.applyAudioSettings();
    this.campaign = loadCampaign();
    this.ui = document.getElementById("ui") as HTMLElement;
    // A single persistent .screen wrapper: re-renders only swap its inner HTML, so the
    // screen never flashes or replays its entrance animation when data changes.
    this.screenRoot = document.createElement("div");
    this.screenRoot.className = "screen";
    this.screenRoot.style.display = "none";
    this.ui.appendChild(this.screenRoot);
    this.overlayRoot = document.getElementById("overlay") as HTMLElement;
    this.floaters = document.getElementById("floaters") as HTMLElement;
    this.vignette = document.getElementById("vignette-ui") as HTMLElement;
    this.toastEl = document.getElementById("toast") as HTMLElement;
    this.hud = new Hud(document.getElementById("hud") as HTMLElement, this.floaters, this.vignette);
    this.dev = new DevConsole((cmd) => this.devExec(cmd), (open) => {
      this.input.clearEdges();
      if (!open && this.focusEl?.isConnected) this.setFocus(this.focusEl);
    });
    this.perfOverlay = new PerfOverlay(document.getElementById("app") as HTMLElement);
    this.create = this.freshCreateState();

    this.bindDom();
    this.resize();
    window.addEventListener("resize", () => {
      this.resize();
      this.scheduleReveal();
    });
    document.fonts.addEventListener("loadingdone", () => this.scheduleReveal());
    window.addEventListener("hc-device", (e) => {
      const device = (e as CustomEvent).detail;
      document.body.classList.toggle("using-gamepad", device === "gamepad");
    });
    window.addEventListener("hc-gamepad", () => {
      if (this.screen !== "combat") this.renderAll();
    });

    // Audio unlock on the first real user gesture (mouse/keyboard).
    window.addEventListener("pointerdown", () => this.audio.unlock());
    window.addEventListener("keydown", () => this.audio.unlock());

    this.audio.startMusic();
    document.getElementById("boot")?.classList.add("gone");
    this.renderAll();
    (window as unknown as { __HC__: App }).__HC__ = this;
    this.lastTime = performance.now();
    requestAnimationFrame(this.frame);
  }

  // -------------------------------------------------------------------------
  // Setup helpers
  // -------------------------------------------------------------------------

  private freshCreateState(): CreateState {
    return {
      name: getCharacter("heel").name,
      characterId: "heel",
      traits: [],
      baseAttrs: defaultBaseAttrs(false),
      error: null,
    };
  }

  private resize(): void {
    this.renderer.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
  }

  private applyAudioSettings(): void {
    this.audio.setSettings({ music: this.settings.music, sfx: this.settings.sfx, muted: this.settings.muted });
  }

  private bindDom(): void {
    // Only a physical pointer takes focus styling away from keyboard/pad navigation.
    window.addEventListener("pointerdown", () => this.setNavActive(false));
    for (const root of [this.ui, this.overlayRoot]) {
      root.addEventListener("focusin", (e) => {
        const el = e.target;
        if (!(el instanceof HTMLElement) || !el.matches("button, input, select")) return;
        if (this.focusEl !== el) {
          this.rlHover = null;
          this.setFocus(el, this.navActive);
        }
      });
      root.addEventListener("animationend", (e) => {
        if (e.target === this.screenRoot || e.target === this.overlayRoot.querySelector(".overlay-panel")) {
          this.scheduleReveal();
        }
      });
    }
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Tab" || this.dev.open || (!this.overlay && this.screen === "combat")) return;
      this.setNavActive(true);
      if (!this.overlay) return;
      const items = this.focusables(this.overlayRoot).filter(el => el.tabIndex >= 0);
      const index = items.indexOf(document.activeElement as HTMLElement);
      if (index < 0 || (e.shiftKey ? index === 0 : index === items.length - 1)) {
        e.preventDefault();
        if (items.length) this.setFocus(items[e.shiftKey ? items.length - 1 : 0]);
      }
    });
    const onClick = (e: Event) => this.onDelegatedClick(e);
    this.ui.addEventListener("click", onClick);
    this.overlayRoot.addEventListener("click", (e) => {
      const backdrop = this.overlayRoot.querySelector(".overlay-backdrop");
      if (backdrop && e.target === backdrop) {
        // Only the optional pause overlay closes on a backdrop click. Mandatory modals
        // (level-up attribute choice) require the explicit in-modal action.
        if (!this.overlay?.levelUp) this.closeOverlay();
        return;
      }
      this.onDelegatedClick(e);
    });
    const onInput = (e: Event) => {
      const t = e.target as HTMLElement;
      if (!t) return;
      if (t.classList.contains("opt-range")) {
        this.onRangeInput(t as HTMLInputElement);
      }
    };
    this.ui.addEventListener("input", onInput);
    this.overlayRoot.addEventListener("input", onInput);
    // Auto-pause combat when the tab is hidden so the horde does not kill an away player.
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.screen === "combat" && this.arena && !this.overlay && !this.dev.open) this.openOverlay("character");
    });
    // Roguelike roster: hovering a Heel with the mouse previews it in the info box too.
    const onRosterHover = (e: Event) => {
      if (this.screen !== "roguelike" || this.overlay) return;
      const t = e.target as HTMLElement | null;
      const card = t?.closest?.('[data-action="rl-char"]') as HTMLElement | null;
      const id = card?.dataset.arg ?? null;
      if (this.rlHover === id) return;
      this.rlHover = id;
      this.refreshRlPreview();
    };
    this.ui.addEventListener("pointermove", onRosterHover);
    this.ui.addEventListener("pointerleave", () => {
      if (this.rlHover === null) return;
      this.rlHover = null;
      this.refreshRlPreview();
    });
  }

  private onDelegatedClick(e: Event): void {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const el = target.closest("[data-action]") as HTMLElement | null;
    if (!el) return;
    if ((el as HTMLButtonElement).disabled || el.closest("[disabled]")) return;
    e.preventDefault();
    this.audio.unlock();
    this.handleAction(el.dataset.action ?? "", el.dataset);
  }

  private onRangeInput(el: HTMLInputElement): void {
    const key = el.dataset.key as "music" | "sfx" | undefined;
    if (key !== "music" && key !== "sfx") return;
    const v = clamp(parseFloat(el.value), 0, 1);
    this.settings[key] = v;
    this.applyAudioSettings();
    saveSettings(this.settings);
    const valEl = el.parentElement?.querySelector(".opt-val");
    if (valEl) valEl.textContent = `${Math.round(v * 100)}%`;
  }

  private sfx(name: SfxName, opts?: { pitch?: number; vol?: number }): void {
    this.audio.sfx(name, opts);
  }

  private clearToast(): void {
    this.toastT = 0;
    this.toastEl.classList.remove("show");
  }

  private toast(text: string, seconds = 3): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add("show");
    this.toastT = seconds;
    this.toastSetAt = performance.now();
  }

  // -------------------------------------------------------------------------
  // Focus / gamepad + keyboard menu navigation
  // -------------------------------------------------------------------------

  private focusables(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>("button, input, select")).filter(
      (el) => !(el as HTMLButtonElement).disabled && !el.closest("[disabled]") && !el.closest("[hidden]") && el.getClientRects().length > 0,
    );
  }

  private setNavActive(active: boolean): void {
    this.navActive = active;
    document.body.classList.toggle("kb-nav", active);
  }

  private scheduleReveal(): void {
    cancelAnimationFrame(this.revealFrame);
    const target = this.focusEl;
    if (!target) return;
    this.revealFrame = requestAnimationFrame(() => {
      if (target === this.focusEl && target.isConnected && !target.closest("[inert]")) this.reveal(target);
    });
  }

  // Move only the game's scrolling panes, never the outer browser page.
  private reveal(el: HTMLElement): void {
    const gap = 6; // 3px outline plus 3px offset
    for (let pane = el.parentElement; pane && pane !== document.body; pane = pane.parentElement) {
      const vertical = pane.scrollHeight > pane.clientHeight;
      const horizontal = pane.scrollWidth > pane.clientWidth;
      if (!vertical && !horizontal) continue;
      const style = getComputedStyle(pane);
      const bounds = pane.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const top = bounds.top + pane.clientTop + gap;
      const left = bounds.left + pane.clientLeft + gap;
      if (vertical && /auto|scroll/.test(style.overflowY)) {
        const bottom = top + pane.clientHeight - 2 * gap;
        if (r.top < top) pane.scrollTop += Math.floor(r.top - top);
        else if (r.bottom > bottom) pane.scrollTop += Math.ceil(r.bottom - bottom);
      }
      if (horizontal && /auto|scroll/.test(style.overflowX)) {
        const right = left + pane.clientWidth - 2 * gap;
        if (r.left < left) pane.scrollLeft += Math.floor(r.left - left);
        else if (r.right > right) pane.scrollLeft += Math.ceil(r.right - right);
      }
    }
  }

  private setFocus(el: HTMLElement, reveal = true): void {
    if (this.focusEl && this.focusEl !== el) this.focusEl.classList.remove("focused");
    this.focusEl = el;
    el.classList.add("focused");
    if (!this.dev.open && document.activeElement !== el) el.focus({ preventScroll: true });
    // Roguelike roster: focusing a Heel previews it in the detail box; leaving the roster
    // (back / start buttons) snaps the box back to the committed selection.
    if (this.screen === "roguelike") this.refreshRlPreview();
    // A native pointer focus happens before click. Never move the target under the pointer.
    if (reveal) {
      this.reveal(el);
      this.scheduleReveal();
    }
  }

  /** Hovered Heel wins over the focused one; with neither, the committed selection is shown. */
  private refreshRlPreview(): void {
    const focusId = this.focusEl && this.focusEl.isConnected && this.focusEl.dataset.action === "rl-char" ? this.focusEl.dataset.arg ?? null : null;
    this.applyRlPreview(this.rlHover ?? focusId);
  }

  private applyRlPreview(previewId: string | null): void {
    if (this.rlPreview === previewId) return;
    this.rlPreview = previewId;
    const head = document.getElementById("rl-preview-head");
    const detail = document.getElementById("rl-preview-detail");
    if (!head || !detail) return;
    const view = rlPreviewHtml(previewId ?? this.rlSelected);
    head.innerHTML = view.head;
    detail.innerHTML = view.detail;
    paintIcons(head);
  }

  private applyFocus(container: HTMLElement, preferredId?: string): void {
    const items = this.focusables(container);
    if (items.length === 0) {
      this.focusEl = null;
      return;
    }
    let next: HTMLElement | undefined;
    if (preferredId) next = items.find((el) => el.dataset.fid === preferredId);
    const prevFid = this.focusEl?.dataset.fid;
    if (!next && prevFid) next = items.find((el) => el.dataset.fid === prevFid);
    if (!next) next = items[0];
    this.setFocus(next);
  }

  private navMove(frame: FrameInput, container: HTMLElement): void {
    const items = this.focusables(container);
    if (items.length === 0) return;
    const cur = this.focusEl && items.includes(this.focusEl) ? this.focusEl : null;
    if (!cur) {
      this.setFocus(items[0]);
      return;
    }
    // Range sliders use left/right to change the value instead of moving focus.
    if (cur instanceof HTMLInputElement && cur.type === "range" && (frame.navLeft || frame.navRight)) {
      const delta = frame.navLeft ? -0.05 : 0.05;
      cur.value = String(clamp(parseFloat(cur.value) + delta, 0, 1));
      cur.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    const dir = frame.navUp ? "up" : frame.navDown ? "down" : frame.navLeft ? "left" : "right";
    // Keyboard/gamepad navigation takes over from any mouse hover preview.
    this.rlHover = null;
    if (this.screen === "roguelike" && this.navRoguelike(cur, items, dir)) return;
    if (this.screen === "create" && this.navCreate(cur, items, dir)) return;
    const best = this.spatialMove(cur, items, dir);
    if (best) this.setFocus(best);
  }

  /**
   * Roguelike roster focus order: Right on the last column goes to START (never BACK), vertical
   * and Left moves stay inside the roster grid, and BACK is only reachable from START (Up).
   */
  private navRoguelike(cur: HTMLElement, items: HTMLElement[], dir: "up" | "down" | "left" | "right"): boolean {
    const cards = items.filter((el) => el.dataset.action === "rl-char");
    const start = items.find((el) => el.dataset.fid === "rl-start") ?? null;
    const back = items.find((el) => el.dataset.fid === "rl-back") ?? null;
    if (cur.dataset.action === "rl-char") {
      if (dir === "right") {
        const cr = cur.getBoundingClientRect();
        const ccy = cr.top + cr.height / 2;
        const nextCol = cards
          .filter((el) => el !== cur)
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.left >= cr.right - 4 && Math.abs(r.top + r.height / 2 - ccy) < cr.height * 0.6)
          .sort((a, b) => a.r.left - b.r.left)[0];
        const target = nextCol ? nextCol.el : start;
        if (target) this.setFocus(target);
        return true;
      }
      const best = this.spatialMove(cur, cards, dir);
      if (best) this.setFocus(best);
      return true;
    }
    if (start && cur === start) {
      if (dir === "up") {
        if (back) this.setFocus(back);
      } else if (dir === "left") {
        const best = this.spatialMove(cur, cards, dir);
        if (best) this.setFocus(best);
      }
      return true;
    }
    if (back && cur === back) {
      if (dir === "down") {
        if (start) this.setFocus(start);
      } else if (dir === "left") {
        const best = this.spatialMove(cur, cards, dir);
        if (best) this.setFocus(best);
      }
      return true;
    }
    return false;
  }

  /** Topmost enabled attribute button in step 2; when both - and + are active in that row, pick +. */
  private createTopActiveAttr(attrs: HTMLElement[]): HTMLElement | null {
    let best: HTMLElement | null = null;
    let bestTop = Infinity;
    let bestArg = "";
    let bestPlus = false;
    for (const el of attrs) {
      const r = el.getBoundingClientRect();
      const plus = el.dataset.action === "attr-inc";
      const sameArg = el.dataset.arg === bestArg;
      if (r.top < bestTop - 2 || (Math.abs(r.top - bestTop) <= 2 && sameArg && plus && !bestPlus)) {
        best = el;
        bestTop = r.top;
        bestArg = el.dataset.arg ?? "";
        bestPlus = plus;
      }
    }
    return best;
  }

  /**
   * Character-creation focus order:
   *  - last roster column + Right -> BEGIN THE DESCENT; BEGIN + Up -> BACK (and Down returns).
   *  - BEGIN + Left -> first trait (or first still-active trait when two are already picked).
   *  - trait + Up -> first Heel; trait + Left -> topmost active attribute button.
   *  - trait + Right (with both traits picked) -> BEGIN THE DESCENT.
   */
  private navCreate(cur: HTMLElement, items: HTMLElement[], dir: "up" | "down" | "left" | "right"): boolean {
    const cards = items.filter((el) => el.dataset.action === "create-char");
    const traits = items.filter((el) => el.dataset.action === "trait-toggle");
    const attrs = items.filter((el) => el.dataset.action === "attr-inc" || el.dataset.action === "attr-dec");
    const start = items.find((el) => el.dataset.fid === "create-start") ?? null;
    const back = items.find((el) => el.dataset.fid === "create-back") ?? null;
    const action = cur.dataset.action;

    if (action === "create-char") {
      if (dir === "right") {
        const cr = cur.getBoundingClientRect();
        const ccy = cr.top + cr.height / 2;
        const nextCol = cards
          .filter((el) => el !== cur)
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ r }) => r.left >= cr.right - 4 && Math.abs(r.top + r.height / 2 - ccy) < cr.height * 0.6)
          .sort((a, b) => a.r.left - b.r.left)[0];
        const target = nextCol ? nextCol.el : start;
        if (target) this.setFocus(target);
        return true;
      }
      const best = this.spatialMove(cur, cards, dir);
      if (best) this.setFocus(best);
      else if (dir === "down") {
        // Bottom row of the roster: Down moves to step 2 (ATTRIBUTES).
        const attrBtn = this.createTopActiveAttr(attrs);
        if (attrBtn) this.setFocus(attrBtn);
      }
      return true;
    }

    if (start && cur === start) {
      if (dir === "up") {
        if (back) this.setFocus(back);
      } else if (dir === "left") {
        // items only contains enabled traits, so with 2 picked this is the first active (picked) trait.
        if (traits[0]) this.setFocus(traits[0]);
      }
      return true;
    }

    if (back && cur === back) {
      if (dir === "down") {
        if (start) this.setFocus(start);
      } else if (dir === "left") {
        if (cards[0]) this.setFocus(cards[0]);
      }
      return true;
    }

    if (action === "trait-toggle") {
      if (dir === "up") {
        if (cards[0]) this.setFocus(cards[0]);
        return true;
      }
      if (dir === "left") {
        const picked = traits.filter((el) => el.getAttribute("aria-pressed") === "true").length;
        if (picked < TRAIT_PICKS) {
          // Still choosing traits: move across trait columns first; only leave the grid at its left edge.
          const leftTrait = this.spatialMove(cur, traits, "left");
          if (leftTrait) {
            this.setFocus(leftTrait);
            return true;
          }
        }
        const best = this.createTopActiveAttr(attrs);
        if (best) this.setFocus(best);
        return true;
      }
      if (dir === "right") {
        const picked = traits.filter((el) => el.getAttribute("aria-pressed") === "true").length;
        if (picked >= TRAIT_PICKS) {
          if (start) this.setFocus(start);
          return true;
        }
        const best = this.spatialMove(cur, traits, dir);
        if (best) this.setFocus(best);
        else if (start) this.setFocus(start);
        return true;
      }
      const best = this.spatialMove(cur, traits, dir);
      if (best) this.setFocus(best);
      return true;
    }

    return false;
  }

  /** Spatial focus picker shared by menus: prefers elements lined up with the current one. */
  private spatialMove(cur: HTMLElement, pool: HTMLElement[], dir: "up" | "down" | "left" | "right"): HTMLElement | null {
    const cr = cur.getBoundingClientRect();
    const ccx = cr.left + cr.width / 2;
    const ccy = cr.top + cr.height / 2;
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const el of pool) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = cx - ccx;
      const dy = cy - ccy;
      let primary = 0;
      let perp = 0;
      let overlap = 0;
      let span = 0;
      if (dir === "up" || dir === "down") {
        if (dir === "up" ? dy > -6 : dy < 6) continue;
        primary = Math.abs(dy);
        perp = Math.abs(dx);
        overlap = Math.min(cr.right, r.right) - Math.max(cr.left, r.left);
        span = Math.min(cr.width, r.width);
      } else {
        if (dir === "left" ? dx > -6 : dx < 6) continue;
        primary = Math.abs(dx);
        perp = Math.abs(dy);
        overlap = Math.min(cr.bottom, r.bottom) - Math.max(cr.top, r.top);
        span = Math.min(cr.height, r.height);
      }
      // Elements that line up in the same row/column (perpendicular overlap) always win over
      // merely "diagonally nearby" ones — this keeps side-by-side buttons reachable with left/right.
      const aligned = overlap > Math.min(span * 0.35, 14);
      const score = primary + perp * (aligned ? 1.2 : 6) + (aligned ? 0 : 1000);
      // Small tolerance keeps ties deterministic: on an exact tie the earlier element in the
      // DOM wins (e.g. pressing Down from a full-width button to a row of two equal buttons).
      if (score < bestScore - 0.75) {
        bestScore = score;
        best = el;
      }
    }
    return best;
  }

  private activateFocus(container: HTMLElement): void {
    const items = this.focusables(container);
    if (items.length === 0) return;
    if (!this.focusEl || !items.includes(this.focusEl)) {
      this.setFocus(items[0]);
      return;
    }
    const el = this.focusEl;
    if (el instanceof HTMLInputElement) {
      if (el.type === "range") return;
      el.focus();
      el.select();
      return;
    }
    el.click();
  }

  private handleUiFrame(frame: FrameInput, isOverlay: boolean): void {
    const container = isOverlay ? this.overlayRoot : this.ui;
    if (frame.mouseMoved) this.setNavActive(false);
    if (frame.device === "gamepad" || frame.confirmPressed || frame.backPressed ||
        frame.inventoryPressed || frame.pausePressed || frame.tabNextPressed || frame.tabPrevPressed) {
      this.setNavActive(true);
    }
    if (frame.backPressed) {
      this.handleBack();
      return;
    }
    if (frame.navUp || frame.navDown || frame.navLeft || frame.navRight) {
      this.setNavActive(true);
      if (!this.focusEl || !this.focusables(container).includes(this.focusEl)) this.applyFocus(container);
      this.navMove(frame, container);
    }
    document.body.classList.toggle("using-gamepad", frame.device === "gamepad");
    // Gamepad Start toggles pause: closes the overlay from anywhere, or acts as back on menus.
    if (frame.device === "gamepad" && frame.pausePressed) {
      if (this.overlay) {
        if (!this.overlay.levelUp) this.closeOverlay();
      } else this.handleBack();
      return;
    }
    // Keyboard P mirrors Esc for the pause overlay. The level-up modal cannot be dismissed
    // with Esc/P/Start/backdrop: the player must spend every point first.
    if (isOverlay && frame.device !== "gamepad" && frame.pausePressed && !frame.backPressed) {
      if (!this.overlay?.levelUp) this.closeOverlay();
      return;
    }
    // I / Y opens the run sheet from the map and markets. Inside an overlay it switches to the
    // sheet tab, or closes the overlay when already there — a toggle, never a second stacked menu.
    if (frame.inventoryPressed) {
      if (isOverlay) {
        if (!this.overlay || this.overlay.levelUp) return;
        const target: OverlayTab = this.run?.mode === "roguelike" ? "character" : "inventory";
        if (this.overlay.tab === target) {
          this.closeOverlay();
          return;
        }
        this.overlay.tab = target;
        this.confirmAbandon = false;
        this.sfx("click");
        this.focusEl = null;
        this.renderOverlay(this.defaultOverlayFocus(target));
        return;
      }
      if (this.screen === "map" || this.screen === "shop") {
        this.openOverlay(this.run?.mode === "roguelike" ? "character" : "inventory");
        return;
      }
    }
    // P on the map opens the run menu like Esc / Start.
    if (!isOverlay && this.screen === "map" && frame.pausePressed && !frame.backPressed) {
      this.openOverlay("character");
      return;
    }
    // Overlay tabs: cycle with gamepad RB/RT (next) and LB/LT (previous), or E / Q on keyboard.
    if (this.overlay && !this.overlay.levelUp && (frame.tabNextPressed || frame.tabPrevPressed)) {
      const order: OverlayTab[] = this.overlayTabs();
      const idx = Math.max(0, order.indexOf(this.overlay.tab));
      const next = order[(idx + (frame.tabNextPressed ? 1 : -1) + order.length) % order.length];
      this.overlay.tab = next;
      this.confirmAbandon = false;
      this.sfx("click");
      this.focusEl = null;
      this.renderOverlay(this.defaultOverlayFocus(next));
      return;
    }
    if (frame.confirmPressed) this.activateFocus(container);
  }

  /** Roguelike has no bag, so the inventory tab only exists in campaign runs. */
  private overlayTabs(): OverlayTab[] {
    if (this.run?.mode === "roguelike") return ["character", "howto", "options"];
    return ["character", "inventory", "howto", "options"];
  }

  private handleBack(): void {
    if (this.overlay) {
      // The level-up modal requires spending all attribute points first.
      if (!this.overlay.levelUp) this.closeOverlay();
      return;
    }
    switch (this.screen) {
      case "event":
        // The altar demands a choice.
        break;
      case "create":
      case "roguelike":
        this.screen = "title";
        this.sfx("back");
        this.renderAll();
        break;
      case "howto":
      case "options":
        this.confirmErase = false;
        this.screen = this.optionsReturn;
        this.sfx("back");
        this.renderAll();
        break;
      case "hub":
        this.persistCampaign();
        this.screen = "title";
        this.sfx("back");
        this.renderAll();
        break;
      case "map":
        this.openOverlay("character");
        break;
      case "shop":
        this.leaveShop();
        break;
      case "rest":
        if (this.restChoice) this.leaveRest();
        break;
      default:
        break;
    }
  }

  // -------------------------------------------------------------------------
  // Rendering: DOM screens, overlays and the WebGL scene
  // -------------------------------------------------------------------------

  private computeCreateStats(): BuildStats {
    return computeStats({
      characterId: this.create.characterId,
      traits: this.create.traits,
      baseAttrs: this.create.baseAttrs,
      level: 1,
      equipment: { weapon: null, armor: null, trinket: null },
    });
  }

  private runStats(): BuildStats {
    const run = this.run!;
    return computeStats({ characterId: run.characterId, traits: run.traits, baseAttrs: run.baseAttrs, level: run.level, equipment: run.equipment, relics: run.relics });
  }

  private renderAll(preferredFocusId?: string): void {
    this.renderScreen(preferredFocusId);
    if (this.overlay) this.renderOverlay(preferredFocusId);
  }

  private renderScreen(preferredFocusId?: string): void {
    // Overlays only exist on combat, the map and markets (where they open as a RUN MENU screen).
    // Leaving for any other screen always clears them so a previous menu can never stay stacked.
    if (this.overlay && this.screen !== "combat" && this.screen !== "map" && this.screen !== "shop") this.clearOverlayState();
    if (!this.overlay) this.screenRoot.inert = false;
    // A toast from the previous screen should not linger over the new one.
    if (this.screen !== this.lastToastScreen) {
      if (this.toastT > 0 && performance.now() - this.toastSetAt > 250) this.clearToast();
      this.lastToastScreen = this.screen;
    }
    let html = "";
    const c = this.campaign;
    const run = this.run;
    switch (this.screen) {
      case "title":
        html = titleScreenHtml({ campaign: c, confirmNew: this.confirmNewCampaign });
        break;
      case "create":
        html = createScreenHtml({ state: this.create, stats: this.computeCreateStats() });
        break;
      case "roguelike":
        this.rlPreview = null;
        this.rlHover = null;
        html = roguelikeScreenHtml({ selected: this.rlSelected });
        break;
      case "hub":
        if (c && this.hubShop) {
          html = hubScreenHtml({ campaign: c, tab: this.hubTab, shop: this.hubShop, shopBought: this.hubBought, shopIlvl: this.hubIlvl, startAct: this.startAct });
        }
        break;
      case "map":
        if (run) html = mapScreenHtml({ run, stats: this.runStats() });
        break;
      case "reward":
        if (run?.pendingReward) html = rewardScreenHtml({ run, offer: run.pendingReward, stats: this.runStats() });
        break;
      case "shop":
        if (run?.pendingShop) {
          html = shopScreenHtml({ run, shop: run.pendingShop, sold: this.shopSold, healUsed: this.shopHealUsed, stats: this.runStats() });
        }
        break;
      case "rest":
        if (run) html = restScreenHtml({ run, choice: this.restChoice, stats: this.runStats() });
        break;
      case "event":
        if (run && this.pendingEvent) html = eventScreenHtml({ run, perk: this.pendingEvent.perk, ash: this.pendingEvent.ash, stats: this.runStats() });
        break;
      case "death":
        if (run) html = deathScreenHtml({ run, ashLost: this.deathAshLost });
        break;
      case "victory":
        if (run) html = victoryScreenHtml({ run, campaign: this.campaign });
        break;
      case "howto":
        html = howToScreenHtml();
        break;
      case "options":
        html = optionsScreenHtml({
          settings: this.settings,
          campaignExists: !!c,
          confirmErase: this.confirmErase,
          gamepadConnected: this.input.gamepadConnected,
          gamepadName: this.input.gamepadName,
        });
        break;
      case "combat":
        html = "";
        break;
    }

    if (this.screen === "combat" || !html) {
      this.ui.classList.remove("active");
      this.screenRoot.style.display = "none";
      this.screenRoot.innerHTML = "";
      this.renderedScreen = this.screen;
      return;
    }

    const tpl = document.createElement("div");
    tpl.innerHTML = html;
    const scr = tpl.firstElementChild as HTMLElement | null;
    if (!scr) return;
    const changed = this.renderedScreen !== this.screen;
    this.ui.classList.add("active");
    this.screenRoot.style.display = "";
    this.screenRoot.className = scr.className;
    this.screenRoot.innerHTML = scr.innerHTML;
    if (changed) {
      this.input.suppressHeldNavigation();
      // Only replay the entrance animation when navigating to a different screen.
      this.screenRoot.classList.remove("screen-enter");
      void this.screenRoot.offsetWidth;
      this.screenRoot.classList.add("screen-enter");
    }
    this.renderedScreen = this.screen;
    paintIcons(this.screenRoot);
    if (!this.overlay) this.applyFocus(this.screenRoot, preferredFocusId);
  }

  private renderOverlay(preferredFocusId?: string): void {
    if (!this.overlay || !this.run) {
      this.overlayRoot.innerHTML = "";
      this.overlayRoot.classList.remove("active");
      this.overlayRoot.classList.remove("screen-mode");
      this.screenRoot.inert = false;
      return;
    }
    const run = this.run;
    const html = this.overlay.levelUp
      ? levelUpHtml({ run, stats: this.runStats() })
      : overlayHtml({
          tab: this.overlay.tab,
          run,
          stats: this.runStats(),
          inCombat: this.screen === "combat" && !!this.arena,
          confirmAbandon: this.confirmAbandon,
          settings: this.settings,
          campaignExists: !!this.campaign,
          confirmErase: this.confirmErase,
          gamepadConnected: this.input.gamepadConnected,
          gamepadName: this.input.gamepadName,
        });
    const existing = this.overlayRoot.querySelector(".overlay-panel") as HTMLElement | null;
    // Only refresh in place when it is the same kind of dialog: a normal pause overlay and the
    // level-up modal must never share a panel (different size, aria-label and close rules).
    if (existing && existing.classList.contains("levelup-panel") === !!this.overlay.levelUp) {
      // Update the existing panel in place: no fade/pop replay, no flicker, scroll stays put.
      const tpl = document.createElement("div");
      tpl.innerHTML = html;
      const backdrop = tpl.firstElementChild as HTMLElement | null;
      const fresh = backdrop?.firstElementChild as HTMLElement | null;
      if (fresh) {
        const body = existing.querySelector(".overlay-body") as HTMLElement | null;
        const prevScroll = body ? body.scrollTop : 0;
        existing.innerHTML = fresh.innerHTML;
        const newBody = existing.querySelector(".overlay-body") as HTMLElement | null;
        if (newBody) newBody.scrollTop = prevScroll;
      }
    } else {
      this.overlayRoot.innerHTML = html;
    }
    // The menu behind a dialog must not be clickable, focusable or reachable by keyboard.
    this.screenRoot.inert = true;
    // In combat the overlay is a modal over the fight. From the map or a market it is a
    // dedicated run-menu screen: hide the previous screen instead of stacking a menu on it.
    if (this.screen !== "combat") {
      this.screenRoot.style.display = "none";
      this.overlayRoot.classList.add("screen-mode");
    } else {
      this.overlayRoot.classList.remove("screen-mode");
    }
    this.overlayRoot.classList.add("active");
    paintIcons(this.overlayRoot);
    this.applyFocus(this.overlayRoot, preferredFocusId);
  }

  private renderScene(rawDt: number): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;
    if (this.arena) {
      const arena = this.arena;
      const cam = arena.getCamera(aspect, this.settings.shake);
      let t = performance.now();
      this.renderer.begin();
      arena.fillScene(this.renderer, this.time);
      this.perf.add("build", performance.now() - t);
      t = performance.now();
      this.renderer.end(cam, {
        time: arena.time,
        flash: arena.flash * (this.settings.reduceFlash ? 0.25 : 1),
        flashColor: arena.flashColor,
        bloom: 1.15,
      });
      this.perf.add("submit", performance.now() - t);
      if (this.screen === "combat" && !this.overlay && this.run) {
        t = performance.now();
        this.hud.update(arena, this.run, this.renderer, this.settings, rawDt);
        this.perf.add("hud", performance.now() - t);
      }
    } else {
      const t = performance.now();
      this.renderShowcase(aspect);
      const elapsed = performance.now() - t;
      this.perf.add("build", elapsed * 0.6);
      this.perf.add("submit", elapsed * 0.4);
    }
    this.updatePerfOverlay();
  }

  private updatePerfOverlay(): void {
    if (!this.settings.showPerf) {
      this.perfOverlay.hide();
      return;
    }
    const a = this.arena;
    this.perfOverlay.update(
      this.perf,
      this.renderer.info(),
      {
        enemies: a ? a.enemies.length : 0,
        bullets: a ? a.bullets.length : 0,
        particles: a ? a.particles.length : 0,
        decals: a ? a.decals.length : 0,
        floaters: a ? a.texts.length : 0,
        screen: this.screen,
      },
      performance.now(),
    );
  }

  /** Living 3D diorama rendered behind menus: the arena, a posing Heel and some loot. */
  private renderShowcase(aspect: number): void {
    const t = this.time;
    const menuLike = this.screen === "title" || this.screen === "create" || this.screen === "roguelike" || this.screen === "options" || this.screen === "howto";
    const actId = menuLike ? 1 + (Math.floor(t / 16) % 3) : (this.run?.act ?? this.campaign?.unlockedAct ?? 1);
    const act = getAct(actId);

    let char = CHARACTERS[0];
    if (this.screen === "create") char = getCharacter(this.create.characterId);
    else if (this.screen === "roguelike") char = getCharacter(this.rlSelected);
    else if (this.run) char = getCharacter(this.run.characterId);
    else if (this.campaign) char = getCharacter(this.campaign.characterId);
    else char = CHARACTERS[Math.floor(t / 7) % CHARACTERS.length];

    const weaponBase = WEAPON_BASES[char.weapon] ?? WEAPON_BASES.nailgun;
    const weapon: WeaponSpec = { ...weaponBase.spec, archetype: weaponBase.id };
    const yaw = Math.sin(t * 0.42) * 1.15;
    const fake: PlayerState = {
      x: 0,
      z: 1.5,
      vx: 0,
      vz: 0,
      r: 0.34,
      yaw,
      aimYaw: yaw,
      aimX: Math.sin(yaw),
      aimZ: Math.cos(yaw),
      hp: 1,
      maxHp: 1,
      alive: true,
      dashCd: 0,
      dashCdMax: 1,
      dashT: 0,
      dashDx: 0,
      dashDz: 1,
      iframes: 0,
      hurtFlash: 0,
      fireCd: 0,
      walkPhase: 0,
      weaponKick: 0,
      firing: false,
      trailT: 0,
      shotCounter: 0,
      dashBuffT: 0,
      idleSeed: 0,
    };
    const pickups = [
      { x: -3.3, z: 0.2, vx: 0, vz: 0, kind: "ash" as const, value: 1, age: 0, dead: false },
      { x: 3.5, z: -0.7, vx: 0, vz: 0, kind: "heart" as const, value: 1, age: 1, dead: false },
      { x: -2.2, z: -2.4, vx: 0, vz: 0, kind: "ash" as const, value: 1, age: 2, dead: false },
      { x: 2.6, z: -3.0, vx: 0, vz: 0, kind: "ash" as const, value: 1, age: 3, dead: false },
    ];

    const r = this.renderer;
    r.begin();
    models.drawArenaShell(r, act, "open", []);
    models.drawArenaDynamic(r, act, [], t);
    models.drawPortal(r, 0, -5.2, 1, t, act);
    models.drawPickups(r, pickups, t);
    models.drawPlayer(r, fake, char, { weapon: null, armor: null, trinket: null }, weapon, t, {} as BuildStats);

    const fov = (34 * Math.PI) / 180;
    const d = clamp(37.0 / aspect, 21.0, 44) * 1.02;
    const pitch = (50 * Math.PI) / 180;
    const orbit = Math.sin(t * 0.1) * 0.1;
    const target: Vec3 = [0, 0.9, 0.0];
    const eye: Vec3 = [target[0] + Math.sin(orbit) * Math.cos(pitch) * d, target[1] + Math.sin(pitch) * d, target[2] + Math.cos(orbit) * Math.cos(pitch) * d];
    r.end({ eye, target, fov }, { time: t, bloom: 1.1 });
  }

  // -------------------------------------------------------------------------
  // Main loop
  // -------------------------------------------------------------------------

  private frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    const tFrame = performance.now();
    const realDt = Math.max(0.0001, (now - this.lastTime) / 1000);
    const rawDt = Math.min(0.05, realDt);
    this.lastTime = now;
    this.time += rawDt;

    // FPS meter for the dev console (uses the true, unclamped frame time).
    this.debug.frames++;
    this.debug.fpsT += realDt;
    if (this.debug.fpsT >= 0.5) {
      this.debug.fps = Math.round(this.debug.frames / this.debug.fpsT);
      this.debug.frames = 0;
      this.debug.fpsT = 0;
    }

    let t = performance.now();
    const frame = this.input.poll(rawDt);
    this.perf.add("input", performance.now() - t);
    if (frame.anyPressed) this.audio.unlock();
    this.audio.setMusicTrack(this.musicTrackForState());

    if (this.toastT > 0) {
      this.toastT -= rawDt;
      if (this.toastT <= 0) this.toastEl.classList.remove("show");
    }

    // Simulation dt (respects freeze / tick / timescale).
    let dt = rawDt * this.debug.timeScale;
    if (this.debug.frozen) {
      if (this.debug.stepFrames > 0) {
        this.debug.stepFrames--;
        dt = 1 / 60;
      } else {
        dt = 0;
      }
    }

    const consoleOpen = this.dev.open;

    try {
      if (this.overlay) {
        if (!consoleOpen) {
          t = performance.now();
          this.handleUiFrame(frame, true);
          this.perf.add("ui", performance.now() - t);
        }
      } else if (this.screen === "combat" && this.arena) {
        if (dt > 0) {
          const arena = this.arena;
          if (arena.hitstop > 0) {
            arena.hitstop = Math.max(0, arena.hitstop - rawDt);
          } else {
            arena.autoShoot = this.settings.autoShoot;
            arena.aimAssist = this.settings.aimAssist;
            const mouseWorld = frame.aimMode === "mouse" ? this.renderer.screenToGround(frame.mouseX, frame.mouseY, 0.5) : null;
            t = performance.now();
            arena.update(dt, frame, mouseWorld);
            this.perf.add("sim", performance.now() - t);
            if (this.run && this.arena === arena) this.run.hp = arena.player.hp;
          }
        }
        if (!consoleOpen && this.screen === "combat" && this.arena) {
          if (frame.pausePressed) this.openOverlay("character");
          else if (frame.inventoryPressed) this.openOverlay(this.run?.mode === "roguelike" ? "character" : "inventory");
        }
      } else if (!consoleOpen) {
        t = performance.now();
        this.handleUiFrame(frame, false);
        this.perf.add("ui", performance.now() - t);
      }
    } catch (err) {
      this.handleRuntimeError(err);
    }

    try {
      this.renderScene(rawDt);
    } catch (err) {
      // A rendering failure must never leave the simulation running invisibly.
      console.error("[HELLCUBE] render error:", err);
      this.perfOverlay.hide();
      this.handleRuntimeError(err);
    }
    this.perf.endFrame(realDt * 1000, performance.now() - tFrame);
  };

  /** Which music track belongs to the current screen (baked loops crossfade; synth fallback ignores it). */
  private musicTrackForState(): MusicTrack {
    switch (this.screen) {
      case "title":
      case "create":
      case "roguelike":
      case "howto":
      case "options":
      case "death":
        return "title";
      case "hub":
      case "victory":
        return "hub";
      case "combat":
        return this.arena?.bossEncounter ? "boss" : "combat";
      default:
        return "combat";
    }
  }

  /** Keeps a runtime exception from turning into an endless "ghost" simulation: log it and pause safely. */
  private handleRuntimeError(err: unknown): void {
    this.runtimeErrorCount++;
    if (this.runtimeErrorCount <= 5) console.error("[HELLCUBE] runtime error:", err);
    if (this.overlay) return;
    const msg = err instanceof Error ? err.message : String(err);
    if (this.screen === "combat" && this.run && this.arena) {
      this.debug.frozen = false;
      this.openOverlay("character");
      this.toast(`A glitch paused the game (${msg.slice(0, 70)}). Resume to continue.`, 5);
    } else {
      this.toast(`Something went wrong: ${msg.slice(0, 80)}`, 4);
    }
  }

  // -------------------------------------------------------------------------
  // Persistence helpers
  // -------------------------------------------------------------------------

  private persistCampaign(): void {
    if (this.campaign) saveCampaign(this.campaign);
  }

  private afterStateChange(): void {
    if (this.run && this.run.mode === "campaign" && this.campaign) {
      syncRunToCampaign(this.campaign, this.run);
      saveCampaign(this.campaign);
    }
  }

  private finalizeCampaignStats(run: RunState): void {
    if (!this.campaign) return;
    this.campaign.stats.kills += run.stats.kills;
    this.campaign.stats.totalAsh += run.stats.ashEarned;
    this.campaign.stats.bestDepth = Math.max(this.campaign.stats.bestDepth, (run.act - 1) * 8 + run.depth);
  }

  // -------------------------------------------------------------------------
  // Run lifecycle
  // -------------------------------------------------------------------------

  private openHub(tab: HubTab = "expedition"): void {
    if (!this.campaign) return;
    this.screen = "hub";
    this.overlay = null;
    this.overlayRoot.innerHTML = "";
    this.overlayRoot.classList.remove("active");
    this.run = null;
    this.arena = null;
    this.hud.detach();
    this.hubTab = tab;
    this.startAct = clamp(this.campaign.unlockedAct, 1, FINAL_ACT);
    this.makeHubShop();
    this.focusEl = null;
    this.audio.startMusic();
    this.renderAll(tab === "expedition" ? "hub-descend" : `hub-tab-${tab}`);
  }

  private makeHubShop(): void {
    if (!this.campaign) return;
    const c = this.campaign;
    const rng = new Rng(randomSeed());
    const ilvl = itemLevelFor(c.unlockedAct, 4);
    const slots: Slot[] = ["weapon", "armor", "trinket", "weapon"];
    rng.shuffle(slots);
    const weaponId = getCharacter(c.characterId).weapon;
    const items = slots.map((slot) => generateItem(rng, ilvl, { slot, rarityBoost: 0.18, weaponId }));
    this.hubShop = {
      items,
      healCost: 0,
      flaskPrices: {
        blood_flask: consumableBuyPrice("blood_flask", ilvl),
        hellfire_flask: consumableBuyPrice("hellfire_flask", ilvl),
      },
    };
    this.hubIlvl = ilvl;
    this.hubBought.clear();
  }

  private beginCampaignRun(act: number): void {
    if (!this.campaign) return;
    this.campaign.stats.runs++;
    this.startAct = clamp(act, 1, this.campaign.unlockedAct);
    saveCampaign(this.campaign);
    this.run = startCampaignRun(this.campaign, this.startAct);
    this.arena = null;
    this.overlay = null;
    this.overlayRoot.innerHTML = "";
    this.overlayRoot.classList.remove("active");
    this.hud.detach();
    this.focusEl = null;
    this.screen = "map";
    this.sfx("portal");
    this.renderAll(this.mapDefaultFocus());
  }

  private mapDefaultFocus(): string | undefined {
    const id = this.run?.available[0];
    return id ? `node-${id}` : undefined;
  }

  private beginRoguelike(charId: string): void {
    this.run = startRoguelikeRun(charId);
    this.arena = null;
    this.overlay = null;
    this.overlayRoot.innerHTML = "";
    this.overlayRoot.classList.remove("active");
    this.hud.detach();
    this.focusEl = null;
    this.screen = "map";
    this.sfx("portal");
    this.renderAll(this.mapDefaultFocus());
  }

  private selectNode(nodeId: string): void {
    if (!this.run) return;
    const node = enterNode(this.run, nodeId);
    if (!node) return;
    this.pendingEvent = null;
    this.sfx("confirm");
    switch (node.type) {
      case "battle":
      case "elite":
      case "boss":
        this.startCombat();
        break;
      case "treasure":
        this.run.pendingReward = createReward(this.run, "treasure");
        this.screen = "reward";
        this.renderAll("reward-0");
        break;
      case "shop":
        this.run.pendingShop = createShop(this.run);
        this.shopSold.clear();
        this.shopHealUsed = false;
        this.screen = "shop";
        this.renderAll("shop-buy-0");
        break;
      case "rest":
        this.restChoice = null;
        this.screen = "rest";
        this.renderAll("rest-heal");
        break;
      case "event": {
        const perk = rollPerk(this.run.rng, this.run.perks);
        if (perk) {
          this.pendingEvent = { perk, ash: 18 + this.run.depth * 4 + this.run.act * 6 };
          this.screen = "event";
          this.renderAll("event-perk");
        } else {
          // All perks already owned: the altar pays out a cache instead.
          this.run.pendingReward = createReward(this.run, "treasure");
          this.screen = "reward";
          this.renderAll("reward-0");
        }
        break;
      }
    }
  }

  private startCombat(): void {
    if (!this.run) return;
    this.overlay = null;
    this.overlayRoot.innerHTML = "";
    this.overlayRoot.classList.remove("active");
    const arena = new Arena(this.run, {
      sfx: (name, opts) => this.audio.sfx(name, opts),
      rumble: (s, w, m) => this.input.rumble(s, w, m),
      onCleared: () => this.onArenaCleared(),
      onDeath: () => this.onArenaDeath(),
      onLevelUp: () => this.openLevelUp(),
    });
    arena.god = this.debug.god;
    arena.autoShoot = this.settings.autoShoot;
    arena.aimAssist = this.settings.aimAssist;
    this.arena = arena;
    this.screen = "combat";
    this.ui.classList.remove("active");
    this.screenRoot.style.display = "none";
    this.screenRoot.innerHTML = "";
    this.renderedScreen = "combat";
    this.focusEl = null;
    this.hud.attach(arena, this.run);
    this.audio.sfx("portal", { vol: 0.35 });
  }

  private onArenaCleared(): void {
    if (!this.run || !this.arena) return;
    const arena = this.arena;
    this.run.hp = Math.max(1, arena.player.hp);
    this.clearToast();
    const type = this.run.nodeType;
    this.arena = null;
    this.hud.detach();
    this.overlay = null;
    this.overlayRoot.innerHTML = "";
    this.overlayRoot.classList.remove("active");
    this.focusEl = null;
    this.sfx("confirm");

    if (type === "boss") {
      finishNode(this.run);
      if (this.run.act >= FINAL_ACT) {
        this.finishRunVictory();
        return;
      }
      advanceAct(this.run);
      this.afterStateChange();
      this.screen = "map";
      const nextAct = getAct(this.run.act);
      this.toast(`ACT ${ROMAN[this.run.act - 1]} — ${nextAct.name}: ${nextAct.tagline}`, 4.5);
      this.renderAll(this.mapDefaultFocus());
      return;
    }

    this.run.pendingReward = createReward(this.run, type === "elite" ? "elite" : "battle");
    this.afterStateChange();
    this.screen = "reward";
    this.renderAll("reward-0");
  }

  private onArenaDeath(): void {
    if (!this.run) return;
    const run = this.run;
    run.hp = 0;
    this.clearToast();
    this.arena = null;
    this.hud.detach();
    this.overlay = null;
    this.overlayRoot.innerHTML = "";
    this.overlayRoot.classList.remove("active");
    this.focusEl = null;
    let ashLost = 0;
    if (run.mode === "campaign" && this.campaign) {
      const before = run.ash;
      run.ash = Math.floor(run.ash * 0.8);
      ashLost = before - run.ash;
      this.campaign.stats.deaths++;
      this.finalizeCampaignStats(run);
      syncRunToCampaign(this.campaign, run);
      this.campaign.ash = Math.max(0, run.ash);
      saveCampaign(this.campaign);
    }
    recordRunTelemetry(run, "death");
    this.deathAshLost = ashLost;
    this.screen = "death";
    this.sfx("back");
    this.renderAll(run.mode === "campaign" ? "death-hub" : "death-retry");
  }

  private finishRunVictory(): void {
    if (!this.run) return;
    const run = this.run;
    this.clearToast();
    if (run.mode === "campaign" && this.campaign) {
      this.campaign.stats.wins++;
      this.finalizeCampaignStats(run);
      syncRunToCampaign(this.campaign, run);
      this.campaign.torment = Math.max(this.campaign.torment, run.torment + 1);
      this.campaign.unlockedAct = FINAL_ACT;
      saveCampaign(this.campaign);
    }
    recordRunTelemetry(run, "win");
    this.screen = "victory";
    this.overlay = null;
    this.arena = null;
    this.hud.detach();
    this.focusEl = null;
    this.sfx("levelup");
    this.renderAll("victory-again");
  }

  private abandonRun(): void {
    if (!this.run) return;
    const run = this.run;
    recordRunTelemetry(run, "abandon");
    this.closeOverlay();
    if (run.mode === "campaign" && this.campaign) {
      this.finalizeCampaignStats(run);
      syncRunToCampaign(this.campaign, run);
      saveCampaign(this.campaign);
      this.run = null;
      this.arena = null;
      this.hud.detach();
      this.toast("Run abandoned. Gear, levels and Ash kept.");
      this.openHub("expedition");
    } else {
      this.run = null;
      this.arena = null;
      this.hud.detach();
      this.screen = "title";
      this.focusEl = null;
      this.renderAll();
    }
  }

  private leaveShop(): void {
    if (!this.run || this.screen !== "shop") return;
    this.run.pendingShop = null;
    this.finishCurrentNodeAndMap();
  }

  private leaveRest(): void {
    if (!this.run || this.screen !== "rest" || !this.restChoice) return;
    this.finishCurrentNodeAndMap();
  }

  private finishCurrentNodeAndMap(): void {
    if (!this.run) return;
    finishNode(this.run);
    this.afterStateChange();
    this.screen = "map";
    this.overlay = null;
    this.overlayRoot.innerHTML = "";
    this.overlayRoot.classList.remove("active");
    this.focusEl = null;
    this.sfx("confirm");
    this.renderAll(this.mapDefaultFocus());
  }

  private finishReward(item: Item | null): void {
    if (!this.run?.pendingReward) return;
    const res = claimReward(this.run, item);
    if (res.note) this.toast(res.note);
    this.sfx(item ? "equip" : "coin");
    this.finishCurrentNodeAndMap();
  }

  private finishPerk(perkId: string): void {
    if (!this.run?.pendingReward) return;
    const res = claimPerk(this.run, perkId);
    if (res.note) this.toast(res.note);
    this.sfx("equip");
    this.finishCurrentNodeAndMap();
  }

  // -------------------------------------------------------------------------
  // Overlay (pause / inventory / character)
  // -------------------------------------------------------------------------

  /** Opens the mandatory level-up attribute picker (campaign only). */
  private openLevelUp(): void {
    if (!this.run || this.run.mode !== "campaign" || this.run.attrPoints <= 0) return;
    // All attributes maxed: there is nothing to choose, so never open a modal that cannot close.
    if (!ATTRS.some((a) => this.run!.baseAttrs[a] < ATTR_MAX)) {
      this.run.attrPoints = 0;
      this.afterStateChange();
      return;
    }
    // A level-up replaces whatever dialog is open; it never stacks a second modal on top.
    this.overlayRoot.innerHTML = "";
    this.overlayRoot.classList.remove("active");
    this.overlay = { tab: "character", levelUp: true };
    this.confirmAbandon = false;
    this.focusEl = null;
    // Opening a modal drops any buffered combat edge (dash/confirm) so it cannot click a choice.
    this.input.clearEdges();
    const attr = ATTRS.find((a) => this.run!.baseAttrs[a] < ATTR_MAX);
    this.renderOverlay(attr ? `levelup-attr-${attr}` : "levelup-continue");
  }

  private openOverlay(tab: OverlayTab): void {
    if (!this.run) return;
    // Single-modal invariant: never open a menu over a menu that is already open.
    if (this.overlay) return;
    if (this.run.mode === "roguelike" && tab === "inventory") tab = "character";
    this.overlayOpener = this.screen === "combat" ? undefined : this.focusEl?.dataset.fid;
    this.focusEl?.classList.remove("focused");
    this.overlay = { tab };
    this.confirmAbandon = false;
    this.sfx("click");
    this.focusEl = null;
    this.input.clearEdges();
    this.renderOverlay(this.defaultOverlayFocus(tab));
  }

  /** Clears any open overlay without touching focus; used by screen transitions. */
  private clearOverlayState(): void {
    this.overlayOpener = undefined;
    this.overlay = null;
    this.confirmAbandon = false;
    this.overlayRoot.innerHTML = "";
    this.overlayRoot.classList.remove("active");
    this.overlayRoot.classList.remove("screen-mode");
    this.screenRoot.inert = false;
  }

  /** Where the focus should land when an overlay tab is opened with a gamepad. */
  private defaultOverlayFocus(tab: OverlayTab): string | undefined {
    if (tab === "inventory") {
      const first = this.run?.inventory.items[0];
      return first ? `ov-equip-${first.uid}` : "ov-tab-inventory";
    }
    if (tab === "character" && this.run && this.run.attrPoints > 0) {
      const attr = ATTRS.find((a) => this.run!.baseAttrs[a] < ATTR_MAX);
      if (attr) return `ov-attr-${attr}`;
    }
    return `ov-tab-${tab}`;
  }

  private closeOverlay(force = false): void {
    if (!this.overlay) return;
    // Mandatory level-up modal: only the explicit CONTINUE after spending all points closes it.
    if (this.overlay.levelUp && !force) return;
    this.overlay = null;
    this.confirmAbandon = false;
    this.overlayRoot.innerHTML = "";
    this.overlayRoot.classList.remove("active");
    this.overlayRoot.classList.remove("screen-mode");
    this.screenRoot.inert = false;
    if (this.screen !== "combat") this.screenRoot.style.display = "";
    this.focusEl = null;
    this.input.clearEdges();
    if (this.screen !== "combat") this.applyFocus(this.ui, this.overlayOpener);
    this.overlayOpener = undefined;
  }

  private overlayRefresh(preferred?: string): void {
    if (this.arena) this.arena.refreshStats();
    this.afterStateChange();
    this.renderOverlay(preferred);
  }

  // -------------------------------------------------------------------------
  // Action dispatch
  // -------------------------------------------------------------------------

  private handleAction(action: string, ds: DOMStringMap): void {
    const arg = ds.arg ?? "";
    switch (action) {
      // ----- Title -----
      case "continue":
        this.confirmNewCampaign = false;
        if (this.campaign) {
          this.sfx("confirm");
          this.openHub("expedition");
        }
        break;
      case "new-campaign":
        // Replacing an existing campaign is destructive: two-step confirm on the same button.
        if (this.screen === "title" && this.campaign && !this.confirmNewCampaign) {
          this.confirmNewCampaign = true;
          this.sfx("click");
          this.renderAll("menu-new");
          break;
        }
        this.confirmNewCampaign = false;
        this.create = this.freshCreateState();
        this.screen = "create";
        this.clearOverlayState();
        this.focusEl = null;
        this.sfx("confirm");
        this.renderAll("char-heel");
        break;
      case "roguelike":
        this.confirmNewCampaign = false;
        this.clearOverlayState();
        this.screen = "roguelike";
        this.focusEl = null;
        this.sfx("confirm");
        this.renderAll(`rl-${this.rlSelected}`);
        break;
      case "howto":
        this.confirmNewCampaign = false;
        this.clearOverlayState();
        this.optionsReturn = this.screen;
        this.screen = "howto";
        this.focusEl = null;
        this.sfx("click");
        this.renderAll("howto-back");
        break;
      case "options":
        this.confirmNewCampaign = false;
        this.clearOverlayState();
        this.optionsReturn = this.screen;
        this.confirmErase = false;
        this.screen = "options";
        this.focusEl = null;
        this.sfx("click");
        this.renderAll("options-back");
        break;
      case "howto-back":
      case "options-back":
        this.confirmErase = false;
        this.screen = this.optionsReturn;
        this.sfx("back");
        this.renderAll();
        break;

      // ----- Creation -----
      case "create-back":
        this.clearOverlayState();
        this.confirmNewCampaign = false;
        this.screen = "title";
        this.sfx("back");
        this.renderAll();
        break;
      case "create-char": {
        this.create.characterId = arg;
        // No custom hero name: the Heel's own name is the character name.
        this.create.name = getCharacter(arg).name;
        this.create.error = null;
        this.sfx("click");
        this.renderAll(`char-${arg}`);
        break;
      }
      case "attr-inc":
      case "attr-dec": {
        const a = arg as Attr;
        if (!ATTRS.includes(a)) break;
        if (action === "attr-inc") {
          const spent = ATTRS.reduce((sum, k) => sum + (this.create.baseAttrs[k] - ATTR_BASE), 0);
          if (spent >= ATTR_FREE_POINTS || this.create.baseAttrs[a] >= ATTR_MAX) {
            this.sfx("denied");
            break;
          }
          this.create.baseAttrs[a]++;
        } else {
          if (this.create.baseAttrs[a] <= ATTR_BASE) break;
          this.create.baseAttrs[a]--;
        }
        this.create.error = null;
        this.sfx("click");
        const spentNow = ATTRS.reduce((sum, k) => sum + (this.create.baseAttrs[k] - ATTR_BASE), 0);
        if (action === "attr-inc" && spentNow >= ATTR_FREE_POINTS) {
          // All points allocated: send focus to PICK TRAITS (first enabled trait).
          const nextTrait = TRAITS.find((t) => this.create.traits.includes(t.id));
          this.renderAll(`trait-${nextTrait ? nextTrait.id : TRAITS[0].id}`);
        } else if (action === "attr-dec" && this.create.baseAttrs[a] <= ATTR_BASE) {
          this.renderAll(`attr-inc-${a}`);
        } else {
          this.renderAll(`attr-${action === "attr-inc" ? "inc" : "dec"}-${a}`);
        }
        break;
      }
      case "trait-toggle": {
        const idx = this.create.traits.indexOf(arg);
        if (idx >= 0) this.create.traits.splice(idx, 1);
        else if (this.create.traits.length < TRAIT_PICKS) this.create.traits.push(arg);
        else {
          this.sfx("denied");
          break;
        }
        this.create.error = null;
        this.sfx("click");
        this.renderAll(`trait-${arg}`);
        break;
      }
      case "create-start": {
        const input = { name: this.create.name, characterId: this.create.characterId, traits: this.create.traits, baseAttrs: this.create.baseAttrs };
        const err = validateCreation(input);
        if (err) {
          this.create.error = err;
          this.sfx("denied");
          this.renderAll("create-start");
          break;
        }
        this.campaign = createCampaign(input);
        saveCampaign(this.campaign);
        this.sfx("confirm");
        this.toast(`${this.campaign.name} enters The Block.`, 3.5);
        this.openHub("expedition");
        break;
      }

      // ----- Roguelike select -----
      case "rl-char":
        this.rlSelected = arg;
        this.rlPreview = null;
        this.rlHover = null;
        this.sfx("click");
        // Picking a Heel moves focus straight to START; go back to the roster to pick another.
        this.renderAll("rl-start");
        break;
      case "rl-start":
        this.sfx("confirm");
        this.beginRoguelike(this.rlSelected);
        break;
      case "rl-back":
        this.clearOverlayState();
        this.confirmNewCampaign = false;
        this.screen = "title";
        this.sfx("back");
        this.renderAll();
        break;

      // ----- Hub -----
      case "hub-tab":
        this.hubTab = arg as HubTab;
        this.sfx("click");
        this.renderAll(`hub-tab-${arg}`);
        break;
      case "hub-title":
        this.persistCampaign();
        this.clearOverlayState();
        this.screen = "title";
        this.sfx("back");
        this.renderAll();
        break;
      case "hub-start-act": {
        const act = parseInt(arg, 10);
        if (this.campaign && act <= this.campaign.unlockedAct) {
          this.startAct = act;
          this.sfx("click");
          this.renderAll(`hub-act-${act}`);
        }
        break;
      }
      case "hub-descend":
        this.sfx("confirm");
        this.beginCampaignRun(this.startAct);
        break;
      case "hub-attr": {
        const a = arg as Attr;
        if (this.campaign && spendAttrPoint(this.campaign, a)) {
          this.sfx("equip");
          saveCampaign(this.campaign);
        } else this.sfx("denied");
        this.renderAll(`hub-attr-${a}`);
        break;
      }
      case "hub-equip": {
        if (this.campaign && equipFromBag(this.campaign, arg)) {
          this.sfx("equip");
          saveCampaign(this.campaign);
        } else this.sfx("denied");
        this.renderAll("hub-tab-inventory");
        break;
      }
      case "hub-unequip": {
        if (this.campaign && unequipSlot(this.campaign, arg as Slot)) {
          this.sfx("equip");
          saveCampaign(this.campaign);
        } else {
          this.sfx("denied");
          this.toast("Bag is full.");
        }
        this.renderAll(`hub-unequip-${arg}`);
        break;
      }
      case "hub-sell": {
        if (!this.campaign) break;
        const price = sellBagItem(this.campaign, arg);
        if (price > 0) {
          this.campaign.ash += price;
          saveCampaign(this.campaign);
          this.sfx("coin");
          this.toast(`Sold for ${price} Ash.`, 1.8);
        }
        this.renderAll();
        break;
      }
      case "hub-sell-cons": {
        if (!this.campaign) break;
        const price = sellConsumable(this.campaign.inventory, arg as ConsumableId);
        if (price > 0) {
          this.campaign.ash += price;
          saveCampaign(this.campaign);
          this.sfx("coin");
        } else this.sfx("denied");
        this.renderAll(`hub-sell-cons-${arg}`);
        break;
      }
      case "hub-buy": {
        if (!this.campaign || !this.hubShop) break;
        const idx = parseInt(arg, 10);
        const item = this.hubShop.items[idx];
        if (!item || this.hubBought.has(idx)) break;
        const price = Math.round(item.value * 1.5);
        if (this.campaign.ash < price) {
          this.sfx("denied");
          this.toast("Not enough Ash.");
          break;
        }
        if (this.campaign.inventory.items.length >= 30) {
          this.sfx("denied");
          this.toast("Bag is full. Sell or equip something first.");
          break;
        }
        this.campaign.ash -= price;
        this.campaign.inventory.items.push(item);
        this.hubBought.add(idx);
        saveCampaign(this.campaign);
        this.sfx("buy");
        this.toast(`Bought ${item.name} for ${price} Ash.`, 2.2);
        this.renderAll();
        break;
      }
      case "hub-buy-cons": {
        if (!this.campaign || !this.hubShop) break;
        const id = arg as ConsumableId;
        const price = this.hubShop.flaskPrices[id];
        if (this.campaign.ash < price) {
          this.sfx("denied");
          this.toast("Not enough Ash.");
          break;
        }
        this.campaign.ash -= price;
        addConsumable(this.campaign.inventory, id, 1);
        saveCampaign(this.campaign);
        this.sfx("buy");
        this.renderAll(`hub-buy-cons-${id}`);
        break;
      }

      // ----- Map -----
      case "enter-node":
        this.selectNode(arg);
        break;
      case "map-inventory":
        this.openOverlay(this.run?.mode === "roguelike" ? "character" : "inventory");
        break;
      case "map-menu":
        this.openOverlay("character");
        break;

      // ----- Reward -----
      case "pick-reward": {
        const item = this.run?.pendingReward?.items.find((i) => i.uid === arg) ?? null;
        this.finishReward(item);
        break;
      }
      case "pick-perk":
        this.finishPerk(arg);
        break;
      case "skip-reward":
        this.finishReward(null);
        break;

      // ----- Shop -----
      case "shop-buy": {
        if (!this.run?.pendingShop) break;
        const idx = parseInt(arg, 10);
        const item = this.run.pendingShop.items[idx];
        if (!item || this.shopSold.has(idx)) break;
        const price = Math.round(item.value * 1.5);
        if (this.run.ash < price) {
          this.sfx("denied");
          this.toast("Not enough Ash.");
          break;
        }
        if (this.run.mode === "roguelike") {
          // No bag in roguelike: buying applies the item to the Heel immediately.
          this.run.ash -= price;
          const applied = applyRoguelikeItem(this.run, item);
          this.shopSold.add(idx);
          this.sfx("buy");
          this.toast(applied.note, 2.4);
          this.afterStateChange();
          this.renderAll("shop-leave");
          break;
        }
        if (this.run.inventory.items.length >= 30) {
          this.sfx("denied");
          this.toast("Bag is full.");
          break;
        }
        this.run.ash -= price;
        this.run.inventory.items.push(item);
        this.shopSold.add(idx);
        this.sfx("buy");
        this.afterStateChange();
        this.renderAll("shop-leave");
        break;
      }
      case "shop-buy-cons": {
        if (!this.run?.pendingShop) break;
        const id = arg as ConsumableId;
        const price = this.run.pendingShop.flaskPrices[id];
        if (this.run.ash < price) {
          this.sfx("denied");
          this.toast("Not enough Ash.");
          break;
        }
        this.run.ash -= price;
        addConsumable(this.run.inventory, id, 1);
        this.sfx("buy");
        this.afterStateChange();
        this.renderAll(`shop-buy-cons-${id}`);
        break;
      }
      case "shop-heal": {
        if (!this.run?.pendingShop || this.shopHealUsed) break;
        const cost = this.run.pendingShop.healCost;
        const maxHp = this.runStats().maxHp;
        if (this.run.ash < cost) {
          this.sfx("denied");
          this.toast("Not enough Ash.");
          break;
        }
        if (this.run.hp >= maxHp - 0.5) {
          this.sfx("denied");
          break;
        }
        this.run.ash -= cost;
        this.run.hp = Math.min(maxHp, this.run.hp + Math.round(maxHp * 0.4));
        this.shopHealUsed = true;
        this.sfx("heal");
        this.toast("Blood Bath: +40% HP.", 2);
        this.afterStateChange();
        this.renderAll("shop-leave");
        break;
      }
      case "shop-sell": {
        if (!this.run) break;
        const price = sellBagItem(this.run, arg);
        if (price > 0) {
          this.run.ash += price;
          this.sfx("coin");
          this.afterStateChange();
        }
        this.renderAll("shop-leave");
        break;
      }
      case "shop-sell-cons": {
        if (!this.run) break;
        const price = sellConsumable(this.run.inventory, arg as ConsumableId);
        if (price > 0) {
          this.run.ash += price;
          this.sfx("coin");
          this.afterStateChange();
        } else this.sfx("denied");
        this.renderAll(`shop-sell-cons-${arg}`);
        break;
      }
      case "shop-leave":
        this.leaveShop();
        break;

      // ----- Rest -----
      case "rest-heal": {
        if (!this.run || this.restChoice) break;
        const maxHp = this.runStats().maxHp;
        this.run.hp = Math.min(maxHp, this.run.hp + Math.round(maxHp * 0.45));
        this.restChoice = "heal";
        this.sfx("heal");
        this.afterStateChange();
        this.renderAll("rest-leave");
        break;
      }
      case "rest-temper": {
        if (!this.run || this.restChoice) break;
        const w = this.run.equipment.weapon;
        if (w?.weapon) {
          w.weapon.damage *= 1.08;
          if (!w.name.endsWith("✦")) w.name = `${w.name} ✦`;
          this.sfx("equip");
          this.toast("Weapon tempered: +8% damage.", 2.5);
        }
        this.restChoice = "temper";
        this.afterStateChange();
        this.renderAll("rest-leave");
        break;
      }
      case "rest-leave":
        this.leaveRest();
        break;

      // ----- Altar event -----
      case "event-perk": {
        if (!this.run || !this.pendingEvent) break;
        const perk = this.pendingEvent.perk;
        this.run.perks.push(perk.id);
        const cost = Math.max(1, Math.round(this.run.hp * 0.25));
        this.run.hp = Math.max(1, this.run.hp - cost);
        this.pendingEvent = null;
        this.sfx("equip");
        this.toast(`Perk gained: ${perk.name} (-${cost} HP).`, 2.8);
        this.finishCurrentNodeAndMap();
        break;
      }
      case "event-leave": {
        if (!this.run || !this.pendingEvent) break;
        const ash = this.pendingEvent.ash;
        this.run.ash += ash;
        this.run.stats.ashEarned += ash;
        this.pendingEvent = null;
        this.sfx("coin");
        this.toast(`+${ash} Ash.`, 2);
        this.finishCurrentNodeAndMap();
        break;
      }

      // ----- End screens -----
      case "death-hub":
        this.sfx("confirm");
        this.openHub("expedition");
        break;
      case "death-again": {
        if (this.run?.mode !== "campaign" || !this.campaign) break;
        const act = this.run.act;
        this.sfx("confirm");
        this.beginCampaignRun(act);
        break;
      }
      case "death-retry": {
        const charId = this.run?.characterId ?? this.rlSelected;
        this.sfx("confirm");
        this.beginRoguelike(charId);
        break;
      }
      case "death-title":
        this.clearOverlayState();
        this.run = null;
        this.screen = "title";
        this.sfx("back");
        this.renderAll();
        break;
      case "victory-hub":
        this.sfx("confirm");
        this.openHub("expedition");
        break;
      case "victory-again":
        this.sfx("confirm");
        this.beginCampaignRun(1);
        break;
      case "victory-newrun":
        this.clearOverlayState();
        this.run = null;
        this.screen = "roguelike";
        this.sfx("confirm");
        this.renderAll(`rl-${this.rlSelected}`);
        break;
      case "victory-title":
        this.clearOverlayState();
        this.run = null;
        this.screen = "title";
        this.sfx("back");
        this.renderAll();
        break;

      // ----- Options -----
      case "opt-toggle": {
        const key = arg as "muted" | "shake" | "damageNumbers" | "autoShoot" | "aimAssist" | "showPerf" | "reduceFlash";
        if (key === "muted" || key === "shake" || key === "damageNumbers" || key === "autoShoot" || key === "aimAssist" || key === "showPerf" || key === "reduceFlash") {
          this.settings[key] = !this.settings[key];
          this.applyAudioSettings();
          saveSettings(this.settings);
          if (this.arena) {
            this.arena.autoShoot = this.settings.autoShoot;
            this.arena.aimAssist = this.settings.aimAssist;
          }
          if (key === "showPerf") this.perfOverlay.reset();
          this.sfx("click");
          const short = key === "damageNumbers" ? "damage" : key === "autoShoot" ? "autoshoot" : key === "aimAssist" ? "aimassist" : key === "showPerf" ? "perf" : key === "reduceFlash" ? "reduceflash" : key;
          this.renderAll(this.overlay ? `ov-opt-${short}` : `opt-${short}`);
        }
        break;
      }
      case "opt-fullscreen":
        this.sfx("click");
        try {
          if (document.fullscreenElement) void document.exitFullscreen();
          else void document.documentElement.requestFullscreen();
        } catch {
          // ignore
        }
        break;
      case "opt-erase": {
        if (!this.confirmErase) {
          this.confirmErase = true;
          this.sfx("click");
        } else {
          deleteCampaign();
          this.campaign = null;
          this.confirmErase = false;
          this.sfx("back");
          this.toast("Campaign erased.", 2.5);
        }
        this.renderAll(this.overlay ? "ov-opt-erase" : "opt-erase");
        break;
      }

      // ----- Overlay -----
      case "levelup-attr": {
        if (!this.run || !this.overlay?.levelUp) break;
        if (spendAttrPoint(this.run, arg as Attr)) {
          this.sfx("equip");
          if (this.arena) this.arena.refreshStats();
          this.afterStateChange();
          if (this.run.attrPoints > 0) {
            const next = ATTRS.find((a) => this.run!.baseAttrs[a] < ATTR_MAX);
            this.renderOverlay(next ? `levelup-attr-${next}` : "levelup-continue");
          } else {
            this.renderOverlay("levelup-continue");
          }
        } else {
          this.sfx("denied");
        }
        break;
      }
      case "levelup-continue":
        if (this.run && this.overlay?.levelUp) {
          const canSpend = ATTRS.some((a) => this.run!.baseAttrs[a] < ATTR_MAX);
          if (this.run.attrPoints <= 0 || !canSpend) {
            if (!canSpend) this.run.attrPoints = 0;
            this.sfx("confirm");
            this.closeOverlay(true);
          }
        }
        break;
      case "overlay-close":
        if (this.overlay?.levelUp) break;
        this.closeOverlay();
        break;
      case "overlay-tab":
        if (this.overlay) {
          this.overlay.tab = arg as OverlayTab;
          this.confirmAbandon = false;
          this.sfx("click");
          this.renderOverlay(`ov-tab-${arg}`);
        }
        break;
      case "overlay-abandon":
        if (!this.confirmAbandon) {
          this.confirmAbandon = true;
          this.sfx("click");
          this.renderOverlay("ov-abandon");
        } else {
          this.abandonRun();
        }
        break;
      case "ov-equip": {
        if (this.run && this.run.mode === "campaign" && equipFromBag(this.run, arg)) {
          this.sfx("equip");
          // Equipping can lower max HP (cursed / lighter armor): clamp the current HP to the new max.
          this.run.hp = Math.min(this.run.hp, runMaxHp(this.run));
          this.overlayRefresh();
        } else this.sfx("denied");
        break;
      }
      case "ov-unequip": {
        if (this.run && this.run.mode === "campaign" && unequipSlot(this.run, arg as Slot)) {
          this.sfx("equip");
          this.run.hp = Math.min(this.run.hp, runMaxHp(this.run));
          this.overlayRefresh(`ov-unequip-${arg}`);
        } else {
          this.sfx("denied");
          this.toast("Bag is full.");
        }
        break;
      }
      case "ov-attr": {
        if (this.run && spendAttrPoint(this.run, arg as Attr)) {
          this.sfx("equip");
          this.overlayRefresh(`ov-attr-${arg}`);
        } else this.sfx("denied");
        break;
      }
      case "ov-use": {
        if (!this.run) break;
        const id = arg as ConsumableId;
        if (id === "blood_flask") {
          if (this.arena && this.screen === "combat") {
            if (this.arena.useBloodFlask()) this.overlayRefresh(`ov-use-${id}`);
          } else {
            const maxHp = this.runStats().maxHp;
            if ((this.run.inventory.consumables.blood_flask ?? 0) > 0 && this.run.hp < maxHp - 0.5) {
              this.run.inventory.consumables.blood_flask--;
              this.run.hp = Math.min(maxHp, this.run.hp + Math.round(maxHp * 0.35));
              this.sfx("heal");
              this.afterStateChange();
              this.overlayRefresh(`ov-use-${id}`);
            } else this.sfx("denied");
          }
        } else {
          if (this.arena && this.screen === "combat") {
            if (this.arena.useHellfire()) this.overlayRefresh(`ov-use-${id}`);
          } else {
            this.sfx("denied");
            this.toast("Hellfire can only be used in combat.");
          }
        }
        break;
      }
      default:
        break;
    }
  }

  // -------------------------------------------------------------------------
  // Dev console commands
  // -------------------------------------------------------------------------

  devExec(cmd: string): string {
    const parts = cmd.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "";
    const name = parts.shift()!.toLowerCase();
    const a1 = parts[0];
    const a2 = parts[1];
    const a3 = parts[2];
    const carrier = this.run ?? this.campaign;

    switch (name) {
      case "help":
        return [
          "DEV COMMANDS",
          "  freeze [on|off|toggle]       freeze/unfreeze the simulation",
          "  tick|step [n]                advance n frames while frozen (default 1)",
          "  speed|timescale <x>          simulation speed multiplier (0.05 .. 8)",
          "  god [on|off|toggle]          invulnerability",
          "  heal | hurt <n>              heal to full / take n damage",
          "  kill                         kill all enemies in the arena",
          "  clear | winroom              instantly clear the current room",
          "  wave                         finish the survival timer (opens the gate)",
          "  timer <seconds>              set the remaining survival time",
          "  bullets                      clear all enemy bullets",
          "  spawn <grunt|spitter|brute|wisp|boss> [elite]",
          "  dmg <n>                      deal n damage to all enemies",
          "  ash <n> | xp <n> | level [n] | points <n>",
          "  attr <might|vitality|agility|guile> <n>",
          "  give <weapon|armor|trinket|random|baseId> [rarity] [ilvl]",
          "  consume <blood|hellfire> [n]",
          "  room <battle|elite|boss> [act] [depth]   jump straight into an arena",
          "  kit <heel> [act] [depth]     restart a roguelike arena as a specific Heel (test their weapon)",
          "  goto <title|hub|map|roguelike|create>",
          "  nextact | win | die          jump to act / force victory / force death",
          "  tp <x> <z>                   teleport the player",
          "  perf [on|off|toggle|reset]   performance overlay / print a perf snapshot",
          "  assets                       show the baked binary asset pack status",
          "  audio                        show the audio pipeline status (baked pack vs procedural synth)",
          "  perk [id|list]               list perks or grant one to the current run",
          "  telemetry [reset]            show or reset aggregated run telemetry",
          "  state                        print current state",
        ].join("\n");
      case "freeze": {
        if (a1 === "on") this.debug.frozen = true;
        else if (a1 === "off") this.debug.frozen = false;
        else this.debug.frozen = !this.debug.frozen;
        return `frozen=${this.debug.frozen}`;
      }
      case "tick":
      case "step": {
        const n = Math.max(1, parseInt(a1 ?? "1", 10) || 1);
        // In combat, advance the simulation immediately (instant, deterministic frames).
        if (this.arena && this.screen === "combat" && !this.overlay) {
          const idle = makeIdleInput("kbm");
          let done = 0;
          for (let i = 0; i < n; i++) {
            const arena: Arena | null = this.arena;
            if (!arena || this.screen !== "combat") break;
            if (arena.hitstop > 0) {
              arena.hitstop = Math.max(0, arena.hitstop - 1 / 60);
              done++;
              continue;
            }
            arena.autoShoot = this.settings.autoShoot;
            arena.aimAssist = this.settings.aimAssist;
            arena.update(1 / 60, idle, null);
            if (this.run && this.arena === arena) this.run.hp = arena.player.hp;
            done++;
          }
          this.debug.frozen = true;
          return `advanced ${done} frame(s) (frozen=true)`;
        }
        this.debug.frozen = true;
        this.debug.stepFrames += n;
        return `stepping ${n} frame(s) (frozen=true)`;
      }
      case "speed":
      case "timescale": {
        const v = clamp(parseFloat(a1 ?? "1"), 0.05, 8);
        if (!Number.isFinite(v)) return "usage: speed <0.05..8>";
        this.debug.timeScale = v;
        return `timescale=${v}`;
      }
      case "god": {
        if (a1 === "on") this.debug.god = true;
        else if (a1 === "off") this.debug.god = false;
        else this.debug.god = !this.debug.god;
        if (this.arena) this.arena.god = this.debug.god;
        return `god=${this.debug.god}`;
      }
      case "heal": {
        if (this.arena) {
          this.arena.player.hp = this.arena.player.maxHp;
          if (this.run) this.run.hp = this.arena.player.hp;
          return `HP ${Math.round(this.arena.player.hp)}/${this.arena.player.maxHp}`;
        }
        if (this.run) {
          this.run.hp = runMaxHp(this.run);
          return `HP ${this.run.hp}/${runMaxHp(this.run)}`;
        }
        return "No active run.";
      }
      case "hurt": {
        const n = parseFloat(a1 ?? "10") || 10;
        if (this.arena) {
          this.arena.player.iframes = 0;
          this.arena.damagePlayer(n, this.arena.player.x, this.arena.player.z - 1);
          return `HP ${Math.round(this.arena.player.hp)}/${this.arena.player.maxHp}`;
        }
        if (this.run) {
          this.run.hp = Math.max(1, this.run.hp - n);
          return `HP ${this.run.hp}`;
        }
        return "No active run.";
      }
      case "kill":
        if (!this.arena) return "Not in combat.";
        return `killed ${this.arena.devKillAll()} enemies`;
      case "clear":
      case "winroom":
        if (!this.arena) return "Not in combat.";
        this.arena.devForceClear();
        return "room cleared (portal open)";
      case "wave":
        if (!this.arena) return "Not in combat.";
        this.arena.devSkipWave();
        return "survival timer finished";
      case "timer": {
        if (!this.arena) return "Not in combat.";
        if (!this.arena.survival) return "Boss rooms have no survival timer.";
        const sec = parseFloat(a1 ?? "5");
        this.arena.devSetTimer(Number.isFinite(sec) ? sec : 5);
        return `survival timer set to ${this.arena.timeLeft.toFixed(1)}s`;
      }
      case "bullets":
        if (!this.arena) return "Not in combat.";
        return `cleared ${this.arena.devClearBullets()} bullets`;
      case "spawn": {
        if (!this.arena) return "Not in combat.";
        const kind = (a1 ?? "grunt").toLowerCase();
        if (!["grunt", "spitter", "brute", "wisp", "boss"].includes(kind)) return "usage: spawn <grunt|spitter|brute|wisp|boss> [elite]";
        const elite = a2 === "elite" || a2 === "1" || a2 === "true";
        const e = this.arena.devSpawn(kind as never, elite);
        return `spawned ${e.name} (${Math.round(e.hp)} HP) at ${e.x.toFixed(1)}, ${e.z.toFixed(1)}`;
      }
      case "dmg": {
        if (!this.arena) return "Not in combat.";
        const n = parseFloat(a1 ?? "50") || 50;
        this.arena.devDamageAll(n);
        return `dealt ${n} damage to all enemies`;
      }
      case "ash": {
        const n = parseInt(a1 ?? "100", 10);
        if (!Number.isFinite(n)) return "usage: ash <n>";
        if (this.run) {
          this.run.ash = Math.max(0, this.run.ash + n);
          this.afterStateChange();
        } else if (this.campaign) {
          this.campaign.ash = Math.max(0, this.campaign.ash + n);
          saveCampaign(this.campaign);
        } else return "No run or campaign.";
        this.renderAll();
        return `ash=${this.run ? this.run.ash : this.campaign?.ash}`;
      }
      case "xp": {
        if (!this.run) return "No active run.";
        const n = parseInt(a1 ?? "50", 10) || 50;
        if (this.arena) this.arena.devAddXp(n);
        else {
          this.run.xp += n;
          this.afterStateChange();
          this.renderAll();
        }
        return `level=${this.run.level} xp=${this.run.xp}`;
      }
      case "level": {
        if (!this.run) return "No active run.";
        const n = Math.max(1, parseInt(a1 ?? "1", 10) || 1);
        if (this.arena) {
          for (let i = 0; i < n; i++) this.arena.devAddXp(Math.max(1, xpToNext(this.run.level) - this.run.xp));
        } else {
          this.run.level += n;
          this.run.attrPoints += n;
          this.afterStateChange();
          this.renderAll();
        }
        return `level=${this.run.level} attrPoints=${this.run.attrPoints}`;
      }
      case "points": {
        const n = parseInt(a1 ?? "1", 10) || 1;
        if (this.run) this.run.attrPoints += n;
        else if (this.campaign) this.campaign.attrPoints += n;
        else return "No run or campaign.";
        this.afterStateChange();
        this.renderAll();
        return `attrPoints=${this.run ? this.run.attrPoints : this.campaign?.attrPoints}`;
      }
      case "attr": {
        const keyMap: Record<string, Attr> = { might: "might", mig: "might", m: "might", vitality: "vitality", vit: "vitality", v: "vitality", agility: "agility", agi: "agility", a: "agility", guile: "guile", gui: "guile", g: "guile" };
        const key = keyMap[(a1 ?? "").toLowerCase()];
        const n = parseInt(a2 ?? "1", 10);
        if (!key || !Number.isFinite(n)) return "usage: attr <might|vitality|agility|guile> <n>";
        if (carrier) {
          carrier.baseAttrs[key] = clamp(carrier.baseAttrs[key] + n, 1, 40);
          if (this.arena) this.arena.refreshStats();
          this.afterStateChange();
          this.renderAll();
          return `${key}=${carrier.baseAttrs[key]}`;
        }
        return "No run or campaign.";
      }
      case "give": {
        if (!carrier) return "No run or campaign.";
        const rng = new Rng(randomSeed());
        const target = (a1 ?? "random").toLowerCase();
        const rarityArg = a2?.toLowerCase() as Rarity | undefined;
        const ilvlArg = a3 ? parseInt(a3, 10) : undefined;
        const ilvl = ilvlArg && Number.isFinite(ilvlArg) ? ilvlArg : this.run ? itemLevelFor(this.run.act, this.run.depth) : itemLevelFor(this.campaign?.unlockedAct ?? 1, 4);
        let item: Item;
        const sigWeapon = getCharacter(this.run ? this.run.characterId : this.campaign ? this.campaign.characterId : "heel").weapon;
        if (target === "weapon" || target === "armor" || target === "trinket") {
          item = generateItem(rng, ilvl, { slot: target as Slot, rarityBoost: 0.25, weaponId: sigWeapon });
        } else if (target === "random") {
          item = generateItem(rng, ilvl, { rarityBoost: 0.25 });
        } else {
          const baseId = WEAPON_BASES[target] ? target : GEAR_BASES.find((g) => g.id === target)?.id;
          if (!baseId) return `Unknown base "${target}". Try: nailgun, scattergun, repeater, handcannon, hexorb, plate, leather, harness, rags, sigil, fang, coin, heart, feather, die`;
          item = generateItem(rng, ilvl, { baseId, rarityBoost: 0.25 });
        }
        if (rarityArg && RARITIES.includes(rarityArg)) {
          // Re-roll with the requested rarity.
          item = generateItem(rng, ilvl, { baseId: item.defId, rarity: rarityArg });
        }
        if (this.run && this.run.mode === "roguelike") {
          // No bag in roguelike: generated items go straight onto the Heel like loot picks.
          const applied = applyRoguelikeItem(this.run, item);
          this.afterStateChange();
          this.renderAll();
          return `+ ${item.name} [${item.rarity} ${item.slot} iLvl ${item.ilvl}] — ${applied.kind === "weapon" ? "equipped" : "stacked"} | ${itemStatLines(item).slice(0, 2).join(" | ")}`;
        }
        if (carrier.inventory.items.length >= 30) return "Bag is full.";
        carrier.inventory.items.push(item);
        this.afterStateChange();
        this.renderAll();
        return `+ ${item.name} [${item.rarity} ${item.slot} iLvl ${item.ilvl}] — ${itemStatLines(item).slice(0, 2).join(" | ")}`;
      }
      case "consume": {
        if (!carrier) return "No run or campaign.";
        const id: ConsumableId = (a1 ?? "blood").toLowerCase().startsWith("hell") ? "hellfire_flask" : "blood_flask";
        const n = parseInt(a2 ?? "1", 10) || 1;
        addConsumable(carrier.inventory, id, n);
        this.afterStateChange();
        this.renderAll();
        return `${CONSUMABLE_DEFS[id].name} x${carrier.inventory.consumables[id]}`;
      }
      case "room": {
        const type = ((a1 ?? "battle").toLowerCase() as NodeType) ?? "battle";
        if (!["battle", "elite", "boss"].includes(type)) return "usage: room <battle|elite|boss> [act] [depth]";
        if (!this.run) {
          this.run = startRoguelikeRun(this.rlSelected || "heel");
        }
        const act = clamp(parseInt(a2 ?? "1", 10) || 1, 1, FINAL_ACT);
        const depth = clamp(parseInt(a3 ?? (type === "boss" ? "8" : "1"), 10) || 1, 1, 8);
        this.run.act = act;
        this.run.depth = depth;
        this.run.nodeType = type;
        this.run.roomModifier = null;
        this.run.pendingReward = null;
        this.run.pendingShop = null;
        this.run.hp = runMaxHp(this.run);
        this.startCombat();
        return `arena: act=${act} depth=${depth} type=${type}`;
      }
      case "node": {
        // Jump straight into a room type (dev/testing): battle, elite, boss, treasure, shop, rest.
        const type = (a1 ?? "shop").toLowerCase();
        if (!["battle", "elite", "boss", "treasure", "shop", "rest", "event"].includes(type)) return "usage: node <battle|elite|boss|treasure|shop|rest|event> [depth] [act]";
        if (!this.run) this.run = startRoguelikeRun(this.rlSelected || "heel");
        const run = this.run;
        const depth = clamp(parseInt(a2 ?? "4", 10) || 4, 1, 8);
        const act = clamp(parseInt(a3 ?? "1", 10) || 1, 1, FINAL_ACT);
        run.act = act;
        run.depth = depth;
        run.nodeType = type as NodeType;
        run.roomModifier = null;
        run.current = null;
        run.available = [];
        run.pendingReward = null;
        run.pendingShop = null;
        this.pendingEvent = null;
        this.arena = null;
        this.hud.detach();
        this.closeOverlay();
        this.focusEl = null;
        if (type === "battle" || type === "elite" || type === "boss") {
          run.hp = runMaxHp(run);
          this.startCombat();
        } else if (type === "treasure") {
          run.pendingReward = createReward(run, "treasure");
          this.screen = "reward";
          this.renderAll("reward-0");
        } else if (type === "shop") {
          run.pendingShop = createShop(run);
          this.shopSold.clear();
          this.shopHealUsed = false;
          this.screen = "shop";
          this.renderAll("shop-buy-0");
        } else if (type === "event") {
          const perk = rollPerk(run.rng, run.perks) ?? PERKS[0];
          this.pendingEvent = { perk, ash: 18 + run.depth * 4 + run.act * 6 };
          this.screen = "event";
          this.renderAll("event-perk");
        } else {
          this.restChoice = null;
          this.screen = "rest";
          this.renderAll("rest-heal");
        }
        return `node=${type} act=${act} depth=${depth}`;
      }
      case "kit": {
        const id = (a1 ?? "").toLowerCase();
        if (!CHARACTERS.some((c) => c.id === id)) return `usage: kit <${CHARACTERS.map((c) => c.id).join("|")}> [act] [depth]`;
        this.run = startRoguelikeRun(id);
        this.run.act = clamp(parseInt(a2 ?? "1", 10) || 1, 1, FINAL_ACT);
        this.run.depth = clamp(parseInt(a3 ?? "3", 10) || 3, 1, 8);
        this.run.nodeType = "battle";
        this.run.hp = runMaxHp(this.run);
        this.startCombat();
        const w = this.run.equipment.weapon;
        return `kit=${id} weapon=${w?.defId} (${w?.name}) special=${w?.weapon?.special ?? "none"}`;
      }
      case "goto": {
        const dest = (a1 ?? "").toLowerCase();
        if (dest === "title") {
          this.arena = null;
          this.run = null;
          this.closeOverlay();
          this.hud.detach();
          this.screen = "title";
          this.focusEl = null;
          this.renderAll();
          return "screen=title";
        }
        if (dest === "hub") {
          if (!this.campaign) return "No campaign. Create one first.";
          this.arena = null;
          this.closeOverlay();
          this.openHub("expedition");
          return "screen=hub";
        }
        if (dest === "map") {
          if (!this.run) return "No active run.";
          this.arena = null;
          this.hud.detach();
          this.closeOverlay();
          this.screen = "map";
          this.focusEl = null;
          this.renderAll(this.mapDefaultFocus());
          return "screen=map";
        }
        if (dest === "roguelike") {
          this.arena = null;
          this.hud.detach();
          this.closeOverlay();
          this.screen = "roguelike";
          this.focusEl = null;
          this.renderAll();
          return "screen=roguelike";
        }
        if (dest === "create") {
          this.arena = null;
          this.run = null;
          this.hud.detach();
          this.closeOverlay();
          this.create = this.freshCreateState();
          this.screen = "create";
          this.focusEl = null;
          this.renderAll();
          return "screen=create";
        }
        return "usage: goto <title|hub|map|roguelike|create>";
      }
      case "nextact": {
        if (!this.run) return "No active run.";
        if (!advanceAct(this.run)) return "Already in the final act.";
        this.arena = null;
        this.hud.detach();
        this.closeOverlay();
        this.afterStateChange();
        this.screen = "map";
        this.focusEl = null;
        this.renderAll();
        return `act=${this.run.act} (${getAct(this.run.act).name})`;
      }
      case "win": {
        if (!this.run) return "No active run.";
        this.finishRunVictory();
        return "victory";
      }
      case "die": {
        if (this.arena) {
          this.debug.frozen = false;
          this.arena.devKillPlayer();
          return "killed player";
        }
        if (this.run) {
          this.run.hp = 1;
          this.arena = null;
          this.onArenaDeath();
          return "death screen";
        }
        return "No active run.";
      }
      case "tp": {
        if (!this.arena) return "Not in combat.";
        const x = parseFloat(a1 ?? "0");
        const z = parseFloat(a2 ?? "0");
        if (!Number.isFinite(x) || !Number.isFinite(z)) return "usage: tp <x> <z>";
        this.arena.player.x = clamp(x, -12, 12);
        this.arena.player.z = clamp(z, -7, 7);
        return `player at ${this.arena.player.x.toFixed(1)}, ${this.arena.player.z.toFixed(1)}`;
      }
      case "perf": {
        if (a1 === "on" || a1 === "off" || a1 === "toggle") {
          this.settings.showPerf = a1 === "on" ? true : a1 === "off" ? false : !this.settings.showPerf;
          saveSettings(this.settings);
          this.perfOverlay.reset();
          this.renderAll();
          return `showPerf=${this.settings.showPerf}`;
        }
        if (a1 === "reset") {
          this.perf.reset();
          return "perf window reset";
        }
        const s = this.perf.snapshot();
        const info = this.renderer.info();
        return [
          `fps now=${s.fpsNow.toFixed(1)} avg=${s.fpsAvg.toFixed(1)} 1%low=${s.fpsLow1.toFixed(1)} 0.1%low=${s.fpsLow01.toFixed(1)}`,
          `frame ms avg=${s.avgMs.toFixed(2)} max=${s.maxMs.toFixed(2)} min=${s.minMs.toFixed(2)} jank=${s.jankPct.toFixed(1)}% samples=${s.samples}`,
          `cpu total=${s.cpuMs.toFixed(2)}ms (${s.cpuPct.toFixed(0)}%) sim=${s.simMs.toFixed(2)} build=${s.buildMs.toFixed(2)} submit=${s.submitMs.toFixed(2)} hud=${s.hudMs.toFixed(2)} ui=${(s.uiMs + s.inputMs).toFixed(2)}`,
          `bottleneck=${s.bottleneck}`,
          `gpu=${info.gpu} hdr=${info.hdr} res=${info.width}x${info.height} cubes=${info.instances}/${info.maxInstances}`,
        ].join("\n");
      }
      case "assets": {
        const m = this.assets.manifest;
        const lines = [`assets: ${this.assets.summary}`];
        if (m) {
          const shells = Object.entries(m.shells).map(([k, v]) => `${k}:${v.cubes}c/${(v.bytes / 1024).toFixed(1)}KB`).join("  ");
          lines.push(`manifest: ${m.generator}`);
          lines.push(`icons: ${m.icons.file} ${m.icons.models} models / ${m.icons.boxes} boxes / ${m.icons.bytes} bytes`);
          lines.push(`shells: ${shells}`);
        }
        if (this.arena) lines.push(`current arena shell source: ${this.arena.shellSource ?? "not built yet"}`);
        return lines.join("\n");
      }
      case "audio": {
        const st = this.audio.status();
        const lines = [
          `audio mode=${st.mode} decoded=${st.decoded}/${st.total} track=${st.track} bufferMusic=${st.bufferMusic ?? "synth"}`,
          `baked: ${st.baked.length ? st.baked.join(", ") : "(none — drop files in audio-src/ and rebuild, see docs/AUDIO_PROMPTS.md)"}`,
        ];
        if (this.assets.manifest?.audio) lines.push(`pack: assets/${this.assets.manifest.audio.file} (${(this.assets.manifest.audio.bytes / 1024).toFixed(0)} KB, ${this.assets.manifest.audio.codec}, ${this.assets.manifest.audio.count} assets)`);
        return lines.join("\n");
      }
      case "perk": {
        if (!a1 || a1 === "list") return PERKS.map((p) => `${p.id} — ${p.name}: ${p.desc}`).join("\n");
        const pk = getPerk(a1);
        if (!pk) return `Unknown perk "${a1}". Try: ${PERKS.map((p) => p.id).join(", ")}`;
        if (!this.run) return "No active run.";
        if (!this.run.perks.includes(pk.id)) this.run.perks.push(pk.id);
        if (this.arena) this.arena.refreshPerks();
        this.afterStateChange();
        return `perk=${pk.id} (${pk.name})`;
      }
      case "telemetry": {
        if (a1 === "reset") {
          saveTelemetry(emptyTelemetry());
          return "telemetry reset";
        }
        return formatTelemetry(loadTelemetry()).join("\n");
      }
      case "state":
      case "info": {
        const lines = [`screen=${this.screen} overlay=${this.overlay?.tab ?? "none"} devOpen=${this.dev.open} fps=${this.debug.fps} frozen=${this.debug.frozen} speed=${this.debug.timeScale} god=${this.debug.god}`];
        if (this.run) {
          lines.push(`run: mode=${this.run.mode} char=${this.run.characterId} act=${this.run.act} depth=${this.run.depth} node=${this.run.nodeType} hp=${this.run.hp.toFixed(0)}/${runMaxHp(this.run)} level=${this.run.level} ash=${this.run.ash} bag=${this.run.inventory.items.length} relics=${this.run.relics.length} perks=${this.run.perks.join(",") || "none"} avail=[${this.run.available.join(",")}]`);
        }
        if (this.campaign) lines.push(`campaign: ${this.campaign.name} (${this.campaign.characterId}) lvl=${this.campaign.level} ash=${this.campaign.ash} torment=${this.campaign.torment} unlockedAct=${this.campaign.unlockedAct} runs=${this.campaign.stats.runs} wins=${this.campaign.stats.wins}`);
        if (this.arena) {
          const surv = this.arena.survival ? `timer=${this.arena.timeLeft.toFixed(1)}s/${this.arena.surviveDuration}s` : `timer=boss`;
          lines.push(`arena: phase=${this.arena.phase} ${surv} purge=${this.arena.purge}/${this.arena.purgeGoal} enemies=${this.arena.enemies.length} bullets=${this.arena.bullets.length} layout=${this.arena.layout} mod=${this.arena.modifiers.join(",") || "none"} hp=${this.arena.player.hp.toFixed(0)}/${this.arena.player.maxHp} shell=${this.arena.shellSource ?? "pending"}`);
        }
        return lines.join("\n");
      }
      default:
        return `Unknown command "${name}". Type "help".`;
    }
  }
}
