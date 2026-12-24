import { Attrs, ATTRS, ATTR_INFO, ATTR_BASE, ATTR_MAX, ATTR_FREE_POINTS, BuildStats, ConsumableId, Equipment, Item, MAX_LEVEL, NodeType, NODE_INFO, Rarity, RARITY_INFO, Slot, TRAIT_PICKS } from "../game/types";
import { CHARACTERS, TRAITS, getCharacter, getTrait } from "../game/data/characters";
import { CONSUMABLE_DEFS, WEAPON_BASES, consumableBuyPrice, consumableSellPrice, itemStatLines } from "../game/data/items";
import { ACTS, FINAL_ACT, ROOM_MODIFIERS, getAct } from "../game/data/acts";
import { ActMap, MapNode } from "../game/map";
import { Campaign, Settings } from "../game/campaign";
import { RewardOffer, RunState, ShopOffer, skipRewardAsh } from "../game/run";
import { xpToNext } from "../game/stats";
import { LAYOUT_INFO } from "../game/layout";
import { heroIconHtml, iconHtml } from "./icons";

export function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;"));
}

const SLOT_NAMES: Record<Slot, string> = { weapon: "Weapon", armor: "Armor", trinket: "Trinket" };
const ROMAN = ["I", "II", "III", "IV", "V"];

function pct(v: number): string {
  const p = Math.round(v * 100);
  return `${p > 0 ? "+" : ""}${p}%`;
}

function diffSkulls(n: number): string {
  return "☠".repeat(n) + `<span class="dim">${"☠".repeat(3 - n)}</span>`;
}

function xpBarHtml(level: number, xp: number): string {
  const need = xpToNext(level);
  const p = level >= MAX_LEVEL ? 100 : Math.min(100, (xp / need) * 100);
  return `<div class="xp-bar"><div class="xp-fill" style="width:${p}%"></div><span class="xp-text">${level >= MAX_LEVEL ? "MAX LEVEL" : `${xp} / ${need} XP`}</span></div>`;
}

// ===========================================================================
// Item card
// ===========================================================================

export interface ItemAction {
  action: string;
  label: string;
  arg?: string;
  fid: string;
  disabled?: boolean;
  danger?: boolean;
  ghost?: boolean;
}

export interface ItemCardOpts {
  actions?: ItemAction[];
  clickable?: { action: string; arg: string; fid: string; disabled?: boolean };
  price?: number;
  selected?: boolean;
  dim?: boolean;
  compact?: boolean;
  badge?: string;
  showBlurb?: boolean;
}

export function itemCardHtml(item: Item, opts: ItemCardOpts = {}): string {
  const info = RARITY_INFO[item.rarity];
  const lines = itemStatLines(item);
  const actions = (opts.actions ?? [])
    .map(
      (a) =>
        `<button class="btn btn-sm ${a.danger ? "btn-danger" : a.ghost ? "btn-ghost" : "btn-primary"}" data-action="${a.action}"${a.arg !== undefined ? ` data-arg="${esc(a.arg)}"` : ""} data-fid="${esc(a.fid)}" ${a.disabled ? "disabled" : ""}>${esc(a.label)}</button>`,
    )
    .join("");
  const inner = `
    ${opts.badge ? `<div class="item-badge">${esc(opts.badge)}</div>` : ""}
    <div class="item-top">
      <div class="item-icon">${iconHtml(item.icon)}</div>
      <div class="item-heading">
        <div class="item-name">${esc(item.name)}</div>
        <div class="item-meta"><span class="rarity-tag">${info.name}</span> ${SLOT_NAMES[item.slot]} · iLvl ${item.ilvl}${opts.price !== undefined ? ` · <span class="price">◈ ${opts.price}</span>` : ""}</div>
      </div>
    </div>
    <div class="item-stats">${lines.map((l) => `<div>${esc(l)}</div>`).join("")}</div>
    ${opts.showBlurb !== false && !opts.compact ? `<div class="item-blurb">${esc(item.blurb)}</div>` : ""}
    ${actions ? `<div class="item-actions">${actions}</div>` : ""}
  `;
  const cls = `item-card r-${item.rarity} ${opts.selected ? "selected" : ""} ${opts.dim ? "dim" : ""} ${opts.compact ? "compact" : ""}`;
  if (opts.clickable) {
    return `<button class="item-card-btn" data-action="${opts.clickable.action}" data-arg="${esc(opts.clickable.arg)}" data-fid="${esc(opts.clickable.fid)}" ${opts.clickable.disabled ? "disabled" : ""}><div class="${cls}">${inner}</div></button>`;
  }
  return `<div class="${cls}">${inner}</div>`;
}

// ===========================================================================
// Title
// ===========================================================================

export function titleScreenHtml(o: { campaign: Campaign | null }): string {
  const has = !!o.campaign;
  const cont = o.campaign
    ? `<button class="btn btn-primary btn-lg" data-action="continue" data-fid="menu-continue">CONTINUE — ${esc(o.campaign.name.toUpperCase())}</button>`
    : "";
  const sub = o.campaign
    ? `${esc(getCharacter(o.campaign.characterId).name)} · Level ${o.campaign.level} · Torment ${o.campaign.torment} · ${o.campaign.ash} Ash`
    : "A CUBE-BUILT BULLET-HELL ROGUELIKE";
  return `
  <div class="screen title-screen">
    <div class="title-left">
      <div class="title-kicker">18+ · GORE · BAD DECISIONS</div>
      <h1 class="logo" aria-label="HELLCUBE">
        <span class="logo-hell">HELL</span><span class="logo-cube">CUBE</span>
        <span class="logo-cube-deco" aria-hidden="true"></span>
      </h1>
      <p class="tagline">${sub}</p>
      <nav class="menu">
        ${cont}
        <button class="btn btn-lg ${has ? "" : "btn-primary"}" data-action="new-campaign" data-fid="menu-new">${has ? "NEW CAMPAIGN" : "START CAMPAIGN"}</button>
        <button class="btn btn-lg" data-action="roguelike" data-fid="menu-roguelike">ROGUELIKE RUN</button>
        <div class="menu-row">
          <button class="btn" data-action="howto" data-fid="menu-howto">HOW TO PLAY</button>
          <button class="btn" data-action="options" data-fid="menu-options">OPTIONS</button>
        </div>
      </nav>
    </div>
    <div class="title-right">
      <div class="title-badge">
        <div class="tb-line">DESCEND · DIE · GET GEAR · REPEAT</div>
        <div class="tb-sub">Every character, enemy, weapon and drop is built from cubes.</div>
      </div>
    </div>
  </div>`;
}

// ===========================================================================
// Character creation
// ===========================================================================

export interface CreateState {
  name: string;
  characterId: string;
  traits: string[];
  baseAttrs: Attrs;
  error: string | null;
}

function rosterCardHtml(ch: (typeof CHARACTERS)[number], selected: boolean, action: string, fid: string, compact = false): string {
  return `
    <button class="roster-card ${selected ? "selected" : ""} ${compact ? "compact" : ""}" data-action="${action}" data-arg="${ch.id}" data-fid="${fid}">
      <div class="roster-icon">${heroIconHtml(ch.palette, "icon roster-hero")}</div>
      <div class="roster-body">
        <div class="roster-name">${esc(ch.name)}</div>
        <div class="roster-title">${esc(ch.title)}</div>
        <div class="roster-diff" title="Difficulty">${diffSkulls(ch.difficulty)}</div>
      </div>
    </button>`;
}

function characterDetailHtml(ch: (typeof CHARACTERS)[number]): string {
  return `
    <div class="char-detail">
      <div class="cd-head">
        <span class="cd-name" style="color:${ch.color}">${esc(ch.name)}</span>
        <span class="cd-title">${esc(ch.title)}</span>
      </div>
      <p class="cd-blurb">${esc(ch.blurb)}</p>
      <div class="cd-passive"><span class="tag">PASSIVE</span> <b>${esc(ch.passiveName)}</b> — ${esc(ch.passiveDesc)}</div>
      <div class="cd-start"><span class="tag">SIGNATURE WEAPON</span> <b>${esc(weaponName(ch.weapon))}</b>${weaponPerk(ch.weapon) ? ` — ${esc(weaponPerk(ch.weapon))}` : ""}</div>
      ${Object.keys(ch.attrBonus).length ? `<div class="cd-start"><span class="tag">BONUS</span> ${Object.entries(ch.attrBonus).map(([k, v]) => `+${v} ${ATTR_INFO[k as keyof Attrs].name}`).join(", ")}</div>` : ""}
    </div>`;
}

function weaponName(id: string): string {
  return WEAPON_BASES[id]?.name ?? id;
}

function weaponPerk(id: string): string {
  return WEAPON_BASES[id]?.perk ?? "";
}

function summaryStatsHtml(stats: BuildStats, chId: string): string {
  const ch = getCharacter(chId);
  const rows: [string, string][] = [
    ["Max HP", `${stats.maxHp}`],
    ["Damage", `${Math.round(stats.damageMult * 100)}%`],
    ["Fire Rate", `${Math.round(stats.fireRateMult * 100)}%`],
    ["Crit", `${Math.round(stats.critChance * 100)}% · ×${stats.critMult.toFixed(2)}`],
    ["Move Speed", stats.moveSpeed.toFixed(1)],
    ["Dash CD", `${stats.dashCd.toFixed(2)}s`],
    ["Armor", pct(stats.armor)],
    ["Ash Gain", `${Math.round(stats.ashMult * 100)}%`],
  ];
  return `<div class="stat-grid">${rows.map(([k, v]) => `<div class="stat-cell"><span>${k}</span><b>${v}</b></div>`).join("")}</div>
    <div class="special-note">${ch.special === "second_wind" ? "<b>Second Wind:</b> survives one killing blow per run." : ""}</div>`;
}

export function createScreenHtml(o: { state: CreateState; stats: BuildStats }): string {
  const st = o.state;
  const ch = getCharacter(st.characterId);
  const spent = ATTRS.reduce((sum, a) => sum + (st.baseAttrs[a] - ATTR_BASE), 0);
  const left = ATTR_FREE_POINTS - spent;

  const roster = CHARACTERS.map((c) => rosterCardHtml(c, c.id === st.characterId, "create-char", `char-${c.id}`)).join("");

  const attrs = ATTRS.map((a) => {
    const base = st.baseAttrs[a];
    const bonus = ch.attrBonus[a] ?? 0;
    const info = ATTR_INFO[a];
    return `
      <div class="attr-row">
        <div class="attr-label"><b>${info.name}</b><span>${esc(info.desc)}</span></div>
        <div class="attr-ctrl">
          <button class="btn btn-square" data-action="attr-dec" data-arg="${a}" data-fid="attr-dec-${a}" ${base <= ATTR_BASE ? "disabled" : ""} aria-label="Decrease ${info.name}">−</button>
          <div class="attr-value"><span class="attr-base">${base}</span>${bonus ? `<span class="attr-bonus">+${bonus}</span>` : ""}</div>
          <button class="btn btn-square" data-action="attr-inc" data-arg="${a}" data-fid="attr-inc-${a}" ${left <= 0 || base >= ATTR_MAX ? "disabled" : ""} aria-label="Increase ${info.name}">+</button>
        </div>
      </div>`;
  }).join("");

  const traits = TRAITS.map((t) => {
    const on = st.traits.includes(t.id);
    const disabled = !on && st.traits.length >= TRAIT_PICKS;
    return `<button class="trait-card ${on ? "selected" : ""}" data-action="trait-toggle" data-arg="${t.id}" data-fid="trait-${t.id}" ${disabled && !on ? "disabled" : ""}>
      <div class="trait-name">${esc(t.name)}</div>
      <div class="trait-desc">${esc(t.desc)}</div>
    </button>`;
  }).join("");

  return `
  <div class="screen create-screen">
    <header class="screen-head">
      <div>
        <div class="kicker">CAMPAIGN · NEW HEEL</div>
        <h2>FORGE YOUR HEEL</h2>
      </div>
      <div class="head-actions">
        <span class="points-pill ${left > 0 ? "has" : ""}">ATTR POINTS LEFT: ${left}</span>
        <span class="points-pill ${st.traits.length === TRAIT_PICKS ? "has" : ""}">TRAITS: ${st.traits.length}/${TRAIT_PICKS}</span>
        <button class="btn btn-ghost" data-action="create-back" data-fid="create-back">← BACK</button>
      </div>
    </header>
    <div class="create-grid">
      <section class="panel roster-panel">
        <h3>1 · PICK YOUR HEEL</h3>
        <div class="roster-grid">${roster}</div>
        ${characterDetailHtml(ch)}
      </section>
      <section class="panel create-main">
        <h3>2 · NAME &amp; ATTRIBUTES</h3>
        <div class="name-row">
          <input id="hero-name" class="text-input" type="text" maxlength="20" value="${esc(st.name)}" placeholder="Name your Heel" autocomplete="off" spellcheck="false" />
          <button class="btn btn-ghost" data-action="create-name-random" data-fid="name-random">RANDOM</button>
        </div>
        <div class="attr-list">${attrs}</div>
        <h3>3 · PICK ${TRAIT_PICKS} TRAITS <span class="h3-sub">(each has a price)</span></h3>
        <div class="trait-grid">${traits}</div>
      </section>
      <aside class="panel create-side">
        <h3>THE DAMNED SHEET</h3>
        <div class="side-char">${heroIconHtml(ch.palette, "icon side-hero")}<div><div class="side-name">${esc(st.name || "Nameless Heel")}</div><div class="side-sub">${esc(ch.name)} · Level 1</div></div></div>
        ${summaryStatsHtml(o.stats, st.characterId)}
        <div class="trait-summary">${st.traits.length ? st.traits.map((id) => `<span class="trait-chip">${esc(getTrait(id)?.name ?? id)}</span>`).join("") : `<span class="dim">No traits picked yet.</span>`}</div>
        ${st.error ? `<div class="form-error">${esc(st.error)}</div>` : ""}
        <button class="btn btn-primary btn-lg btn-block" data-action="create-start" data-fid="create-start">BEGIN THE DESCENT</button>
        <p class="side-note">You can reroll everything later by starting a new campaign. Progress is saved in this browser.</p>
      </aside>
    </div>
  </div>`;
}

// ===========================================================================
// Roguelike select
// ===========================================================================

export function roguelikeScreenHtml(o: { selected: string }): string {
  const ch = getCharacter(o.selected);
  const roster = CHARACTERS.map((c) => rosterCardHtml(c, c.id === o.selected, "rl-char", `rl-${c.id}`, true)).join("");
  return `
  <div class="screen rl-screen">
    <header class="screen-head">
      <div>
        <div class="kicker">ROGUELIKE RUN · NO META PROGRESSION</div>
        <h2>PICK YOUR HEEL</h2>
      </div>
      <div class="head-actions">
        <button class="btn btn-ghost" data-action="rl-back" data-fid="rl-back">← BACK</button>
      </div>
    </header>
    <div class="rl-grid">
      <section class="panel">
        <h3>THE ROSTER</h3>
        <div class="roster-grid rl-roster">${roster}</div>
      </section>
      <aside class="panel rl-side">
        <div class="side-char">${heroIconHtml(ch.palette, "icon side-hero")}<div><div class="side-name">${esc(ch.name)}</div><div class="side-sub">${esc(ch.title)}</div></div></div>
        ${characterDetailHtml(ch)}
        <div class="rl-rules">
          <div><span class="tag">RULES</span> Start at Level 1 with 7 in every attribute, no traits, your signature weapon and one Blood Flask.</div>
          <div><span class="tag">GOAL</span> Cut through all three circles of Hell and kill the Warden of the Throne of Cubes.</div>
          <div><span class="tag">DEATH</span> Ends the run. Nothing carries over — only your pride.</div>
        </div>
        <button class="btn btn-primary btn-lg btn-block" data-action="rl-start" data-fid="rl-start">START ROGUELIKE RUN</button>
      </aside>
    </div>
  </div>`;
}

// ===========================================================================
// Hub (The Block)
// ===========================================================================

export type HubTab = "expedition" | "character" | "inventory" | "market";

export interface HubData {
  campaign: Campaign;
  tab: HubTab;
  shop: ShopOffer;
  shopBought: Set<number>;
  shopIlvl: number;
  startAct: number;
}

function equipmentSlotsHtml(eq: Equipment, mode: "hub" | "run"): string {
  const slots: Slot[] = ["weapon", "armor", "trinket"];
  return `<div class="equip-row">${slots
    .map((slot) => {
      const item = eq[slot];
      if (!item) {
        return `<div class="equip-slot empty"><div class="equip-slot-label">${SLOT_NAMES[slot].toUpperCase()}</div><div class="equip-empty-text">— empty —</div></div>`;
      }
      const action = mode === "hub" ? "hub-unequip" : "ov-unequip";
      const fid = `${mode === "hub" ? "hub" : "ov"}-unequip-${slot}`;
      const canUnequip = slot !== "weapon";
      const info = RARITY_INFO[item.rarity];
      return `<div class="equip-slot r-${item.rarity}">
        <div class="equip-slot-label">${SLOT_NAMES[slot].toUpperCase()}</div>
        <div class="equip-item">
          <div class="item-icon small">${iconHtml(item.icon)}</div>
          <div class="equip-info">
            <div class="item-name">${esc(item.name)}</div>
            <div class="item-meta">${info.name} · iLvl ${item.ilvl}</div>
            <div class="equip-stats">${itemStatLines(item).slice(0, 3).map((l) => `<span>${esc(l)}</span>`).join("")}</div>
          </div>
        </div>
        ${canUnequip ? `<button class="btn btn-sm btn-ghost" data-action="${action}" data-arg="${slot}" data-fid="${fid}">UNEQUIP</button>` : `<span class="equip-locked">Always armed</span>`}
      </div>`;
    })
    .join("")}</div>`;
}

export function consumablesRowHtml(inv: { consumables: Record<ConsumableId, number> }, actions: { use?: boolean; sell?: boolean; buy?: boolean; prices?: Partial<Record<ConsumableId, number>>; fidPrefix: string }): string {
  const ids: ConsumableId[] = ["blood_flask", "hellfire_flask"];
  return `<div class="cons-row">${ids
    .map((id) => {
      const def = CONSUMABLE_DEFS[id];
      const count = inv.consumables[id] ?? 0;
      const btns: string[] = [];
      if (actions.use) btns.push(`<button class="btn btn-sm btn-primary" data-action="${actions.fidPrefix === "ov" ? "ov-use" : "use-cons"}" data-arg="${id}" data-fid="${actions.fidPrefix}-use-${id}" ${count <= 0 ? "disabled" : ""}>USE</button>`);
      if (actions.sell) btns.push(`<button class="btn btn-sm btn-ghost" data-action="${actions.fidPrefix}-sell-cons" data-arg="${id}" data-fid="${actions.fidPrefix}-sell-${id}" ${count <= 0 ? "disabled" : ""}>SELL +${consumableSellPrice(id)}</button>`);
      if (actions.buy) btns.push(`<button class="btn btn-sm btn-primary" data-action="${actions.fidPrefix}-buy-cons" data-arg="${id}" data-fid="${actions.fidPrefix}-buy-${id}" ${actions.prices?.[id] === undefined ? "" : `data-price="${actions.prices[id]}"`}>BUY ◈ ${actions.prices?.[id] ?? 0}</button>`);
      return `<div class="cons-card ${count <= 0 ? "empty" : ""}">
        <div class="item-icon small">${iconHtml(def.icon)}</div>
        <div class="cons-info"><div class="cons-name" style="color:${def.color}">${def.name} <span class="cons-count">×${count}</span></div><div class="cons-desc">${esc(def.desc)}</div></div>
        <div class="cons-actions">${btns.join("")}</div>
      </div>`;
    })
    .join("")}</div>`;
}

function attrsBlockHtml(carrier: { baseAttrs: Attrs; attrPoints: number; characterId: string }, action: string, fidPrefix: string): string {
  const ch = getCharacter(carrier.characterId);
  return `<div class="attr-list compact">${ATTRS.map((a) => {
    const base = carrier.baseAttrs[a];
    const bonus = ch.attrBonus[a] ?? 0;
    const info = ATTR_INFO[a];
    return `<div class="attr-row">
      <div class="attr-label"><b>${info.name}</b><span>${esc(info.desc)}</span></div>
      <div class="attr-ctrl">
        <div class="attr-value"><span class="attr-base">${base}</span>${bonus ? `<span class="attr-bonus">+${bonus}</span>` : ""}</div>
        <button class="btn btn-square btn-primary" data-action="${action}" data-arg="${a}" data-fid="${fidPrefix}-attr-${a}" ${carrier.attrPoints <= 0 || base >= ATTR_MAX ? "disabled" : ""} aria-label="Increase ${info.name}">+</button>
      </div>
    </div>`;
  }).join("")}</div>`;
}

function characterSheetHtml(o: { carrier: { characterId: string; traits: string[]; baseAttrs: Attrs; attrPoints: number; level: number; xp: number; equipment: Equipment }; stats: BuildStats; mode: "hub" | "run" }): string {
  const ch = getCharacter(o.carrier.characterId);
  return `
    <div class="sheet-grid">
      <div class="sheet-left">
        <div class="side-char">${heroIconHtml(ch.palette, "icon side-hero")}<div><div class="side-name">${esc(ch.name)}</div><div class="side-sub">${esc(ch.title)} · Level ${o.carrier.level}</div></div></div>
        <p class="cd-blurb">${esc(ch.blurb)}</p>
        <div class="cd-passive"><span class="tag">PASSIVE</span> <b>${esc(ch.passiveName)}</b> — ${esc(ch.passiveDesc)}</div>
        <div class="trait-summary">${o.carrier.traits.length ? o.carrier.traits.map((id) => `<span class="trait-chip">${esc(getTrait(id)?.name ?? id)}</span>`).join("") : `<span class="dim">No traits.</span>`}</div>
        <h4>ATTRIBUTES <span class="points-pill ${o.carrier.attrPoints > 0 ? "has" : ""}">${o.carrier.attrPoints} PT${o.carrier.attrPoints === 1 ? "" : "S"} TO SPEND</span></h4>
        ${attrsBlockHtml(o.carrier, o.mode === "hub" ? "hub-attr" : "ov-attr", o.mode)}
      </div>
      <div class="sheet-right">
        <h4>DERIVED STATS</h4>
        ${summaryStatsHtml(o.stats, o.carrier.characterId)}
        <div class="level-box"><div>LEVEL ${o.carrier.level}</div>${xpBarHtml(o.carrier.level, o.carrier.xp)}</div>
        <h4>EQUIPMENT</h4>
        <div class="mini-equip">
          ${(["weapon", "armor", "trinket"] as Slot[])
            .map((slot) => {
              const it = o.carrier.equipment[slot];
              if (!it) return `<div class="mini-equip-row"><span class="me-slot">${SLOT_NAMES[slot]}</span><span class="dim">empty</span></div>`;
              const extra = it.weapon ? ` · DMG ${Math.round(it.weapon.damage)} · ${it.weapon.rate.toFixed(1)}/s` : "";
              return `<div class="mini-equip-row"><span class="me-slot">${SLOT_NAMES[slot]}</span><span class="me-name" style="color:${RARITY_INFO[it.rarity].color}">${esc(it.name)}${extra}</span></div>`;
            })
            .join("")}
        </div>
      </div>
    </div>`;
}

export function hubScreenHtml(d: HubData): string {
  const c = d.campaign;
  const ch = getCharacter(c.characterId);
  const stats = hubStats(c);
  const tabs: [HubTab, string][] = [
    ["expedition", "EXPEDITION"],
    ["character", "CHARACTER"],
    ["inventory", `INVENTORY (${c.inventory.items.length})`],
    ["market", "MARKET"],
  ];
  let body = "";

  if (d.tab === "expedition") {
    const actCards = ACTS.map((act) => {
      const locked = act.id > c.unlockedAct;
      const selected = d.startAct === act.id;
      return `<button class="act-card ${selected ? "selected" : ""} ${locked ? "locked" : ""}" data-action="hub-start-act" data-arg="${act.id}" data-fid="hub-act-${act.id}" ${locked ? "disabled" : ""}>
        <div class="act-num">ACT ${ROMAN[act.id - 1]}</div>
        <div class="act-name">${esc(act.name)}</div>
        <div class="act-tag">${esc(act.tagline)}</div>
        <div class="act-boss">WARDEN: ${esc(act.boss.name)}</div>
        <div class="act-state">${locked ? "LOCKED — clear the previous circle" : selected ? "SELECTED" : "CLICK TO SELECT"}</div>
      </button>`;
    }).join("");
    const eq = c.equipment;
    body = `
      <div class="hub-cols">
        <div class="hub-col-main">
          <h3>CHOOSE YOUR DESCENT</h3>
          <div class="act-grid">${actCards}</div>
          <div class="torment-row">
            <span class="tag">TORMENT ${c.torment}</span>
            <span>${c.torment === 0 ? "No Torment yet. Clear all three circles to raise it — each level makes Hell meaner and your bragging rights louder." : `Enemies have +${Math.round(c.torment * 16)}% HP and deal +${Math.round(c.torment * 12)}% damage. Clear the campaign again to raise Torment further.`}</span>
          </div>
          <button class="btn btn-primary btn-lg btn-block" data-action="hub-descend" data-fid="hub-descend">DESCEND INTO ${esc(getAct(d.startAct).name)}</button>
          <p class="side-note">Death is not the end: you keep your gear, Ash (minus 20%), levels and stash. Only your run progress is lost.</p>
        </div>
        <aside class="hub-col-side">
          <h3>THE LOADOUT</h3>
          <div class="mini-equip">${(["weapon", "armor", "trinket"] as Slot[])
            .map((s) => {
              const it = eq[s];
              return `<div class="mini-equip-row"><span class="me-slot">${SLOT_NAMES[s]}</span>${it ? `<span class="me-name" style="color:${RARITY_INFO[it.rarity].color}">${esc(it.name)}</span>` : `<span class="dim">empty</span>`}</div>`;
            })
            .join("")}</div>
          <div class="mini-stats">${summaryStatsHtml(stats, c.characterId)}</div>
          <h3>RECORD</h3>
          <div class="record-grid">
            <div><span>Runs</span><b>${c.stats.runs}</b></div>
            <div><span>Wardens slain</span><b>${c.stats.wins}</b></div>
            <div><span>Kills</span><b>${c.stats.kills}</b></div>
            <div><span>Deaths</span><b>${c.stats.deaths}</b></div>
            <div><span>Best depth</span><b>${c.stats.bestDepth}/24</b></div>
            <div><span>Ash earned</span><b>${c.stats.totalAsh}</b></div>
          </div>
        </aside>
      </div>`;
  } else if (d.tab === "character") {
    body = `<div class="panel">${characterSheetHtml({ carrier: { characterId: c.characterId, traits: c.traits, baseAttrs: c.baseAttrs, attrPoints: c.attrPoints, level: c.level, xp: c.xp, equipment: c.equipment }, stats, mode: "hub" })}</div>`;
  } else if (d.tab === "inventory") {
    const bag = c.inventory.items;
    body = `
      <div class="inv-layout">
        <section class="panel">
          <h3>EQUIPPED</h3>
          ${equipmentSlotsHtml(c.equipment, "hub")}
          <h3>CONSUMABLES</h3>
          ${consumablesRowHtml(c.inventory, { sell: true, fidPrefix: "hub" })}
        </section>
        <section class="panel">
          <h3>BAG <span class="h3-sub">${bag.length} / 30 · click EQUIP to swap</span></h3>
          ${bag.length === 0 ? `<div class="empty-note">Your bag is empty. Go kill something and take its stuff.</div>` : `<div class="bag-grid">${bag.map((it) => itemCardHtml(it, { compact: true, showBlurb: true, actions: [{ action: "hub-equip", label: "EQUIP", arg: it.uid, fid: `hub-equip-${it.uid}` }, { action: "hub-sell", label: `SELL +${Math.floor(it.value * 0.6)}`, arg: it.uid, fid: `hub-sell-${it.uid}`, ghost: true }] })).join("")}</div>`}
        </section>
      </div>`;
  } else {
    const stock = d.shop.items;
    body = `
      <div class="market-layout">
        <section class="panel">
          <h3>THE HOODED MERCHANT <span class="h3-sub">"Everything has a price, friend."</span></h3>
          <div class="market-stock">${stock
            .map((it, i) => {
              const bought = d.shopBought.has(i);
              const price = Math.round(it.value * 1.5);
              return itemCardHtml(it, {
                price,
                dim: bought,
                badge: bought ? "SOLD" : undefined,
                actions: [{ action: "hub-buy", label: bought ? "SOLD" : `BUY ◈ ${price}`, arg: String(i), fid: `hub-buy-${i}`, disabled: bought || c.ash < price }],
              });
            })
            .join("")}</div>
          <h3>FLASKS</h3>
          ${consumablesRowHtml(c.inventory, { buy: true, prices: { blood_flask: consumableBuyPrice("blood_flask", d.shopIlvl), hellfire_flask: consumableBuyPrice("hellfire_flask", d.shopIlvl) }, fidPrefix: "hub" })}
        </section>
        <section class="panel">
          <h3>SELL FROM YOUR BAG <span class="h3-sub">60% of value · you have ${c.inventory.items.length} items</span></h3>
          ${c.inventory.items.length === 0 ? `<div class="empty-note">Nothing to sell.</div>` : `<div class="sell-list">${c.inventory.items
            .map((it) => `<div class="sell-row r-${it.rarity}"><div class="item-icon small">${iconHtml(it.icon)}</div><div class="sell-info"><div class="item-name">${esc(it.name)}</div><div class="item-meta">${RARITY_INFO[it.rarity].name} ${SLOT_NAMES[it.slot]} · iLvl ${it.ilvl}</div></div><button class="btn btn-sm btn-ghost" data-action="hub-sell" data-arg="${it.uid}" data-fid="hub-sellm-${it.uid}">SELL +${Math.floor(it.value * 0.6)}</button></div>`)
            .join("")}</div>`}
          <h3>SELL FLASKS</h3>
          ${consumablesRowHtml(c.inventory, { sell: true, fidPrefix: "hub" })}
        </section>
      </div>`;
  }

  return `
  <div class="screen hub-screen">
    <header class="hub-head">
      <div class="hub-id">
        <div class="hub-portrait">${heroIconHtml(ch.palette, "icon hub-hero")}</div>
        <div>
          <div class="kicker">THE BLOCK · SAFE GROUND</div>
          <h2>${esc(c.name)} <span class="hub-class" style="color:${ch.color}">· ${esc(ch.name.toUpperCase())}</span></h2>
          <div class="hub-level">Level ${c.level} · Torment ${c.torment}${c.attrPoints > 0 ? ` · <span class="glow-text">${c.attrPoints} attribute point${c.attrPoints > 1 ? "s" : ""} to spend</span>` : ""}</div>
        </div>
      </div>
      <div class="hub-res">
        <div class="res-pill ash"><span class="ash-cube"></span><b>${c.ash}</b><span>ASH</span></div>
        <button class="btn btn-ghost" data-action="hub-title" data-fid="hub-title">TITLE</button>
      </div>
    </header>
    <div class="hub-tabs">${tabs.map(([id, label]) => `<button class="tab-btn ${d.tab === id ? "active" : ""}" data-action="hub-tab" data-arg="${id}" data-fid="hub-tab-${id}">${label}</button>`).join("")}</div>
    <div class="hub-body">${body}</div>
  </div>`;
}

function hubStats(c: Campaign): BuildStats {
  // Local import avoided at module top to prevent a cycle; computeStats only needs plain data.
  return computeStatsFor(c);
}

import { computeStats } from "../game/stats";
function computeStatsFor(c: Campaign): BuildStats {
  return computeStats({ characterId: c.characterId, traits: c.traits, baseAttrs: c.baseAttrs, level: c.level, equipment: c.equipment });
}

// ===========================================================================
// Map
// ===========================================================================

const LANE_X = [24, 50, 76];

function nodePos(n: MapNode): [number, number] {
  const x = LANE_X[n.lane] ?? 50;
  const y = 92 - (n.row / 7) * 84;
  return [x, y];
}

export function mapScreenHtml(o: { run: RunState; stats: BuildStats }): string {
  const run = o.run;
  const act = getAct(run.act);
  const ch = getCharacter(run.characterId);
  const cur = run.current ? findNodeIn(run.map, run.current) : null;
  const curRow = cur ? cur.row : -1;

  const edges: string[] = [];
  for (const row of run.map.rows) {
    for (const n of row) {
      const [x1, y1] = nodePos(n);
      for (const nid of n.next) {
        const t = findNodeIn(run.map, nid);
        if (!t) continue;
        const [x2, y2] = nodePos(t);
        let cls = "edge locked";
        if (cur && n.id === cur.id) cls = "edge open";
        else if (cur && n.row < curRow && t.row <= curRow) cls = "edge visited";
        edges.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}" />`);
      }
    }
  }

  const nodesHtml: string[] = [];
  for (const row of run.map.rows) {
    for (const n of row) {
      const [x, y] = nodePos(n);
      const info = NODE_INFO[n.type];
      const available = run.available.includes(n.id);
      const isCur = cur?.id === n.id;
      const visited = cur ? n.row < curRow : false;
      const cls = `map-node type-${n.type} ${available ? "available" : ""} ${isCur ? "current" : ""} ${visited ? "visited" : ""} ${!available && !isCur && !visited ? "locked" : ""}`;
      const inner = `<span class="node-glyph">${info.icon}</span><span class="node-label">${n.type === "boss" ? "WARDEN" : info.name.toUpperCase()}</span>`;
      const style = `left:${x}%;top:${y}%`;
      if (available) {
        nodesHtml.push(`<button class="${cls}" style="${style}" data-action="enter-node" data-arg="${n.id}" data-fid="node-${n.id}" title="${esc(info.name)} — ${esc(info.desc)}">${inner}</button>`);
      } else {
        nodesHtml.push(`<div class="${cls}" style="${style}" title="${esc(info.name)} — ${esc(info.desc)}">${inner}</div>`);
      }
    }
  }

  const legend = (Object.keys(NODE_INFO) as NodeType[])
    .map((t) => `<div class="legend-row"><span class="legend-glyph" style="color:${NODE_INFO[t].color}">${NODE_INFO[t].icon}</span><div><b>${NODE_INFO[t].name}</b><span>${esc(NODE_INFO[t].desc)}</span></div></div>`)
    .join("");

  const mod = run.roomModifier ? ROOM_MODIFIERS[run.roomModifier] : null;
  const hpPct = Math.max(0, Math.min(100, (run.hp / Math.max(1, o.stats.maxHp)) * 100));

  return `
  <div class="screen map-screen">
    <header class="screen-head map-head">
      <div>
        <div class="kicker">ACT ${ROMAN[run.act - 1]} OF III · DEPTH ${run.depth} / 8</div>
        <h2>${esc(act.name)}</h2>
        <p class="map-tagline">${esc(act.tagline)}</p>
      </div>
      <div class="head-actions">
        <button class="btn" data-action="map-inventory" data-fid="map-inventory">INVENTORY</button>
        <button class="btn btn-ghost" data-action="map-menu" data-fid="map-menu">MENU</button>
      </div>
    </header>
    <div class="map-layout">
      <section class="map-board-wrap">
        <div class="map-board">
          <svg class="map-edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${edges.join("")}</svg>
          ${nodesHtml.join("")}
        </div>
      </section>
      <aside class="map-side">
        <div class="panel run-card">
          <div class="side-char">${heroIconHtml(ch.palette, "icon side-hero")}<div><div class="side-name">${esc(run.heroName)}</div><div class="side-sub">${esc(ch.name)} · Level ${run.level} · ${run.mode === "campaign" ? "Campaign" : "Roguelike"}</div></div></div>
          <div class="hp-bar slim"><div class="hp-fill" style="width:${hpPct}%"></div><span class="hp-text">${Math.ceil(run.hp)} / ${o.stats.maxHp} HP</span></div>
          ${xpBarHtml(run.level, run.xp)}
          <div class="run-res"><span class="res-inline ash"><span class="ash-cube"></span>${Math.floor(run.ash)}</span><span class="res-inline">Blood ×${run.inventory.consumables.blood_flask}</span><span class="res-inline">Hellfire ×${run.inventory.consumables.hellfire_flask}</span></div>
          ${run.attrPoints > 0 ? `<div class="form-hint">You have ${run.attrPoints} attribute point${run.attrPoints > 1 ? "s" : ""} to spend. Open INVENTORY → Character.</div>` : ""}
          ${run.torment > 0 ? `<div class="torment-chip">TORMENT ${run.torment}</div>` : ""}
          <div class="bag-mini">Bag: ${run.inventory.items.length} / 30 items</div>
        </div>
        <div class="panel legend-panel">
          <h3>CHOOSE YOUR NEXT ROOM</h3>
          <div class="legend-list">${legend}</div>
          ${mod ? `<div class="mod-preview" style="border-color:${mod.color}"><b style="color:${mod.color}">${mod.name}</b><span>${esc(mod.desc)}</span></div>` : ""}
        </div>
      </aside>
    </div>
  </div>`;
}

function findNodeIn(map: ActMap, id: string): MapNode | null {
  for (const row of map.rows) for (const n of row) if (n.id === id) return n;
  return null;
}

// ===========================================================================
// Reward
// ===========================================================================

export function rewardScreenHtml(o: { run: RunState; offer: RewardOffer; stats: BuildStats }): string {
  const run = o.run;
  const offer = o.offer;
  const ch = getCharacter(run.characterId);
  const full = run.inventory.items.length >= 30;
  return `
  <div class="screen reward-screen">
    <header class="screen-head center">
      <div>
        <div class="kicker">ACT ${ROMAN[run.act - 1]} · DEPTH ${run.depth} · ${esc(ch.name.toUpperCase())} LV ${run.level}</div>
        <h2>${esc(offer.title)}</h2>
        <p class="map-tagline">${esc(offer.subtitle)}</p>
      </div>
    </header>
    <div class="reward-meta">
      <span class="res-inline ash"><span class="ash-cube"></span>+${offer.ash} Ash on pickup</span>
      ${offer.consumable ? `<span class="res-inline">Bonus: ${esc(CONSUMABLE_DEFS[offer.consumable].name)}</span>` : ""}
      <span class="res-inline ${full ? "warn" : ""}">Bag ${run.inventory.items.length}/30${full ? " — full, picks are auto-sold" : ""}</span>
    </div>
    <div class="reward-cards">
      ${offer.items.map((it, i) => itemCardHtml(it, { clickable: { action: "pick-reward", arg: it.uid, fid: `reward-${i}` } })).join("")}
    </div>
    <div class="reward-foot">
      <button class="btn btn-ghost" data-action="skip-reward" data-fid="skip-reward">SKIP — TAKE +${skipRewardAsh(run)} EXTRA ASH</button>
    </div>
  </div>`;
}

// ===========================================================================
// Shop
// ===========================================================================

export function shopScreenHtml(o: { run: RunState; shop: ShopOffer; sold: Set<number>; healUsed: boolean; stats: BuildStats }): string {
  const run = o.run;
  const shop = o.shop;
  const ch = getCharacter(run.characterId);
  const hpPct = Math.max(0, Math.min(100, (run.hp / Math.max(1, o.stats.maxHp)) * 100));
  return `
  <div class="screen shop-screen">
    <header class="screen-head">
      <div>
        <div class="kicker">ACT ${ROMAN[run.act - 1]} · DEPTH ${run.depth} · THE MARKET</div>
        <h2>EVERYTHING MUST GO</h2>
        <p class="map-tagline">"No refunds, no witnesses." — the Hooded Merchant</p>
      </div>
      <div class="head-actions">
        <span class="res-pill ash"><span class="ash-cube"></span><b>${Math.floor(run.ash)}</b><span>ASH</span></span>
        <button class="btn btn-ghost" data-action="shop-leave" data-fid="shop-leave">LEAVE →</button>
      </div>
    </header>
    <div class="shop-layout">
      <section class="panel shop-stock">
        <h3>WARES <span class="h3-sub">${esc(ch.name)} · Level ${run.level}</span></h3>
        <div class="shop-cards">
          ${shop.items
            .map((it, i) => {
              const sold = o.sold.has(i);
              const price = Math.round(it.value * 1.5);
              return itemCardHtml(it, {
                price,
                dim: sold,
                badge: sold ? "SOLD" : undefined,
                actions: [{ action: "shop-buy", label: sold ? "SOLD" : `BUY ◈ ${price}`, arg: String(i), fid: `shop-buy-${i}`, disabled: sold || run.ash < price }],
              });
            })
            .join("")}
        </div>
        <h3>FLASKS</h3>
        ${consumablesRowHtml(run.inventory, { buy: true, prices: shop.flaskPrices, fidPrefix: "shop" })}
      </section>
      <aside class="panel shop-side">
        <h3>BLOOD BATH</h3>
        <div class="heal-box">
          <div class="hp-bar slim"><div class="hp-fill" style="width:${hpPct}%"></div><span class="hp-text">${Math.ceil(run.hp)} / ${o.stats.maxHp} HP</span></div>
          <p>Restore 40% of your max HP. One soak per market.</p>
          <button class="btn btn-primary btn-block" data-action="shop-heal" data-fid="shop-heal" ${o.healUsed || run.ash < shop.healCost || run.hp >= o.stats.maxHp - 0.5 ? "disabled" : ""}>${o.healUsed ? "ALREADY SOAKED" : `SOAK ◈ ${shop.healCost}`}</button>
        </div>
        <h3>SELL <span class="h3-sub">60% of value · bag ${run.inventory.items.length}/30</span></h3>
        <div class="sell-list">
          ${run.inventory.items.length === 0 ? `<div class="empty-note">Nothing in the bag.</div>` : run.inventory.items
            .map((it) => `<div class="sell-row r-${it.rarity}"><div class="item-icon small">${iconHtml(it.icon)}</div><div class="sell-info"><div class="item-name">${esc(it.name)}</div><div class="item-meta">${RARITY_INFO[it.rarity].name} ${SLOT_NAMES[it.slot]} · iLvl ${it.ilvl}</div></div><button class="btn btn-sm btn-ghost" data-action="shop-sell" data-arg="${it.uid}" data-fid="shop-sell-${it.uid}">SELL +${Math.floor(it.value * 0.6)}</button></div>`)
            .join("")}
        </div>
        <h3>SELL FLASKS</h3>
        ${consumablesRowHtml(run.inventory, { sell: true, fidPrefix: "shop" })}
        <p class="side-note">Tip: you can open your inventory (I / Y) before leaving to equip what you just bought.</p>
      </aside>
    </div>
  </div>`;
}

// ===========================================================================
// Rest (bonfire)
// ===========================================================================

export function restScreenHtml(o: { run: RunState; choice: "heal" | "temper" | null; stats: BuildStats }): string {
  const run = o.run;
  const w = run.equipment.weapon;
  const healAmt = Math.round(o.stats.maxHp * 0.45);
  const hpPct = Math.max(0, Math.min(100, (run.hp / Math.max(1, o.stats.maxHp)) * 100));
  return `
  <div class="screen rest-screen">
    <header class="screen-head center">
      <div>
        <div class="kicker">ACT ${ROMAN[run.act - 1]} · DEPTH ${run.depth} · BONFIRE</div>
        <h2>THE BONFIRE</h2>
        <p class="map-tagline">The fire does not care if you live. It only asks what you are willing to feed it.</p>
      </div>
    </header>
    <div class="rest-current panel">
      <div class="hp-bar slim"><div class="hp-fill" style="width:${hpPct}%"></div><span class="hp-text">${Math.ceil(run.hp)} / ${o.stats.maxHp} HP</span></div>
      <div class="rest-weapon">Weapon: <b style="color:${w ? RARITY_INFO[w.rarity].color : "#fff"}">${esc(w?.name ?? "None")}</b>${w?.weapon ? ` · DMG ${Math.round(w.weapon.damage)}` : ""}</div>
    </div>
    <div class="rest-choices">
      <button class="rest-card ${o.choice === "heal" ? "selected" : ""}" data-action="rest-heal" data-fid="rest-heal" ${o.choice ? "disabled" : ""}>
        <div class="rest-icon">${iconHtml("blood_flask", "icon rest-icon-img")}</div>
        <div class="rest-name">SLEEP IT OFF</div>
        <div class="rest-desc">Restore ${healAmt} HP (45% of max HP).${run.hp >= o.stats.maxHp - 0.5 ? " You are already at full health." : ""}</div>
      </button>
      <button class="rest-card ${o.choice === "temper" ? "selected" : ""}" data-action="rest-temper" data-fid="rest-temper" ${o.choice ? "disabled" : ""}>
        <div class="rest-icon">${iconHtml("sigil", "icon rest-icon-img")}</div>
        <div class="rest-name">TEMPER WEAPON</div>
        <div class="rest-desc">Feed the fire a piece of your weapon's soul: your equipped weapon permanently gains <b>+8% damage</b> (${w?.weapon ? `${Math.round(w.weapon.damage)} → ${Math.round(w.weapon.damage * 1.08)}` : "no weapon"}).</div>
      </button>
    </div>
    ${o.choice ? `<div class="rest-done"><span class="tag">DONE</span> ${o.choice === "heal" ? "You wake up slightly less dead." : "The blade hums with hunger."}</div>` : `<div class="rest-hint">Pick one. You cannot have both.</div>`}
    <div class="reward-foot">
      <button class="btn btn-primary btn-lg" data-action="rest-leave" data-fid="rest-leave" ${o.choice ? "" : "disabled"}>CONTINUE →</button>
    </div>
  </div>`;
}

// ===========================================================================
// Death & victory
// ===========================================================================

function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function runSummaryHtml(run: RunState): string {
  const ch = getCharacter(run.characterId);
  const depthTotal = (run.act - 1) * 8 + run.depth;
  return `<div class="record-grid big">
    <div><span>Heel</span><b>${esc(ch.name)}</b></div>
    <div><span>Level</span><b>${run.level}</b></div>
    <div><span>Circle</span><b>${ROMAN[run.act - 1]} · ${esc(getAct(run.act).name)}</b></div>
    <div><span>Depth</span><b>${run.depth}/8</b></div>
    <div><span>Kills</span><b>${run.stats.kills}</b></div>
    <div><span>Time</span><b>${fmtTime(run.stats.time)}</b></div>
    <div><span>Ash earned</span><b>${run.stats.ashEarned}</b></div>
    <div><span>Run progress</span><b>${depthTotal}/24 rooms</b></div>
  </div>`;
}

export function deathScreenHtml(o: { run: RunState; ashLost: number }): string {
  const run = o.run;
  return `
  <div class="screen end-screen death-screen">
    <div class="end-inner">
      <div class="kicker">${run.mode === "campaign" ? "CAMPAIGN" : "ROGUELIKE"} · ACT ${ROMAN[run.act - 1]} · DEPTH ${run.depth}</div>
      <h2 class="end-title death-title">YOU DIED</h2>
      <p class="end-flavor">${esc(deathFlavor(run))}</p>
      ${runSummaryHtml(run)}
      ${run.mode === "campaign" ? `<p class="end-note">Your gear, levels and ${Math.floor(run.ash)} Ash survive. The pit takes a 20% cut of your Ash (${o.ashLost}) for the cleanup.</p>` : `<p class="end-note">Roguelike run over. Nothing carries over — only the knowledge of what killed you.</p>`}
      <div class="end-actions">
        ${run.mode === "campaign" ? `<button class="btn btn-primary btn-lg" data-action="death-hub" data-fid="death-hub">RETURN TO THE BLOCK</button>` : `<button class="btn btn-primary btn-lg" data-action="death-retry" data-fid="death-retry">TRY AGAIN</button>`}
        <button class="btn btn-ghost" data-action="death-title" data-fid="death-title">TITLE</button>
      </div>
    </div>
  </div>`;
}

function deathFlavor(run: RunState): string {
  const lines = [
    "The pit chews you up and spits out the gear. How generous.",
    "You were doing so well. Statistically, that was the problem.",
    "Somewhere, a cube-shaped demon is telling this story at a bar.",
    "The good news: you are made of cubes. The bad news: so were the bullets.",
    "Your Heel has been reassembled at The Block. Quality control is questionable.",
  ];
  return lines[(run.stats.kills + run.level + run.act) % lines.length];
}

export function victoryScreenHtml(o: { run: RunState; campaign: Campaign | null }): string {
  const run = o.run;
  const nextTorment = (o.campaign?.torment ?? run.torment + 1);
  return `
  <div class="screen end-screen victory-screen">
    <div class="end-inner">
      <div class="kicker">${run.mode === "campaign" ? "CAMPAIGN COMPLETE" : "ROGUELIKE CONQUERED"}</div>
      <h2 class="end-title victory-title">THE PIT BREAKS</h2>
      <p class="end-flavor">The Crowned One is nothing but expensive gravel. For one glorious moment, Hell holds its breath — then starts taking bets on how long you will last next time.</p>
      ${runSummaryHtml(run)}
      ${run.mode === "campaign" && o.campaign ? `<p class="end-note">Torment raised to <b>${nextTorment}</b>: enemies gain +${Math.round(nextTorment * 16)}% HP and deal +${Math.round(nextTorment * 12)}% damage in future expeditions.</p>` : `<p class="end-note">All three circles cleared in a single roguelike run. That is genuinely impressive and slightly worrying.</p>`}
      <div class="end-actions">
        ${run.mode === "campaign" ? `<button class="btn btn-primary btn-lg" data-action="victory-again" data-fid="victory-again">DESCEND AGAIN · TORMENT ${nextTorment}</button><button class="btn" data-action="victory-hub" data-fid="victory-hub">RETURN TO THE BLOCK</button>` : `<button class="btn btn-primary btn-lg" data-action="victory-newrun" data-fid="victory-newrun">NEW ROGUELIKE RUN</button>`}
        <button class="btn btn-ghost" data-action="victory-title" data-fid="victory-title">TITLE</button>
      </div>
    </div>
  </div>`;
}

// ===========================================================================
// How to play & options
// ===========================================================================

export function howToScreenHtml(): string {
  return `
  <div class="screen info-screen">
    <header class="screen-head">
      <div>
        <div class="kicker">SURVIVAL MANUAL</div>
        <h2>HOW TO PLAY</h2>
      </div>
      <div class="head-actions"><button class="btn btn-ghost" data-action="howto-back" data-fid="howto-back">← BACK</button></div>
    </header>
    <div class="info-grid">
      <section class="panel">
        <h3>CONTROLS</h3>
        <table class="controls-table">
          <thead><tr><th>Action</th><th>Keyboard + Mouse</th><th>Gamepad</th></tr></thead>
          <tbody>
            <tr><td>Move</td><td><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></td><td>Left stick</td></tr>
            <tr><td>Aim</td><td>Mouse (or <kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> — aiming never fires)</td><td>Right stick (aims only)</td></tr>
            <tr><td>Fire</td><td>Left mouse</td><td><kbd>RT</kbd></td></tr>
            <tr><td>Auto Shoot / Aim Assist</td><td colspan="2">ON by default (Options → Combat Assists). Turn both OFF to aim and fire fully manually.</td></tr>
            <tr><td>Dash (i-frames)</td><td><kbd>Space</kbd> / <kbd>Shift</kbd></td><td><kbd>A</kbd></td></tr>
            <tr><td>Blood Flask</td><td><kbd>Q</kbd></td><td><kbd>B</kbd></td></tr>
            <tr><td>Hellfire Flask</td><td><kbd>F</kbd></td><td><kbd>LB</kbd></td></tr>
            <tr><td>Inventory / Character</td><td><kbd>I</kbd></td><td><kbd>Y</kbd></td></tr>
            <tr><td>Pause</td><td><kbd>Esc</kbd> / <kbd>P</kbd></td><td><kbd>Start</kbd></td></tr>
            <tr><td>Menus</td><td>Arrows / <kbd>WASD</kbd> + <kbd>Enter</kbd>, <kbd>Esc</kbd> back</td><td>D-pad / left stick + <kbd>A</kbd>, <kbd>B</kbd> back</td></tr>
          </tbody>
        </table>
        <p class="side-note">Your hitbox is much smaller than your body — slip between bullets and stay alive.</p>
      </section>
      <section class="panel">
        <h3>THE LOOP</h3>
        <ul class="howto-list">
          <li><b>Descend.</b> Each circle of Hell is a branching map of 8 depths. Pick your path: fights, elites, markets, bonfires, caches, and the Warden at the top.</li>
          <li><b>Dodge bullets, not geometry.</b> Enemy bullets are bright cubes. Dash gives brief invulnerability — dash <i>through</i> danger, not away from it.</li>
          <li><b>Get loot.</b> Clear rooms to pick one of three items. Rarities go Common → Uncommon → Rare → Epic → Cursed. Cursed items are strong but carry a drawback.</li>
          <li><b>Build a monster.</b> Every Heel has a unique signature weapon with its own perk, and weapon loot is always an upgrade of that weapon. Armor, trinkets and traits stack on top: crits, lifesteal, projectiles, pierce, dash builds — experiment.</li>
          <li><b>Spend Ash.</b> Buy and sell at markets, then bring your loot home to The Block.</li>
          <li><b>Campaign:</b> keep levels, gear and Ash across runs. Spend attribute points, raise Torment after each victory, unlock later circles.</li>
          <li><b>Roguelike:</b> one life, no meta progression, pure skill. All three circles or nothing.</li>
          <li><b>Die.</b> Death in campaign costs 20% of your carried Ash, nothing else. Death in roguelike costs everything.</li>
        </ul>
        <div class="mature-note"><b>18+ MATURE:</b> HELLCUBE is a dark, gory, foul-mouthed roguelike about cubes dismembering other cubes. It contains blood, gore, profanity and very bad decisions. It does not contain explicit sexual content.</div>
      </section>
    </div>
  </div>`;
}

export function optionsScreenHtml(o: { settings: Settings; campaignExists: boolean; confirmErase: boolean; gamepadConnected: boolean; gamepadName: string }): string {
  const s = o.settings;
  return `
  <div class="screen info-screen">
    <header class="screen-head">
      <div>
        <div class="kicker">TUNE THE PIT</div>
        <h2>OPTIONS</h2>
      </div>
      <div class="head-actions"><button class="btn btn-ghost" data-action="options-back" data-fid="options-back">← BACK</button></div>
    </header>
    <div class="options-grid">
      <section class="panel">
        <h3>AUDIO</h3>
        <label class="opt-row"><span>Music volume</span><input class="opt-range" type="range" min="0" max="1" step="0.05" value="${s.music}" data-key="music" data-fid="opt-music" /><span class="opt-val">${Math.round(s.music * 100)}%</span></label>
        <label class="opt-row"><span>SFX volume</span><input class="opt-range" type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-key="sfx" data-fid="opt-sfx" /><span class="opt-val">${Math.round(s.sfx * 100)}%</span></label>
        <button class="btn btn-block ${s.muted ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="muted" data-fid="opt-muted">MUTE ALL: ${s.muted ? "ON" : "OFF"}</button>
        <h3>GAMEPLAY</h3>
        <button class="btn btn-block ${s.shake ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="shake" data-fid="opt-shake">SCREEN SHAKE: ${s.shake ? "ON" : "OFF"}</button>
        <button class="btn btn-block ${s.damageNumbers ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="damageNumbers" data-fid="opt-damage">DAMAGE NUMBERS: ${s.damageNumbers ? "ON" : "OFF"}</button>
        <button class="btn btn-block ${s.showPerf ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="showPerf" data-fid="opt-perf">PERFORMANCE OVERLAY: ${s.showPerf ? "ON" : "OFF"}</button>
        <p class="side-note">Overlay shows FPS, 1% / 0.1% lows, frame-time graph, CPU breakdown (simulation, cube building, GL submit, HUD/UI), cube count and which GPU is rendering.</p>
        <h3>COMBAT ASSISTS</h3>
        <button class="btn btn-block ${s.autoShoot ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="autoShoot" data-fid="opt-autoshoot">AUTO SHOOT: ${s.autoShoot ? "ON" : "OFF"}</button>
        <p class="side-note">ON: fires automatically toward your aim. On a gamepad with the right stick idle, it locks onto the nearest enemy. OFF: the right stick only aims — you fire with RT (or LMB on mouse).</p>
        <button class="btn btn-block ${s.aimAssist ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="aimAssist" data-fid="opt-aimassist">AIM ASSIST: ${s.aimAssist ? "ON" : "OFF"}</button>
        <p class="side-note">ON: your aim gently bends toward enemies near the crosshair / stick direction. Turn BOTH assists OFF for fully manual aim and shooting. The right stick never fires on its own.</p>
        <h3>DISPLAY</h3>
        <button class="btn btn-block" data-action="opt-fullscreen" data-fid="opt-fullscreen">TOGGLE FULLSCREEN</button>
      </section>
      <section class="panel">
        <h3>INPUT</h3>
        <div class="opt-info"><span>Gamepad</span><b>${o.gamepadConnected ? `Connected — ${esc(o.gamepadName)}` : "Not detected. Press any button on the gamepad."}</b></div>
        <p class="side-note">Keyboard + mouse and gamepad can be mixed freely. The interface switches its focus hints to the device you used last.</p>
        <h3>SAVE DATA</h3>
        <div class="opt-info"><span>Campaign</span><b>${o.campaignExists ? "Saved in this browser (localStorage)" : "None yet"}</b></div>
        ${o.campaignExists ? `<button class="btn btn-danger btn-block" data-action="opt-erase" data-fid="opt-erase">${o.confirmErase ? "REALLY ERASE? CLICK AGAIN" : "ERASE CAMPAIGN"}</button>` : ""}
        <p class="side-note">Progress is stored locally. Clearing browser data erases it. There is no account and nothing is sent anywhere.</p>
        <h3>ABOUT</h3>
        <p class="side-note">HELLCUBE is a cube-built bullet-hell roguelike. Every character, enemy, weapon, item and backdrop is assembled from cubes at runtime, and all sound is generated live.</p>
      </section>
    </div>
  </div>`;
}

// ===========================================================================
// Pause / inventory overlay
// ===========================================================================

export type OverlayTab = "character" | "inventory" | "howto" | "options";

export interface OverlayData {
  tab: OverlayTab;
  run: RunState;
  stats: BuildStats;
  inCombat: boolean;
  confirmAbandon: boolean;
  settings: Settings;
  campaignExists: boolean;
  confirmErase: boolean;
  gamepadConnected: boolean;
  gamepadName: string;
}

export function overlayHtml(d: OverlayData): string {
  const run = d.run;
  const ch = getCharacter(run.characterId);
  let body = "";
  const tabs: [OverlayTab, string][] = [
    ["character", "CHARACTER"],
    ["inventory", `INVENTORY (${run.inventory.items.length})`],
    ["howto", "HOW TO PLAY"],
    ["options", "OPTIONS"],
  ];

  if (d.tab === "character") {
    body = characterSheetHtml({
      carrier: { characterId: run.characterId, traits: run.traits, baseAttrs: run.baseAttrs, attrPoints: run.attrPoints, level: run.level, xp: run.xp, equipment: run.equipment },
      stats: d.stats,
      mode: "run",
    });
  } else if (d.tab === "inventory") {
    body = `
      <div class="inv-layout overlay-inv">
        <section class="inv-col">
          <h3>EQUIPPED</h3>
          ${equipmentSlotsHtml(run.equipment, "run")}
          <h3>CONSUMABLES</h3>
          ${consumablesRowHtml(run.inventory, { use: true, fidPrefix: "ov" })}
          <p class="side-note">Blood Flask heals 35% max HP. Hellfire damages every enemy and clears enemy bullets${d.inCombat ? "" : " (only usable in combat)"}.</p>
        </section>
        <section class="inv-col inv-bag">
          <h3>BAG <span class="h3-sub">${run.inventory.items.length} / 30 · equip to swap</span></h3>
          ${run.inventory.items.length === 0 ? `<div class="empty-note">Empty bag. Loot comes from rooms and markets.</div>` : `<div class="bag-grid">${run.inventory.items.map((it) => itemCardHtml(it, { compact: true, actions: [{ action: "ov-equip", label: "EQUIP", arg: it.uid, fid: `ov-equip-${it.uid}` }] })).join("")}</div>`}
        </section>
      </div>`;
  } else if (d.tab === "howto") {
    body = `<div class="overlay-embed">${howToBodyHtml()}</div>`;
  } else {
    body = `<div class="overlay-embed">${optionsBodyHtml(d)}</div>`;
  }

  const mod = run.roomModifier ? ROOM_MODIFIERS[run.roomModifier] : null;
  const context = `${esc(getAct(run.act).name)} · Depth ${run.depth}/8 · ${esc(ch.name)} · Level ${run.level}${mod ? ` · <b style="color:${mod.color}">${mod.name}</b>` : ""}`;
  const abandonLabel = d.confirmAbandon ? "CLICK AGAIN TO ABANDON" : "ABANDON RUN";
  const abandonHint = run.mode === "campaign" ? "Abandon keeps your gear, levels and Ash." : "Abandon ends the roguelike run.";

  return `
  <div class="overlay-backdrop">
    <div class="overlay-panel" role="dialog" aria-modal="true" aria-label="Paused">
      <div class="overlay-head">
        <div class="overlay-head-left">
          <span class="overlay-title">PAUSED</span>
          <span class="overlay-context">${context}</span>
        </div>
        ${run.attrPoints > 0 ? `<span class="points-pill has">${run.attrPoints} ATTRIBUTE POINT${run.attrPoints > 1 ? "S" : ""} TO SPEND</span>` : ""}
      </div>
      <div class="overlay-tabs">${tabs.map(([id, label]) => `<button class="tab-btn ${d.tab === id ? "active" : ""}" data-action="overlay-tab" data-arg="${id}" data-fid="ov-tab-${id}">${label}</button>`).join("")}</div>
      <div class="overlay-body">${body}</div>
      <div class="overlay-foot">
        <div class="overlay-foot-left">
          <button class="btn btn-primary btn-sm" data-action="overlay-close" data-fid="ov-resume">RESUME</button>
          <button class="btn btn-sm btn-danger" data-action="overlay-abandon" data-fid="ov-abandon">${abandonLabel}</button>
        </div>
        <span class="overlay-hint">${abandonHint} RT / LT or RB / LB switch tabs · Esc / B resumes</span>
      </div>
    </div>
  </div>`;
}

function howToBodyHtml(): string {
  return `
    <div class="info-grid compact">
      <section>
        <h3>CONTROLS</h3>
        <table class="controls-table">
          <tbody>
            <tr><td>Move</td><td><kbd>WASD</kbd> / left stick</td></tr>
            <tr><td>Aim &amp; Fire</td><td>Mouse + LMB / right stick or <kbd>RT</kbd> (auto-aims)</td></tr>
            <tr><td>Dash</td><td><kbd>Space</kbd> / <kbd>A</kbd> — brief invulnerability</td></tr>
            <tr><td>Blood / Hellfire</td><td><kbd>Q</kbd> / <kbd>B</kbd> · <kbd>F</kbd> / <kbd>LB</kbd></td></tr>
            <tr><td>Inventory · Pause</td><td><kbd>I</kbd> / <kbd>Y</kbd> · <kbd>Esc</kbd> / <kbd>Start</kbd></td></tr>
            <tr><td>Switch tabs (paused)</td><td><kbd>E</kbd> / <kbd>Q</kbd></td><td><kbd>RB</kbd> / <kbd>RT</kbd> next · <kbd>LB</kbd> / <kbd>LT</kbd> previous</td></tr>
          </tbody>
        </table>
      </section>
      <section>
        <h3>TIPS</h3>
        <ul class="howto-list">
          <li>Your hitbox is tiny. Slip between bullets instead of running from them.</li>
          <li>Dash <i>through</i> attacks — you are invulnerable for the whole dash.</li>
          <li>Elites drop better loot and more Ash. Their crowns glow.</li>
          <li>Pillars and walls stop bullets. Use them, but do not get cornered.</li>
          <li>Pick two traits and stack synergies: crit, lifesteal, projectiles, pierce.</li>
        </ul>
      </section>
    </div>`;
}

function optionsBodyHtml(o: { settings: Settings; campaignExists: boolean; confirmErase: boolean; gamepadConnected: boolean; gamepadName: string }): string {
  const s = o.settings;
  return `
    <div class="options-grid compact">
      <section>
        <h3>AUDIO</h3>
        <label class="opt-row"><span>Music</span><input class="opt-range" type="range" min="0" max="1" step="0.05" value="${s.music}" data-key="music" data-fid="ov-opt-music" /><span class="opt-val">${Math.round(s.music * 100)}%</span></label>
        <label class="opt-row"><span>SFX</span><input class="opt-range" type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-key="sfx" data-fid="ov-opt-sfx" /><span class="opt-val">${Math.round(s.sfx * 100)}%</span></label>
        <button class="btn btn-block ${s.muted ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="muted" data-fid="ov-opt-muted">MUTE ALL: ${s.muted ? "ON" : "OFF"}</button>
        <h3>GAMEPLAY</h3>
        <button class="btn btn-block ${s.shake ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="shake" data-fid="ov-opt-shake">SCREEN SHAKE: ${s.shake ? "ON" : "OFF"}</button>
        <button class="btn btn-block ${s.damageNumbers ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="damageNumbers" data-fid="ov-opt-damage">DAMAGE NUMBERS: ${s.damageNumbers ? "ON" : "OFF"}</button>
        <button class="btn btn-block ${s.showPerf ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="showPerf" data-fid="ov-opt-perf">PERFORMANCE OVERLAY: ${s.showPerf ? "ON" : "OFF"}</button>
        <h3>COMBAT ASSISTS</h3>
        <button class="btn btn-block ${s.autoShoot ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="autoShoot" data-fid="ov-opt-autoshoot">AUTO SHOOT: ${s.autoShoot ? "ON" : "OFF"}</button>
        <button class="btn btn-block ${s.aimAssist ? "btn-primary" : ""}" data-action="opt-toggle" data-arg="aimAssist" data-fid="ov-opt-aimassist">AIM ASSIST: ${s.aimAssist ? "ON" : "OFF"}</button>
        <p class="side-note">Auto Shoot fires for you (and auto-targets on gamepad with the right stick idle). Aim Assist bends your aim toward nearby enemies. Disable both to aim and shoot fully manually.</p>
        <button class="btn btn-block" data-action="opt-fullscreen" data-fid="ov-opt-fullscreen">TOGGLE FULLSCREEN</button>
      </section>
      <section>
        <h3>INPUT &amp; SAVE</h3>
        <div class="opt-info"><span>Gamepad</span><b>${o.gamepadConnected ? esc(o.gamepadName) : "Not detected"}</b></div>
        <div class="opt-info"><span>Campaign</span><b>${o.campaignExists ? "Saved locally" : "None yet"}</b></div>
        <h3>CONTROLS</h3>
        <table class="controls-table">
          <tbody>
            <tr><td>Move / Aim</td><td><kbd>WASD</kbd> + mouse · left stick + right stick</td></tr>
            <tr><td>Fire</td><td><kbd>LMB</kbd> · <kbd>RT</kbd> (aiming never fires)</td></tr>
            <tr><td>Dash</td><td><kbd>Space</kbd> / <kbd>A</kbd></td></tr>
            <tr><td>Blood / Hellfire</td><td><kbd>Q</kbd> / <kbd>B</kbd> · <kbd>F</kbd> / <kbd>LB</kbd></td></tr>
            <tr><td>Inventory / Pause</td><td><kbd>I</kbd> / <kbd>Y</kbd> · <kbd>Esc</kbd> / <kbd>Start</kbd></td></tr>
            <tr><td>Switch tabs (paused)</td><td><kbd>E</kbd> <kbd>Q</kbd> · <kbd>RB</kbd> <kbd>RT</kbd> next, <kbd>LB</kbd> <kbd>LT</kbd> previous</td></tr>
          </tbody>
        </table>
      </section>
    </div>`;
}

// ===========================================================================
// Misc exports used by the app
// ===========================================================================

export { LAYOUT_INFO };
