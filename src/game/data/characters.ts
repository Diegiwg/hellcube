import { ATTR_BASE, Attrs, CharacterDef, TraitDef } from "../types";

/** Playable Heels. Each one changes how the run plays, Brotato-style. */
export const CHARACTERS: CharacterDef[] = [
  {
    id: "heel",
    name: "The Heel",
    title: "Professional Bastard",
    blurb: "No gimmicks, no excuses. Just a gun, a grudge and a suspicious amount of luck.",
    passiveName: "Second Wind",
    passiveDesc: "Once per run, survive a killing blow with 25% HP. +8% damage, +10% Ash. Wields the Hell Nail: every 6th shot is a piercing Showstopper crit.",
    attrBonus: {},
    mods: { damagePct: 0.08, ashPct: 0.1 },
    weapon: "hellnail",
    special: "second_wind",
    difficulty: 1,
    palette: { body: 0x2a2228, armor: 0x8e1f2f, accent: 0xd9a441, glow: 0xffd24a, skin: 0xcdbfa6 },
    color: "#e02a2a",
  },
  {
    id: "butcher",
    name: "The Butcher",
    title: "Meat Is Back On The Menu",
    blurb: "Big, mean and perpetually hungry. Gets up close, turns things into paste, feels better afterwards.",
    passiveName: "Bloodthirst",
    passiveDesc: "Heal 2 HP per kill. +10% max HP, -6% move speed. Wields the Meat Grinder: pellets deal ×1.8 damage to enemies below 35% HP.",
    attrBonus: { might: 2, vitality: 1 },
    mods: { healOnKill: 2, maxHpPct: 0.1, moveSpeedPct: -0.06 },
    weapon: "meatgrinder",
    difficulty: 1,
    palette: { body: 0x3a2a22, armor: 0x7a1f1a, accent: 0xc9b79a, glow: 0xff6a3c, skin: 0xc9a88e },
    color: "#b8443f",
  },
  {
    id: "knife",
    name: "The Knife",
    title: "Too Fast To Die",
    blurb: "A twitchy little murder-machine. One clean hit and you are jam, so do not get hit.",
    passiveName: "Paper Cut",
    passiveDesc: "-35% dash cooldown, +15% move speed, +10% fire rate. -15% max HP. Wields the Barber's Whisk: for 0.85s after a dash, every shot is a guaranteed crit.",
    attrBonus: { agility: 3 },
    mods: { dashCdPct: -0.35, moveSpeedPct: 0.15, fireRatePct: 0.1, maxHpPct: -0.15 },
    weapon: "whisk",
    difficulty: 3,
    palette: { body: 0x1c2226, armor: 0x1f6f78, accent: 0xe8eef0, glow: 0x5ff5ff, skin: 0xd8c8b4 },
    color: "#2fb8c4",
  },
  {
    id: "preacher",
    name: "The Preacher",
    title: "The Sermon Is Over",
    blurb: "Swapped the good book for a floating hex-cube that hates everyone equally. Crits like a truck.",
    passiveName: "Wrath",
    passiveDesc: "+10% crit chance, +50% crit damage. Wields the Sermon: homing triple shot that Hexes enemies, making them take +22% damage from everything.",
    attrBonus: { guile: 2, might: 1 },
    mods: { critChance: 0.1, critMult: 0.5 },
    weapon: "sermon",
    difficulty: 2,
    palette: { body: 0x221a30, armor: 0x4a2a7a, accent: 0xe2b84a, glow: 0xc07bff, skin: 0xcdbfa6 },
    color: "#9a5cff",
  },
  {
    id: "sack",
    name: "The Sack",
    title: "Built Like A Brick Wall",
    blurb: "Mostly bricks, partly a person. Slow, enormous and annoyingly hard to kill.",
    passiveName: "Meat Shield",
    passiveDesc: "+30% max HP, +8% armor, -12% move speed. Wields Dead Weight: a piercing slug that staggers non-boss enemies for 0.55s.",
    attrBonus: { vitality: 3 },
    mods: { maxHpPct: 0.3, armor: 0.08, moveSpeedPct: -0.12 },
    weapon: "deadweight",
    difficulty: 1,
    palette: { body: 0x3a3026, armor: 0x6b5a3a, accent: 0x8fae5a, glow: 0xffb347, skin: 0xb59a7a },
    color: "#c2a24a",
  },
  {
    id: "gravedigger",
    name: "The Gravedigger",
    title: "You Break It, You Keep It",
    blurb: "Digs up what others left behind. A bit weak in a fight, but the Ash just keeps piling up.",
    passiveName: "Bone Collector",
    passiveDesc: "+50% Ash, +2.5 pickup radius, +10% fire rate, -10% damage. Wields the Bone Picker: +1% damage per 20 Ash carried (max +60%) and kills drop extra Ash.",
    attrBonus: { guile: 2, agility: 1 },
    mods: { ashPct: 0.5, pickupRadius: 2.5, fireRatePct: 0.1, damagePct: -0.1 },
    weapon: "bonepicker",
    difficulty: 2,
    palette: { body: 0x22201f, armor: 0x3d3a44, accent: 0xb8a46a, glow: 0x9dff6a, skin: 0xbfae92 },
    color: "#7fae5a",
  },
];

export function getCharacter(id: string): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

/** Traits picked during campaign character creation. Pick two. */
export const TRAITS: TraitDef[] = [
  {
    id: "glass",
    name: "Glass Cannon",
    desc: "+25% damage, -20% max HP.",
    mods: { damagePct: 0.25, maxHpPct: -0.2 },
  },
  {
    id: "jittery",
    name: "Jittery",
    desc: "+15% fire rate, -10% max HP.",
    mods: { fireRatePct: 0.15, maxHpPct: -0.1 },
  },
  {
    id: "leech",
    name: "Leech",
    desc: "+2% lifesteal, -10% max HP.",
    mods: { lifesteal: 0.02, maxHpPct: -0.1 },
  },
  {
    id: "gambler",
    name: "Gambler",
    desc: "+10% crit chance, -10% damage.",
    mods: { critChance: 0.1, damagePct: -0.1 },
  },
  {
    id: "miser",
    name: "Miser",
    desc: "+30% Ash, -10% damage.",
    mods: { ashPct: 0.3, damagePct: -0.1 },
  },
  {
    id: "thick",
    name: "Thick Hide",
    desc: "+6% armor, +10% max HP, -10% fire rate.",
    mods: { armor: 0.06, maxHpPct: 0.1, fireRatePct: -0.1 },
  },
  {
    id: "berserker",
    name: "Berserker",
    desc: "+15% damage, -6% armor.",
    mods: { damagePct: 0.15, armor: -0.06 },
  },
  {
    id: "rabbit",
    name: "Rabbit Heart",
    desc: "+12% move speed, -15% dash cooldown, -8% damage.",
    mods: { moveSpeedPct: 0.12, dashCdPct: -0.15, damagePct: -0.08 },
  },
  {
    id: "ascetic",
    name: "Ascetic",
    desc: "+1 to all attributes, -15% Ash.",
    mods: { attrsAll: 1, ashPct: -0.15 },
  },
  {
    id: "fortunate",
    name: "Fortune's Fool",
    desc: "+15% Ash, +5% crit chance, -5% move speed.",
    mods: { ashPct: 0.15, critChance: 0.05, moveSpeedPct: -0.05 },
  },
  {
    id: "giant",
    name: "Giant Blood",
    desc: "+15% max HP, +4% armor, -6% move speed.",
    mods: { maxHpPct: 0.15, armor: 0.04, moveSpeedPct: -0.06 },
  },
  {
    id: "sadist",
    name: "Sadist",
    desc: "+20% damage, heal 1 HP on kill, -15% max HP.",
    mods: { damagePct: 0.2, healOnKill: 1, maxHpPct: -0.15 },
  },
];

export function getTrait(id: string): TraitDef | undefined {
  return TRAITS.find((t) => t.id === id);
}

export function defaultBaseAttrs(roguelike = false): Attrs {
  if (roguelike) return { might: 7, vitality: 7, agility: 7, guile: 7 };
  return { might: ATTR_BASE, vitality: ATTR_BASE, agility: ATTR_BASE, guile: ATTR_BASE };
}

const NAME_PARTS_A = [
  "Gristle",
  "Marrow",
  "Cinder",
  "Bile",
  "Rot",
  "Gravy",
  "Pustule",
  "Gutter",
  "Brick",
  "Worm",
  "Slag",
  "Bone",
  "Ash",
  "Meat",
  "Rust",
  "Soot",
];
const NAME_PARTS_B = [
  "jaw",
  "gut",
  "tooth",
  "knuckle",
  "spleen",
  "bucket",
  "face",
  "fist",
  "lung",
  "shank",
  "block",
  "maw",
  "heel",
  "gristle",
  "bone",
];

export function randomCharacterName(rand: () => number): string {
  const a = NAME_PARTS_A[Math.floor(rand() * NAME_PARTS_A.length)];
  const b = NAME_PARTS_B[Math.floor(rand() * NAME_PARTS_B.length)];
  return a + b;
}
