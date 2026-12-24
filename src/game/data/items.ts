import { Rng } from "../../engine/rng";
import { rgb } from "../../engine/color";
import {
  Attr,
  ATTRS,
  ConsumableId,
  Inventory,
  Item,
  MOD_KEYS,
  MOD_LABELS,
  Mods,
  RARITIES,
  RARITY_INFO,
  Rarity,
  Slot,
  WeaponSpecial,
  WeaponSpec,
} from "../types";

interface WeaponBase {
  id: string;
  name: string;
  icon: string;
  blurb: string;
  /** Signature perk text for Heel weapons. */
  perk?: string;
  special?: WeaponSpecial;
  /** True for the six unique Heel weapons (loot for a Heel is always rolled from their own weapon). */
  signature?: boolean;
  spec: Omit<WeaponSpec, "archetype" | "perk" | "special">;
}

/** The six unique Heel weapons. Each one defines how its character wants to build. */
export const SIGNATURE_WEAPONS: Record<string, WeaponBase> = {
  hellnail: {
    id: "hellnail",
    name: "Hell Nail",
    icon: "hellnail",
    signature: true,
    special: "showstopper",
    perk: "Showstopper: every 6th shot deals ×2.6 damage, pierces +2 and is a guaranteed crit.",
    blurb: "The Heel's own nailgun. Every sixth nail is pure showmanship — and it hurts.",
    spec: {
      damage: 9.5,
      rate: 5.2,
      speed: 28,
      count: 1,
      spread: 0.03,
      pierce: 0,
      life: 1.15,
      size: 0.16,
      homing: 0,
      knockback: 0.35,
      heavy: false,
      color: rgb(0xffd76a),
    },
  },
  meatgrinder: {
    id: "meatgrinder",
    name: "Meat Grinder",
    icon: "meatgrinder",
    signature: true,
    special: "execute",
    perk: "Execute: pellets deal ×1.8 damage to enemies below 35% HP.",
    blurb: "A mouthful of rusted teeth. Gets up close, then turns dinner into dessert.",
    spec: {
      damage: 6.0,
      rate: 1.5,
      speed: 23,
      count: 7,
      spread: 0.62,
      pierce: 0,
      life: 0.4,
      size: 0.15,
      homing: 0,
      knockback: 0.25,
      heavy: false,
      color: rgb(0xff9a4a),
    },
  },
  whisk: {
    id: "whisk",
    name: "Barber's Whisk",
    icon: "whisk",
    signature: true,
    special: "dash_crit",
    perk: "Afterimage: for 0.85s after a dash, every shot is a guaranteed crit with +35% projectile speed.",
    blurb: "Too fast to see, too sharp to argue with. Dash first, ask questions never.",
    spec: {
      damage: 4.2,
      rate: 10.5,
      speed: 29,
      count: 1,
      spread: 0.075,
      pierce: 0,
      life: 0.95,
      size: 0.12,
      homing: 0,
      knockback: 0.15,
      heavy: false,
      color: rgb(0x7ff5ee),
    },
  },
  sermon: {
    id: "sermon",
    name: "Sermon",
    icon: "sermon",
    signature: true,
    special: "hex_mark",
    perk: "Hexed: enemies hit are marked for 2.5s and take +22% damage from every source.",
    blurb: "Three drifting hex-cubes that preach to the same congregation: whatever is in front of you.",
    spec: {
      damage: 9,
      rate: 3.0,
      speed: 17,
      count: 3,
      spread: 0.26,
      pierce: 0,
      life: 1.7,
      size: 0.17,
      homing: 5.0,
      knockback: 0.1,
      heavy: false,
      color: rgb(0xc77bff),
    },
  },
  deadweight: {
    id: "deadweight",
    name: "Dead Weight",
    icon: "deadweight",
    signature: true,
    special: "heavy_stun",
    perk: "Dead Weight: hits stagger non-boss enemies for 0.55s and knock them back harder.",
    blurb: "Not so much a gun as a cannonball with a grudge. Slow, loud, and deeply unfair.",
    spec: {
      damage: 46,
      rate: 1.35,
      speed: 30,
      count: 1,
      spread: 0.015,
      pierce: 2,
      life: 1.3,
      size: 0.3,
      homing: 0,
      knockback: 1.9,
      heavy: true,
      color: rgb(0xff5a3a),
    },
  },
  bonepicker: {
    id: "bonepicker",
    name: "Bone Picker",
    icon: "bonepicker",
    signature: true,
    special: "ash_power",
    perk: "Greedy: +1% damage per 20 Ash carried (max +60%). Kills drop +1 extra Ash cube.",
    blurb: "Every coin in your pocket makes it hit harder. The Gravedigger insists that is normal.",
    spec: {
      damage: 8.5,
      rate: 4.2,
      speed: 26,
      count: 1,
      spread: 0.05,
      pierce: 0,
      life: 1.0,
      size: 0.17,
      homing: 0,
      knockback: 0.3,
      heavy: false,
      color: rgb(0xb8ff5a),
    },
  },
};

export const WEAPON_BASES: Record<string, WeaponBase> = {
  nailgun: {
    id: "nailgun",
    name: "Nailgun",
    icon: "nailgun",
    blurb: "A reliable stream of red-hot nails. Does exactly what it says on the box.",
    spec: {
      damage: 10,
      rate: 5.0,
      speed: 27,
      count: 1,
      spread: 0.035,
      pierce: 0,
      life: 1.15,
      size: 0.16,
      homing: 0,
      knockback: 0.35,
      heavy: false,
      color: rgb(0xffd76a),
    },
  },
  scattergun: {
    id: "scattergun",
    name: "Scattergun",
    icon: "scattergun",
    blurb: "Six cubes of pure disagreement, delivered at close range.",
    spec: {
      damage: 5.5,
      rate: 1.55,
      speed: 24,
      count: 6,
      spread: 0.5,
      pierce: 0,
      life: 0.44,
      size: 0.14,
      homing: 0,
      knockback: 0.25,
      heavy: false,
      color: rgb(0xff9a4a),
    },
  },
  repeater: {
    id: "repeater",
    name: "Repeater",
    icon: "repeater",
    blurb: "BZZZT. BZZZT. BZZZT. Hold the trigger and let the cubes sort themselves out.",
    spec: {
      damage: 4.0,
      rate: 11,
      speed: 29,
      count: 1,
      spread: 0.075,
      pierce: 0,
      life: 0.95,
      size: 0.12,
      homing: 0,
      knockback: 0.15,
      heavy: false,
      color: rgb(0x7ff5ee),
    },
  },
  handcannon: {
    id: "handcannon",
    name: "Hand Cannon",
    icon: "handcannon",
    blurb: "Slow, loud and it punches straight through the first two idiots in line.",
    spec: {
      damage: 40,
      rate: 1.55,
      speed: 32,
      count: 1,
      spread: 0.012,
      pierce: 2,
      life: 1.25,
      size: 0.24,
      homing: 0,
      knockback: 1.4,
      heavy: true,
      color: rgb(0xff5a3a),
    },
  },
  hexorb: {
    id: "hexorb",
    name: "Hex Orb",
    icon: "hexorb",
    blurb: "Three cursed cubes that drift toward the nearest warm body and detonate its organs.",
    spec: {
      damage: 9,
      rate: 3.0,
      speed: 17,
      count: 3,
      spread: 0.26,
      pierce: 0,
      life: 1.7,
      size: 0.17,
      homing: 5.0,
      knockback: 0.1,
      heavy: false,
      color: rgb(0xc77bff),
    },
  },
};

interface GearBase {
  id: string;
  name: string;
  slot: "armor" | "trinket";
  icon: string;
  blurb: string;
  mods: Mods;
}

export const GEAR_BASES: GearBase[] = [
  {
    id: "plate",
    name: "Iron Plate",
    slot: "armor",
    icon: "plate",
    blurb: "Dented, rusted, and still better than skin.",
    mods: { armor: 0.05, attrs: { vitality: 1 }, maxHpPct: 0.08 },
  },
  {
    id: "leather",
    name: "Flayed Leather",
    slot: "armor",
    icon: "leather",
    blurb: "Still warm. Still flexible. Best not to ask.",
    mods: { attrs: { agility: 1 }, moveSpeedPct: 0.06, dashCdPct: -0.08 },
  },
  {
    id: "harness",
    name: "Hook Harness",
    slot: "armor",
    icon: "harness",
    blurb: "A frame of meat hooks that turns every swing into a statement.",
    mods: { armor: 0.03, attrs: { might: 2 }, damagePct: 0.05 },
  },
  {
    id: "rags",
    name: "Blood Rags",
    slot: "armor",
    icon: "rags",
    blurb: "They soak up blood so you do not have to. Mostly.",
    mods: { maxHpPct: 0.06, lifesteal: 0.015, attrs: { guile: 1 } },
  },
  {
    id: "sigil",
    name: "Brass Sigil",
    slot: "trinket",
    icon: "sigil",
    blurb: "A dead cult's paperweight. Makes your hands feel heavier and your hits feel harder.",
    mods: { attrs: { might: 2 }, damagePct: 0.06 },
  },
  {
    id: "fang",
    name: "Wolf Fang",
    slot: "trinket",
    icon: "fang",
    blurb: "Pried from something that bit off more than it could chew.",
    mods: { attrs: { guile: 1 }, critChance: 0.04, critMult: 0.15 },
  },
  {
    id: "coin",
    name: "Dead Man's Coin",
    slot: "trinket",
    icon: "coin",
    blurb: "Heads you loot, tails you loot harder.",
    mods: { ashPct: 0.25, pickupRadius: 1.5, attrs: { guile: 1 } },
  },
  {
    id: "heart",
    name: "Pickled Heart",
    slot: "trinket",
    icon: "heart",
    blurb: "It still beats when you get close to dying. Rude little thing.",
    mods: { attrs: { vitality: 2 }, maxHpPct: 0.08, lifesteal: 0.01 },
  },
  {
    id: "feather",
    name: "Ash Feather",
    slot: "trinket",
    icon: "feather",
    blurb: "From a bird that flew too close to the furnace.",
    mods: { attrs: { agility: 2 }, moveSpeedPct: 0.07, dashCdPct: -0.08 },
  },
  {
    id: "die",
    name: "Loaded Die",
    slot: "trinket",
    icon: "die",
    blurb: "It only rolls sixes. The pit boss is too dead to complain.",
    mods: { critChance: 0.06, critMult: 0.25, damagePct: 0.04 },
  },
];

export interface ConsumableDef {
  id: ConsumableId;
  name: string;
  icon: string;
  desc: string;
  color: string;
  baseBuy: number;
  baseSell: number;
}

export const CONSUMABLE_DEFS: Record<ConsumableId, ConsumableDef> = {
  blood_flask: {
    id: "blood_flask",
    name: "Blood Flask",
    icon: "blood_flask",
    desc: "Restores 35% of max HP. Quick-use in combat with Q / B.",
    color: "#ff4d6a",
    baseBuy: 28,
    baseSell: 12,
  },
  hellfire_flask: {
    id: "hellfire_flask",
    name: "Hellfire Flask",
    icon: "hellfire_flask",
    desc: "Scorches every enemy in the arena and burns all enemy bullets away. Quick-use with F / LB.",
    color: "#ff9a2a",
    baseBuy: 42,
    baseSell: 18,
  },
};

// Signature weapons live in the same registry as the legacy base weapons.
Object.assign(WEAPON_BASES, SIGNATURE_WEAPONS);

// ---------------------------------------------------------------------------
// Mod helpers
// ---------------------------------------------------------------------------

export function addMods(target: Mods, src: Mods | undefined): void {
  if (!src) return;
  for (const k of MOD_KEYS) {
    const v = src[k];
    if (typeof v === "number") {
      (target[k] as number) = ((target[k] as number) ?? 0) + v;
    }
  }
  if (src.attrs) {
    target.attrs = target.attrs ?? {};
    for (const a of ATTRS) {
      const v = src.attrs[a];
      if (typeof v === "number") target.attrs[a] = (target.attrs[a] ?? 0) + v;
    }
  }
}

export function scaleMods(mods: Mods, factor: number): Mods {
  const out: Mods = {};
  for (const k of MOD_KEYS) {
    const v = mods[k];
    if (typeof v === "number" && k !== "projectiles" && k !== "pierce" && k !== "attrsAll" && k !== "healOnKill" && k !== "maxHpFlat") {
      (out[k] as number) = v * factor;
    } else if (typeof v === "number") {
      (out[k] as number) = v;
    }
  }
  if (mods.attrs) {
    out.attrs = {};
    for (const a of ATTRS) {
      if (typeof mods.attrs[a] === "number") out.attrs[a] = mods.attrs[a];
    }
  }
  return out;
}

export function formatMods(mods: Mods): string[] {
  const lines: string[] = [];
  if (mods.attrsAll) {
    lines.push(`${mods.attrsAll > 0 ? "+" : ""}${mods.attrsAll} All Attributes`);
  }
  if (mods.attrs) {
    for (const a of ATTRS) {
      const v = mods.attrs[a];
      if (v) lines.push(`${v > 0 ? "+" : ""}${v} ${a[0].toUpperCase() + a.slice(1)}`);
    }
  }
  for (const k of MOD_KEYS) {
    if (k === "attrsAll") continue;
    const v = mods[k];
    if (typeof v !== "number" || Math.abs(v) < 1e-9) continue;
    const info = MOD_LABELS[k];
    if (!info) continue;
    let val: string;
    if (info.pct) {
      const pct = Math.round(v * 100);
      val = `${pct > 0 ? "+" : ""}${pct}%`;
    } else {
      const rounded = Math.round(v * 10) / 10;
      val = `${rounded > 0 ? "+" : ""}${rounded}`;
    }
    lines.push(`${val} ${info.label}`);
  }
  return lines;
}

export function itemStatLines(item: Item): string[] {
  const lines: string[] = [];
  if (item.weapon) {
    const w = item.weapon;
    lines.push(`DMG ${Math.round(w.damage)} · ${w.rate.toFixed(1)}/s · ${w.count} shot${w.count > 1 ? "s" : ""}`);
    const tags: string[] = [];
    if (w.pierce > 0) tags.push(`Pierce ${w.pierce}`);
    if (w.homing > 0) tags.push("Homing");
    if (w.heavy) tags.push("Heavy");
    if (w.count > 1 && w.spread > 0.2) tags.push("Spread");
    if (tags.length) lines.push(tags.join(" · "));
    if (w.perk) lines.push(w.perk);
  }
  lines.push(...formatMods(item.mods));
  return lines;
}

// ---------------------------------------------------------------------------
// Item generation
// ---------------------------------------------------------------------------

const WEAPON_IDS = Object.keys(WEAPON_BASES);
const ARMOR_IDS = GEAR_BASES.filter((g) => g.slot === "armor").map((g) => g.id);
const TRINKET_IDS = GEAR_BASES.filter((g) => g.slot === "trinket").map((g) => g.id);

const RARITY_RANK: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, cursed: 4 };

interface AffixDef {
  id: string;
  minRank: number;
  weaponOnly?: boolean;
  weight: number;
  roll: (rng: Rng) => Mods;
}

const AFFIXES: AffixDef[] = [
  { id: "str", minRank: 0, weight: 10, roll: (r) => ({ attrs: { might: r.int(1, 2) } }) },
  { id: "vit", minRank: 0, weight: 10, roll: (r) => ({ attrs: { vitality: r.int(1, 2) } }) },
  { id: "agi", minRank: 0, weight: 10, roll: (r) => ({ attrs: { agility: r.int(1, 2) } }) },
  { id: "gui", minRank: 0, weight: 10, roll: (r) => ({ attrs: { guile: r.int(1, 2) } }) },
  { id: "dmg", minRank: 0, weight: 12, roll: (r) => ({ damagePct: Math.round(r.range(0.06, 0.12) * 100) / 100 }) },
  { id: "rate", minRank: 0, weight: 10, roll: (r) => ({ fireRatePct: Math.round(r.range(0.06, 0.12) * 100) / 100 }) },
  { id: "crit", minRank: 0, weight: 10, roll: (r) => ({ critChance: Math.round(r.range(0.03, 0.06) * 100) / 100 }) },
  { id: "critdmg", minRank: 0, weight: 9, roll: (r) => ({ critMult: Math.round(r.range(0.15, 0.35) * 100) / 100 }) },
  { id: "speed", minRank: 0, weight: 9, roll: (r) => ({ moveSpeedPct: Math.round(r.range(0.04, 0.08) * 100) / 100 }) },
  { id: "dash", minRank: 0, weight: 8, roll: (r) => ({ dashCdPct: -Math.round(r.range(0.05, 0.1) * 100) / 100 }) },
  { id: "armor", minRank: 0, weight: 8, roll: (r) => ({ armor: Math.round(r.range(0.02, 0.04) * 100) / 100 }) },
  { id: "leech", minRank: 1, weight: 5, roll: (r) => ({ lifesteal: Math.round(r.range(0.008, 0.018) * 1000) / 1000 }) },
  { id: "ash", minRank: 0, weight: 8, roll: (r) => ({ ashPct: Math.round(r.range(0.1, 0.25) * 100) / 100 }) },
  { id: "magnet", minRank: 0, weight: 6, roll: (r) => ({ pickupRadius: Math.round(r.range(1.0, 2.5) * 10) / 10 }) },
  { id: "hp", minRank: 0, weight: 10, roll: (r) => ({ maxHpPct: Math.round(r.range(0.06, 0.12) * 100) / 100 }) },
  { id: "xp", minRank: 0, weight: 5, roll: (r) => ({ xpPct: Math.round(r.range(0.08, 0.15) * 100) / 100 }) },
  { id: "bspeed", minRank: 0, weight: 5, roll: (r) => ({ bulletSpeedPct: Math.round(r.range(0.1, 0.2) * 100) / 100 }) },
  { id: "proj", minRank: 2, weaponOnly: true, weight: 1.6, roll: () => ({ projectiles: 1 }) },
  { id: "pierce", minRank: 2, weaponOnly: true, weight: 2.6, roll: () => ({ pierce: 1 }) },
];

const NEGATIVE_AFFIXES: { id: string; weight: number; roll: (rng: Rng) => Mods }[] = [
  { id: "nhp", weight: 10, roll: (r) => ({ maxHpPct: -Math.round(r.range(0.1, 0.16) * 100) / 100 }) },
  { id: "nspeed", weight: 8, roll: (r) => ({ moveSpeedPct: -Math.round(r.range(0.05, 0.09) * 100) / 100 }) },
  { id: "nrate", weight: 8, roll: (r) => ({ fireRatePct: -Math.round(r.range(0.06, 0.1) * 100) / 100 }) },
  { id: "narmor", weight: 7, roll: (r) => ({ armor: -Math.round(r.range(0.04, 0.07) * 100) / 100 }) },
  { id: "ndmg", weight: 8, roll: (r) => ({ damagePct: -Math.round(r.range(0.06, 0.1) * 100) / 100 }) },
  { id: "nash", weight: 6, roll: (r) => ({ ashPct: -Math.round(r.range(0.15, 0.25) * 100) / 100 }) },
];

export function rollRarity(rng: Rng, ilvl: number, boost = 0): Rarity {
  const d = Math.min(Math.max(ilvl, 1), 24);
  const table: [Rarity, number][] = [
    ["common", Math.max(5, 46 - d * 2.4)],
    ["uncommon", 30 + d * 0.3],
    ["rare", 11 + d * 1.6 + boost * 11],
    ["epic", 2 + d * 0.9 + boost * 7],
    ["cursed", d >= 3 || boost > 0 ? 1 + d * 0.6 + boost * 5 : 0],
  ];
  return rng.weighted(table);
}

export function itemValue(slot: Slot, rarity: Rarity, ilvl: number): number {
  const base = (slot === "weapon" ? 26 : 22) + ilvl * (slot === "weapon" ? 6 : 5);
  return Math.max(5, Math.round(base * RARITY_INFO[rarity].value));
}

export function sellPrice(item: Item): number {
  return Math.max(1, Math.floor(item.value * 0.6));
}

export function buyPrice(item: Item): number {
  return Math.max(1, Math.round(item.value * 1.5));
}

export function consumableBuyPrice(id: ConsumableId, ilvl: number): number {
  const def = CONSUMABLE_DEFS[id];
  return Math.round(def.baseBuy + ilvl * (id === "blood_flask" ? 2 : 3));
}

export function consumableSellPrice(id: ConsumableId): number {
  return CONSUMABLE_DEFS[id].baseSell;
}

function pickAffixes(rng: Rng, count: number, rank: number, slot: Slot, taken: Set<string>): Mods {
  const mods: Mods = {};
  const pool = AFFIXES.filter((a) => a.minRank <= rank && (!a.weaponOnly || slot === "weapon") && !taken.has(a.id));
  for (let i = 0; i < count && pool.length > 0; i++) {
    const a = rng.weighted(pool.map((p) => [p, p.weight] as const));
    taken.add(a.id);
    addMods(mods, a.roll(rng));
    pool.splice(pool.indexOf(a), 1);
  }
  return mods;
}

function pickNegative(rng: Rng): Mods {
  const neg = rng.weighted(NEGATIVE_AFFIXES.map((n) => [n, n.weight] as const));
  return neg.roll(rng);
}

let uidCounter = 0;

/** Builds a concrete item from a specific base template. */
export function makeItem(
  rng: Rng,
  baseId: string,
  ilvl: number,
  rarity: Rarity,
  opts: { uid?: string } = {},
): Item {
  ilvl = Math.max(1, Math.round(ilvl));
  const info = RARITY_INFO[rarity];
  const rank = RARITY_RANK[rarity];
  const weaponBase = WEAPON_BASES[baseId];
  const gearBase = GEAR_BASES.find((g) => g.id === baseId);
  const slot: Slot = weaponBase ? "weapon" : gearBase ? gearBase.slot : "trinket";
  const baseName = weaponBase ? weaponBase.name : gearBase ? gearBase.name : "Mystery Cube";
  const icon = weaponBase ? weaponBase.icon : gearBase ? gearBase.icon : "cube";
  const blurb = weaponBase ? weaponBase.blurb : gearBase ? gearBase.blurb : "";
  const taken = new Set<string>();
  const mods: Mods = {};
  let weapon: WeaponSpec | undefined;

  if (weaponBase) {
    const s = weaponBase.spec;
    weapon = {
      archetype: weaponBase.id,
      perk: weaponBase.perk,
      special: weaponBase.special,
      damage: s.damage * (1 + 0.105 * (ilvl - 1)) * info.power,
      rate: s.rate,
      speed: s.speed,
      count: s.count,
      spread: s.spread,
      pierce: s.pierce,
      life: s.life,
      size: s.size,
      homing: s.homing,
      knockback: s.knockback,
      heavy: s.heavy,
      color: s.color,
    };
  } else if (gearBase) {
    // Gear mods grow slowly with item level, except flat attributes.
    const factor = 1 + 0.03 * (ilvl - 1);
    const scaled = scaleMods(gearBase.mods, factor);
    // Keep attribute values unscaled.
    if (gearBase.mods.attrs) scaled.attrs = { ...gearBase.mods.attrs };
    addMods(mods, scaled);
  }

  addMods(mods, pickAffixes(rng, info.affixes, rank, slot, taken));
  if (rarity === "cursed") addMods(mods, pickNegative(rng));

  const prefix = rng.pick(info.prefixes);
  const name = prefix ? `${prefix} ${baseName}` : baseName;
  uidCounter++;
  return {
    uid: opts.uid ?? `it_${Date.now().toString(36)}_${uidCounter.toString(36)}_${Math.floor(rng.next() * 1e6).toString(36)}`,
    defId: baseId,
    baseName,
    name,
    slot,
    rarity,
    ilvl,
    icon,
    weapon,
    mods,
    blurb,
    value: itemValue(slot, rarity, ilvl),
  };
}

export interface GenerateOpts {
  slot?: Slot;
  rarity?: Rarity;
  baseId?: string;
  /** Extra chance to roll rarer items (0..1+). */
  rarityBoost?: number;
  /** When set, weapon loot is always rolled from this archetype (the Heel's signature weapon). */
  weaponId?: string;
}

/** Rolls a random item appropriate for the given item level. */
export function generateItem(rng: Rng, ilvl: number, opts: GenerateOpts = {}): Item {
  const slot: Slot = opts.slot ?? rng.weighted<Slot>([["weapon", 0.4], ["armor", 0.3], ["trinket", 0.3]]);
  let baseId = opts.baseId;
  if (!baseId) {
    if (slot === "weapon") baseId = opts.weaponId && WEAPON_BASES[opts.weaponId] ? opts.weaponId : rng.pick(WEAPON_IDS);
    else if (slot === "armor") baseId = rng.pick(ARMOR_IDS);
    else baseId = rng.pick(TRINKET_IDS);
  }
  const rarity = opts.rarity ?? rollRarity(rng, ilvl, opts.rarityBoost ?? 0);
  return makeItem(rng, baseId, ilvl, rarity);
}

/**
 * Reward choices. Usually one weapon (the Heel's own signature), one armor and one trinket; sometimes
 * two of the same slot are offered so the pick is about build direction instead of just slot.
 */
export function generateRewardChoices(
  rng: Rng,
  ilvl: number,
  opts: { rarityBoost?: number; count?: number; weaponId?: string; duplicateChance?: number } = {},
): Item[] {
  const count = opts.count ?? 3;
  const slots: Slot[] = rng.shuffle<Slot>(["weapon", "armor", "trinket"]);
  if (count >= 3 && rng.chance(opts.duplicateChance ?? 0.32)) {
    const dup = rng.int(0, slots.length - 2);
    slots[slots.length - 1] = slots[dup];
  }
  const out: Item[] = [];
  for (let i = 0; i < count; i++) {
    const slot = i < slots.length ? slots[i] : undefined;
    out.push(generateItem(rng, ilvl, { slot, rarityBoost: opts.rarityBoost ?? 0, weaponId: opts.weaponId }));
  }
  return out;
}

export function starterWeapon(charId: string, weaponId: string): Item {
  // Deterministic uid for the starter weapon of a campaign.
  return makeItem(new Rng(1337), weaponId, 1, "common", { uid: `starter_${charId}_${weaponId}` });
}

export function emptyInventory(): Inventory {
  return { items: [], consumables: { blood_flask: 1, hellfire_flask: 0 } };
}

export function cloneInventory(inv: Inventory): Inventory {
  return {
    items: inv.items.map((it) => ({ ...it, mods: { ...it.mods, attrs: it.mods.attrs ? { ...it.mods.attrs } : undefined }, weapon: it.weapon ? { ...it.weapon } : undefined })),
    consumables: { ...inv.consumables },
  };
}

export function cloneItem(item: Item): Item {
  return { ...item, mods: { ...item.mods, attrs: item.mods.attrs ? { ...item.mods.attrs } : undefined }, weapon: item.weapon ? { ...item.weapon } : undefined };
}

export function rarityColor(rarity: Rarity): string {
  return RARITY_INFO[rarity].color;
}

export function rarityRank(rarity: Rarity): number {
  return RARITIES.indexOf(rarity);
}

export { ATTRS };
export type { Attr };
