import { RGB } from "../engine/color";

export type Attr = "might" | "vitality" | "agility" | "guile";
export type Attrs = Record<Attr, number>;
export const ATTRS: readonly Attr[] = ["might", "vitality", "agility", "guile"];

export const ATTR_INFO: Record<Attr, { name: string; short: string; desc: string }> = {
  might: { name: "Might", short: "MIG", desc: "+6% damage per point above 5." },
  vitality: { name: "Vitality", short: "VIT", desc: "+14 max HP per point." },
  agility: { name: "Agility", short: "AGI", desc: "+2.5% move speed and -3.5% dash cooldown per point." },
  guile: { name: "Guile", short: "GUI", desc: "+1.5% crit chance and +2.5% Ash per point." },
};

export type Rarity = "common" | "uncommon" | "rare" | "epic" | "cursed";
export const RARITIES: readonly Rarity[] = ["common", "uncommon", "rare", "epic", "cursed"];

export interface RarityInfo {
  name: string;
  color: string;
  /** Damage multiplier for weapons. */
  power: number;
  /** Number of random affixes. */
  affixes: number;
  /** Sell value multiplier. */
  value: number;
  prefixes: string[];
}

export const RARITY_INFO: Record<Rarity, RarityInfo> = {
  common: { name: "Common", color: "#c9c2b8", power: 1.0, affixes: 0, value: 1, prefixes: [""] },
  uncommon: {
    name: "Uncommon",
    color: "#74e08a",
    power: 1.12,
    affixes: 1,
    value: 1.6,
    prefixes: ["Honed", "Scabbed", "Grim", "Rusty", "Keen"],
  },
  rare: {
    name: "Rare",
    color: "#62b0ff",
    power: 1.26,
    affixes: 2,
    value: 2.4,
    prefixes: ["Ruinous", "Gilded", "Wicked", "Blooded", "Hexed"],
  },
  epic: {
    name: "Epic",
    color: "#cf8bff",
    power: 1.42,
    affixes: 3,
    value: 3.6,
    prefixes: ["Hellforged", "Unholy", "Godless", "Abyssal"],
  },
  cursed: {
    name: "Cursed",
    color: "#ff5c5c",
    power: 1.68,
    affixes: 2,
    value: 4.5,
    prefixes: ["Damned", "Devoured", "Wretched"],
  },
};

export type Slot = "weapon" | "armor" | "trinket";

/** Numeric stat modifiers. Percent values are fractions (0.1 = +10%). */
export interface Mods {
  attrs?: Partial<Attrs>;
  attrsAll?: number;
  maxHpPct?: number;
  maxHpFlat?: number;
  damagePct?: number;
  fireRatePct?: number;
  critChance?: number;
  critMult?: number;
  moveSpeedPct?: number;
  dashCdPct?: number;
  armor?: number;
  lifesteal?: number;
  healOnKill?: number;
  ashPct?: number;
  pickupRadius?: number;
  projectiles?: number;
  pierce?: number;
  bulletSpeedPct?: number;
  xpPct?: number;
}

export const MOD_KEYS: readonly (keyof Mods)[] = [
  "attrsAll",
  "maxHpPct",
  "maxHpFlat",
  "damagePct",
  "fireRatePct",
  "critChance",
  "critMult",
  "moveSpeedPct",
  "dashCdPct",
  "armor",
  "lifesteal",
  "healOnKill",
  "ashPct",
  "pickupRadius",
  "projectiles",
  "pierce",
  "bulletSpeedPct",
  "xpPct",
];

export type WeaponSpecial = "showstopper" | "execute" | "dash_crit" | "hex_mark" | "heavy_stun" | "ash_power";

export interface WeaponSpec {
  archetype: string;
  /** Signature mechanic of a Heel's unique weapon (shown on the item card). */
  perk?: string;
  special?: WeaponSpecial;
  damage: number;
  /** Shots per second. */
  rate: number;
  speed: number;
  count: number;
  /** Total fan angle in radians. */
  spread: number;
  pierce: number;
  life: number;
  size: number;
  homing: number;
  knockback: number;
  heavy: boolean;
  color: RGB;
}

export interface Item {
  uid: string;
  defId: string;
  baseName: string;
  name: string;
  slot: Slot;
  rarity: Rarity;
  ilvl: number;
  icon: string;
  weapon?: WeaponSpec;
  mods: Mods;
  /** One-line flavour text. */
  blurb: string;
  value: number;
}

export interface Consumables {
  blood_flask: number;
  hellfire_flask: number;
}

export type ConsumableId = keyof Consumables;

export interface Inventory {
  items: Item[];
  consumables: Consumables;
}

export interface Equipment {
  weapon: Item | null;
  armor: Item | null;
  trinket: Item | null;
}

export interface CharacterPalette {
  body: number;
  armor: number;
  accent: number;
  glow: number;
  skin: number;
}

export interface CharacterDef {
  id: string;
  name: string;
  title: string;
  blurb: string;
  passiveName: string;
  passiveDesc: string;
  attrBonus: Partial<Attrs>;
  mods: Mods;
  weapon: string;
  special?: "second_wind";
  difficulty: 1 | 2 | 3;
  palette: CharacterPalette;
  startingConsumables?: Partial<Consumables>;
  /** Cosmetic accent used in menus. */
  color: string;
}

export interface TraitDef {
  id: string;
  name: string;
  desc: string;
  mods: Mods;
}

export interface BuildStats {
  attrs: Attrs;
  maxHp: number;
  damageMult: number;
  fireRateMult: number;
  critChance: number;
  critMult: number;
  moveSpeed: number;
  dashCd: number;
  armor: number;
  lifesteal: number;
  healOnKill: number;
  ashMult: number;
  pickupRadius: number;
  extraProjectiles: number;
  extraPierce: number;
  bulletSpeedMult: number;
  xpMult: number;
  special: string | null;
}

/** Character creation & progression rules. */
export const ATTR_BASE = 5;
/**
 * Attribute cap. Four attributes at 15 have 40 points of headroom, while the full campaign
 * (8 creation points + 29 level-ups to MAX_LEVEL 30) grants 37 — so every level-up up to the
 * max level always has somewhere to put its point and builds cannot max everything before 30.
 */
export const ATTR_MAX = 15;
export const ATTR_FREE_POINTS = 8;
export const TRAIT_PICKS = 2;
export const MAX_LEVEL = 30;

export type NodeType = "battle" | "elite" | "shop" | "rest" | "treasure" | "event" | "boss";

export const NODE_INFO: Record<NodeType, { name: string; icon: string; desc: string; color: string }> = {
  battle: { name: "Slaughter", icon: "✕", desc: "Endless packs. Hold out until the timer runs out.", color: "#d9d2c7" },
  elite: { name: "Elite", icon: "♛", desc: "A champion leads the onslaught. Survive the timer for better loot.", color: "#ffb347" },
  shop: { name: "Market", icon: "◈", desc: "A hooded merchant sells weapons, gear and blood.", color: "#74e08a" },
  rest: { name: "Bonfire", icon: "▲", desc: "Catch your breath. Heal, or feed the fire.", color: "#ff7a3a" },
  treasure: { name: "Cache", icon: "▣", desc: "A forgotten stash of the dead.", color: "#ffd76a" },
  event: { name: "Altar", icon: "❖", desc: "A blood bargain: take a permanent run perk for a price.", color: "#ff8fb3" },
  boss: { name: "Warden", icon: "✹", desc: "The master of this circle of Hell.", color: "#ff4d4d" },
};

export const MOD_LABELS: Partial<Record<keyof Mods, { label: string; pct?: boolean; flat?: boolean }>> = {
  attrsAll: { label: "All Attributes", flat: true },
  maxHpPct: { label: "Max HP", pct: true },
  maxHpFlat: { label: "Max HP", flat: true },
  damagePct: { label: "Damage", pct: true },
  fireRatePct: { label: "Fire Rate", pct: true },
  critChance: { label: "Crit Chance", pct: true },
  critMult: { label: "Crit Damage", pct: true },
  moveSpeedPct: { label: "Move Speed", pct: true },
  dashCdPct: { label: "Dash Cooldown", pct: true },
  armor: { label: "Armor", pct: true },
  lifesteal: { label: "Lifesteal", pct: true },
  healOnKill: { label: "Heal on Kill", flat: true },
  ashPct: { label: "Ash Gain", pct: true },
  pickupRadius: { label: "Pickup Radius", flat: true },
  projectiles: { label: "Projectiles", flat: true },
  pierce: { label: "Pierce", flat: true },
  bulletSpeedPct: { label: "Projectile Speed", pct: true },
  xpPct: { label: "XP Gain", pct: true },
};
