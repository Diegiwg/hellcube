import { CubeRenderer } from "../engine/renderer";
import { clamp } from "../engine/math";
import { Arena } from "../game/arena";
import { RunState } from "../game/run";
import { getCharacter } from "../game/data/characters";
import { getAct } from "../game/data/acts";
import { RARITY_INFO } from "../game/types";
import { xpToNext } from "../game/stats";
import { WEAPON_BASES } from "../game/data/items";
import { Settings } from "../game/campaign";
import { getPerk } from "../game/data/perks";
import { heroPortraitHtml, iconHtml, paintIcons } from "./icons";

interface HudRefs {
  hpFill: HTMLElement;
  hpLag: HTMLElement;
  hpText: HTMLElement;
  xpFill: HTMLElement;
  xpText: HTMLElement;
  xpBar: HTMLElement;
  level: HTMLElement;
  items: HTMLElement;
  ash: HTMLElement;
  blood: HTMLElement;
  fire: HTMLElement;
  act: HTMLElement;
  wave: HTMLElement;
  purge: HTMLElement;
  purgeFill: HTMLElement;
  purgeText: HTMLElement;
  mod: HTMLElement;
  boss: HTMLElement;
  bossName: HTMLElement;
  bossPhase: HTMLElement;
  bossFill: HTMLElement;
  dashFill: HTMLElement;
  dashWrap: HTMLElement;
  banner: HTMLElement;
  bannerText: HTMLElement;
  bannerSub: HTMLElement;
  weapon: HTMLElement;
  perks: HTMLElement;
  streak: HTMLElement;
  points: HTMLElement;
}

/** DOM heads-up display for combat. Built once per arena and updated every frame. */
export class Hud {
  private root: HTMLElement;
  private floaters: HTMLElement;
  private vignette: HTMLElement;
  private refs: HudRefs | null = null;
  private floaterPool: HTMLDivElement[] = [];
  private enemyBarPool: HTMLDivElement[] = [];
  private enemyBarsRoot: HTMLElement | null = null;
  private lagHp = 1;
  private weaponUid: string | null = null;
  private perkKey = "";

  constructor(root: HTMLElement, floaters: HTMLElement, vignette: HTMLElement) {
    this.root = root;
    this.floaters = floaters;
    this.vignette = vignette;
  }

  attach(arena: Arena, run: RunState): void {
    const ch = getCharacter(run.characterId);
    const act = getAct(arena.act.id);
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-left">
          <div class="hud-portrait">${heroPortraitHtml(run.characterId, ch.palette, "icon hud-hero")}</div>
          <div class="hud-vitals">
            <div class="hud-name-row">
              <span class="hud-name"></span>
              <span class="hud-class">${run.mode === "roguelike" ? "ROGUELIKE" : run.heroName.trim().toLowerCase() === ch.name.trim().toLowerCase() ? "CAMPAIGN" : ch.name.toUpperCase()}</span>
              <span class="hud-level">LV 1</span>
              <span class="hud-items" hidden></span>
              <span class="hud-points" hidden></span>
            </div>
            <div class="hp-bar"><div class="hp-lag"></div><div class="hp-fill"></div><span class="hp-text">100 / 100</span></div>
            <div class="xp-bar"><div class="xp-fill"></div><span class="xp-text">0 / 66 XP</span></div>
          </div>
        </div>
        <div class="hud-center">
          <div class="hud-room"><span class="hud-act"></span><span class="hud-wave"></span></div>
          <div class="hud-purge" hidden><div class="purge-fill"></div><span class="purge-text">PURGE 0/14</span></div>
          <div class="hud-streak" hidden></div>
          <div class="hud-mod" hidden></div>
          <div class="hud-boss" hidden>
            <div class="boss-name-row"><span class="boss-name"></span><span class="boss-phase"></span></div>
            <div class="boss-bar"><div class="boss-fill"></div></div>
          </div>
        </div>
        <div class="hud-right">
          <div class="hud-ash"><span class="ash-cube"></span><span class="ash-val">0</span></div>
          <div class="hud-flasks">
            <div class="flask-chip blood"><span class="flask-dot"></span><span class="flask-name">BLOOD</span><span class="flask-count">x0</span><kbd>Q</kbd><kbd class="gp">B</kbd></div>
            <div class="flask-chip fire"><span class="flask-dot"></span><span class="flask-name">HELLFIRE</span><span class="flask-count">x0</span><kbd>F</kbd><kbd class="gp">LB</kbd></div>
          </div>
        </div>
      </div>
      <div class="hud-bottom">
        <div class="hud-loadout">
          <div class="hud-perks" id="hud-perks"></div>
          <div class="hud-weapon" id="hud-weapon"></div>
        </div>
        <div class="hud-dash">
          <span class="dash-label">DASH</span>
          <div class="dash-bar"><div class="dash-fill"></div></div>
          <kbd>SPACE</kbd><kbd class="gp">A</kbd>
        </div>
      </div>
      <div class="hud-banner"><div class="banner-text"></div><div class="banner-sub"></div></div>
      <div class="hud-enemy-bars"></div>
    `;
    const q = <T extends HTMLElement>(sel: string): T => this.root.querySelector(sel) as T;
    this.refs = {
      hpFill: q(".hp-fill"),
      hpLag: q(".hp-lag"),
      hpText: q(".hp-text"),
      xpFill: q(".xp-fill"),
      xpText: q(".xp-text"),
      xpBar: q(".xp-bar"),
      level: q(".hud-level"),
      items: q(".hud-items"),
      ash: q(".ash-val"),
      blood: q(".flask-chip.blood .flask-count"),
      fire: q(".flask-chip.fire .flask-count"),
      act: q(".hud-act"),
      wave: q(".hud-wave"),
      purge: q(".hud-purge"),
      purgeFill: q(".purge-fill"),
      purgeText: q(".purge-text"),
      mod: q(".hud-mod"),
      boss: q(".hud-boss"),
      bossName: q(".boss-name"),
      bossPhase: q(".boss-phase"),
      bossFill: q(".boss-fill"),
      dashFill: q(".dash-fill"),
      dashWrap: q(".hud-dash"),
      banner: q(".hud-banner"),
      bannerText: q(".banner-text"),
      bannerSub: q(".banner-sub"),
      weapon: q("#hud-weapon"),
      perks: q("#hud-perks"),
      streak: q(".hud-streak"),
      points: q(".hud-points"),
    };
    (this.root.querySelector(".hud-name") as HTMLElement).textContent = run.heroName;
    this.refs.act.textContent = `ACT ${act.id} · ${act.name}`;
    this.refs.mod.style.color = "#fff";
    this.lagHp = 1;
    this.weaponUid = null;
    this.perkKey = "";
    this.enemyBarsRoot = this.root.querySelector(".hud-enemy-bars");
    this.enemyBarPool = [];
    this.root.classList.add("active");
    paintIcons(this.root);
    this.updateWeapon(run);
    this.updatePerks(run);
  }

  private updatePerks(run: RunState): void {
    if (!this.refs) return;
    const key = run.perks.join(",");
    if (key === this.perkKey) return;
    this.perkKey = key;
    this.refs.perks.innerHTML = run.perks
      .map((id) => getPerk(id))
      .filter((pk): pk is NonNullable<typeof pk> => !!pk)
      .map((pk) => `<span class="hud-perk" title="${pk.desc}">${pk.name}</span>`)
      .join("");
  }

  detach(): void {
    this.root.classList.remove("active");
    this.root.innerHTML = "";
    this.floaters.innerHTML = "";
    this.floaterPool = [];
    this.enemyBarPool = [];
    this.enemyBarsRoot = null;
    this.vignette.classList.remove("low-hp", "danger");
    this.refs = null;
  }

  private updateWeapon(run: RunState): void {
    if (!this.refs) return;
    const item = run.equipment.weapon;
    const uid = item?.uid ?? "none";
    if (uid === this.weaponUid) return;
    this.weaponUid = uid;
    if (!item) {
      this.refs.weapon.innerHTML = "";
      return;
    }
    const w = item.weapon;
    const icon = w ? WEAPON_BASES[w.archetype]?.icon ?? "nailgun" : "nailgun";
    const dmg = w ? Math.round(w.damage) : 0;
    const rate = w ? w.rate.toFixed(1) : "0";
    const color = RARITY_INFO[item.rarity].color;
    this.refs.weapon.innerHTML = `
      ${iconHtml(icon, "icon hud-weapon-icon")}
      <div class="hud-weapon-text">
        <div class="hud-weapon-name" style="color:${color}">${item.name}</div>
        <div class="hud-weapon-stats">DMG ${dmg} · ${rate}/s${w && w.pierce > 0 ? ` · PIERCE ${w.pierce}` : ""}${w && w.homing > 0 ? " · HOMING" : ""}</div>
      </div>`;
    paintIcons(this.refs.weapon);
  }

  update(arena: Arena, run: RunState, renderer: CubeRenderer, settings: Settings, dt: number): void {
    const r = this.refs;
    if (!r) return;
    this.updatePerks(run);
    const p = arena.player;

    // Health
    const hpPct = clamp(p.hp / p.maxHp, 0, 1);
    r.hpFill.style.width = `${hpPct * 100}%`;
    this.lagHp += (hpPct - this.lagHp) * Math.min(1, dt * 3.5);
    if (this.lagHp < hpPct) this.lagHp = hpPct;
    r.hpLag.style.width = `${this.lagHp * 100}%`;
    r.hpText.textContent = `${Math.max(0, Math.ceil(p.hp))} / ${Math.round(p.maxHp)}`;
    r.hpFill.classList.toggle("low", hpPct < 0.3);
    this.vignette.classList.toggle("low-hp", hpPct < 0.32 && p.alive);
    this.vignette.classList.toggle("danger", p.hurtFlash > 0.25);

    // Campaign: XP bar + level. Roguelike: no XP or levels — show the stacked item count instead.
    if (run.mode === "roguelike") {
      r.level.style.display = "none";
      r.xpBar.style.display = "none";
      r.items.hidden = false;
      r.items.textContent = `${run.relics.length + 1} ITEM${run.relics.length + 1 === 1 ? "" : "S"}`;
      r.points.hidden = true;
    } else {
      r.level.style.display = "";
      r.xpBar.style.display = "";
      r.items.hidden = true;
      const need = xpToNext(run.level);
      const xpPct = run.level >= 30 ? 1 : clamp(run.xp / need, 0, 1);
      r.xpFill.style.width = `${xpPct * 100}%`;
      r.xpText.textContent = run.level >= 30 ? "MAX LEVEL" : `${run.xp} / ${need} XP`;
      r.level.textContent = `LV ${run.level}`;
      if (run.attrPoints > 0) {
        r.points.hidden = false;
        r.points.textContent = `+${run.attrPoints} PT${run.attrPoints > 1 ? "S" : ""}`;
      } else {
        r.points.hidden = true;
      }
    }

    // Currency & consumables
    r.ash.textContent = `${Math.floor(run.ash)}`;
    r.blood.textContent = `x${run.inventory.consumables.blood_flask ?? 0}`;
    r.fire.textContent = `x${run.inventory.consumables.hellfire_flask ?? 0}`;
    r.blood.parentElement?.classList.toggle("empty", (run.inventory.consumables.blood_flask ?? 0) <= 0);
    r.fire.parentElement?.classList.toggle("empty", (run.inventory.consumables.hellfire_flask ?? 0) <= 0);

    // Dash meter
    const dashPct = 1 - clamp(p.dashCd / Math.max(0.01, p.dashCdMax), 0, 1);
    r.dashFill.style.width = `${dashPct * 100}%`;
    r.dashWrap.classList.toggle("ready", dashPct >= 1);

    // Room info (survival timer or boss label)
    r.wave.textContent = arena.roomLabel;
    const surv = arena.survivalInfo;
    r.wave.classList.toggle("urgent", !!surv && surv.urgent);
    if (surv) {
      r.purge.hidden = false;
      const pct = clamp(surv.purge / surv.purgeGoal, 0, 1);
      r.purgeFill.style.width = `${pct * 100}%`;
      r.purgeText.textContent = `PURGE ${surv.purge}/${surv.purgeGoal}`;
      r.purge.classList.toggle("almost", pct >= 0.75);
    } else {
      r.purge.hidden = true;
    }
    const st = arena.streakInfo;
    if (st.kills >= 3) {
      r.streak.hidden = false;
      const label = st.kills >= 50 ? "HELL UNLEASHED" : st.kills >= 35 ? "CARNAGE" : st.kills >= 20 ? "BLOODBATH" : st.kills >= 10 ? "MASSACRE" : "RAMPAGE";
      r.streak.textContent = `×${st.kills} ${label}`;
      r.streak.style.opacity = String(Math.min(1, 0.45 + st.remaining * 0.45));
    } else {
      r.streak.hidden = true;
    }
    const mod = arena.roomModifierDef();
    if (mod) {
      r.mod.hidden = false;
      r.mod.textContent = mod.name;
      r.mod.style.color = mod.color;
      r.mod.title = mod.desc;
    } else {
      r.mod.hidden = true;
    }

    // Boss bar
    const boss = arena.bossHealth;
    if (boss) {
      r.boss.hidden = false;
      r.bossName.textContent = boss.name;
      r.bossPhase.textContent = boss.phase >= 3 ? "FINAL FURY" : boss.phase === 2 ? "ENRAGED" : "PHASE I";
      r.bossFill.style.width = `${clamp(boss.hp / boss.max, 0, 1) * 100}%`;
      r.boss.classList.toggle("enraged", boss.phase >= 2);
    } else {
      r.boss.hidden = true;
    }

    // Banner
    const b = arena.banner;
    if (b) {
      r.banner.style.display = "flex";
      const appear = clamp((b.maxT - b.t) / 0.16, 0, 1);
      const fade = clamp(b.t / 0.45, 0, 1);
      r.banner.style.opacity = `${Math.min(appear, fade)}`;
      r.banner.style.transform = `translate(-50%, -50%) scale(${1 + (1 - appear) * 0.1})`;
      r.bannerText.textContent = b.text;
      r.bannerText.style.color = b.color;
      r.bannerSub.textContent = b.sub;
      r.bannerSub.style.color = mod && b.sub.includes(mod.name) ? mod.color : "";
    } else {
      r.banner.style.display = "none";
    }

    this.updateWeapon(run);
    this.updateFloaters(arena, renderer, settings);
    this.updateEnemyBars(arena, renderer);
  }

  /** Small floating health bars for elites and brutes. */
  private updateEnemyBars(arena: Arena, renderer: CubeRenderer): void {
    if (!this.enemyBarsRoot) return;
    let n = 0;
    for (const e of arena.enemies) {
      if (e.dead || e.isBoss || e.state === "spawning" || e.state === "dying") continue;
      if (!e.elite && e.kind !== "brute") continue;
      let bar = this.enemyBarPool[n];
      if (!bar) {
        bar = document.createElement("div");
        bar.className = "enemy-bar";
        bar.innerHTML = `<div class="enemy-bar-fill"></div>`;
        this.enemyBarsRoot.appendChild(bar);
        this.enemyBarPool[n] = bar;
      }
      const proj = renderer.project(e.x, e.r * 2.2 + (e.kind === "brute" ? 1.3 : 1.5) * e.sizeMul, e.z);
      if (!proj.visible) {
        bar.style.display = "none";
        n++;
        continue;
      }
      bar.style.display = "block";
      bar.style.transform = `translate(${proj.x.toFixed(1)}px, ${proj.y.toFixed(1)}px) translate(-50%, -100%)`;
      bar.classList.toggle("elite", e.elite);
      const fill = bar.firstElementChild as HTMLElement;
      fill.style.width = `${clamp(e.hp / e.maxHp, 0, 1) * 100}%`;
      n++;
    }
    for (let i = n; i < this.enemyBarPool.length; i++) this.enemyBarPool[i].style.display = "none";
  }

  private updateFloaters(arena: Arena, renderer: CubeRenderer, settings: Settings): void {
    const texts = arena.texts;
    const show = settings.damageNumbers;
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      if (!show && t.size === "sm") {
        if (this.floaterPool[i]) this.floaterPool[i].style.display = "none";
        continue;
      }
      let el = this.floaterPool[i];
      if (!el) {
        el = document.createElement("div");
        el.className = "floater";
        this.floaters.appendChild(el);
        this.floaterPool[i] = el;
      }
      const proj = renderer.project(t.x, t.y, t.z);
      if (!proj.visible) {
        el.style.display = "none";
        continue;
      }
      const k = clamp(t.age / t.life, 0, 1);
      const pop = t.size === "sm" ? 1 + (1 - clamp(k * 5, 0, 1)) * 0.35 : 1 + (1 - clamp(k * 4, 0, 1)) * 0.6;
      const alpha = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1;
      el.style.display = "block";
      el.className = `floater ${t.size}`;
      el.style.color = t.color;
      el.style.opacity = `${clamp(alpha, 0, 1)}`;
      el.style.transform = `translate(${proj.x.toFixed(1)}px, ${proj.y.toFixed(1)}px) translate(-50%, -50%) scale(${pop.toFixed(3)})`;
      if (el.textContent !== t.text) el.textContent = t.text;
    }
    for (let i = texts.length; i < this.floaterPool.length; i++) {
      this.floaterPool[i].style.display = "none";
    }
  }
}
