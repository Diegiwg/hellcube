import { Attrs, BuildStats, Equipment, Item, MAX_LEVEL, Mods, ATTRS } from "./types";
import { getCharacter, getTrait } from "./data/characters";
import { addMods } from "./data/items";
import { clamp } from "../engine/math";

export interface BuildInput {
  characterId: string;
  traits: string[];
  baseAttrs: Attrs;
  level: number;
  equipment: Equipment;
  /** Roguelike only: items stacked permanently onto the Heel during the run. */
  relics?: Item[];
}

export function collectMods(input: Pick<BuildInput, "characterId" | "traits" | "equipment" | "relics">): Mods {
  const mods: Mods = {};
  const ch = getCharacter(input.characterId);
  addMods(mods, ch.mods);
  for (const tid of input.traits) {
    const t = getTrait(tid);
    if (t) addMods(mods, t.mods);
  }
  for (const slot of ["weapon", "armor", "trinket"] as const) {
    const it = input.equipment[slot];
    if (it) addMods(mods, it.mods);
  }
  if (input.relics) {
    for (const it of input.relics) addMods(mods, it.mods);
  }
  return mods;
}

/** Derived character stats from character + traits + attributes + equipment. */
export function computeStats(input: BuildInput): BuildStats {
  const ch = getCharacter(input.characterId);
  const mods = collectMods(input);
  const attrs: Attrs = { might: 0, vitality: 0, agility: 0, guile: 0 };
  for (const a of ATTRS) {
    attrs[a] =
      (input.baseAttrs[a] ?? 0) +
      (ch.attrBonus[a] ?? 0) +
      (mods.attrs?.[a] ?? 0) +
      (mods.attrsAll ?? 0);
    attrs[a] = Math.max(1, attrs[a]);
  }
  const level = clamp(input.level, 1, MAX_LEVEL);
  const maxHp = Math.max(
    20,
    Math.round((70 + 14 * attrs.vitality + 6 * (level - 1)) * (1 + (mods.maxHpPct ?? 0)) + (mods.maxHpFlat ?? 0)),
  );
  const damageMult = Math.max(0.1, (1 + 0.06 * (attrs.might - 5)) * (1 + (mods.damagePct ?? 0)));
  const fireRateMult = clamp(1 + (mods.fireRatePct ?? 0), 0.25, 4);
  const critChance = clamp(0.05 + 0.015 * (attrs.guile - 5) + (mods.critChance ?? 0), 0, 0.85);
  const critMult = Math.max(1.2, 1.5 + (mods.critMult ?? 0));
  const moveSpeed = clamp(6.2 * (1 + 0.025 * (attrs.agility - 5)) * (1 + (mods.moveSpeedPct ?? 0)), 2.2, 14);
  const dashCd = clamp(1.25 * (1 - 0.035 * (attrs.agility - 5)) * (1 + (mods.dashCdPct ?? 0)), 0.3, 3.5);
  const armor = clamp(mods.armor ?? 0, -0.5, 0.65);
  const ashMult = Math.max(0.1, (1 + 0.025 * (attrs.guile - 5)) * (1 + (mods.ashPct ?? 0)));
  const pickupRadius = Math.max(0.5, 1.8 + (mods.pickupRadius ?? 0));
  const extraProjectiles = Math.max(0, Math.round(mods.projectiles ?? 0));
  const extraPierce = Math.max(0, Math.round(mods.pierce ?? 0));
  const bulletSpeedMult = clamp(1 + (mods.bulletSpeedPct ?? 0), 0.5, 2.5);
  const xpMult = Math.max(0.1, 1 + (mods.xpPct ?? 0));
  return {
    attrs,
    maxHp,
    damageMult,
    fireRateMult,
    critChance,
    critMult,
    moveSpeed,
    dashCd,
    armor,
    lifesteal: Math.max(0, mods.lifesteal ?? 0),
    healOnKill: Math.max(0, mods.healOnKill ?? 0),
    ashMult,
    pickupRadius,
    extraProjectiles,
    extraPierce,
    bulletSpeedMult,
    xpMult,
    special: ch.special ?? null,
  };
}

export function xpToNext(level: number): number {
  return Math.round(36 + 30 * Math.pow(Math.max(1, level), 1.32));
}

export function totalAttr(attrs: Attrs, key: keyof Attrs): number {
  return attrs[key] ?? 0;
}
