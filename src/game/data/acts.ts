import { Rng } from "../../engine/rng";
import { RGB } from "../../engine/color";
import { NodeType } from "../types";

export type EnemyKind = "grunt" | "spitter" | "brute" | "wisp" | "boss";
export type EliteMod = "frenzied" | "armored" | "volatile" | "giant";
export type BossPattern = "ring" | "fan" | "spiral" | "gaps" | "charge" | "summon" | "cleave" | "devour" | "mirror";
export type RoomModifierId = "frenzy" | "ember_rain" | "swarm" | "glass" | "tax";

export interface EnemyBase {
  kind: Exclude<EnemyKind, "boss">;
  name: string;
  hp: number;
  speed: number;
  radius: number;
  dmg: number;
  xp: number;
  ashMin: number;
  ashMax: number;
  heartChance: number;
  cost: number;
}

export const ENEMY_BASE: Record<Exclude<EnemyKind, "boss">, EnemyBase> = {
  grunt: { kind: "grunt", name: "Pit Grunt", hp: 26, speed: 2.75, radius: 0.42, dmg: 8, xp: 5, ashMin: 1, ashMax: 2, heartChance: 0.05, cost: 1 },
  spitter: { kind: "spitter", name: "Bile Spitter", hp: 22, speed: 1.95, radius: 0.4, dmg: 7, xp: 6, ashMin: 1, ashMax: 2, heartChance: 0.05, cost: 1.4 },
  brute: { kind: "brute", name: "Meat Brute", hp: 105, speed: 1.75, radius: 0.72, dmg: 14, xp: 16, ashMin: 3, ashMax: 5, heartChance: 0.22, cost: 3.2 },
  wisp: { kind: "wisp", name: "Hex Wisp", hp: 18, speed: 3.15, radius: 0.36, dmg: 6, xp: 6, ashMin: 1, ashMax: 2, heartChance: 0.05, cost: 1.5 },
};

export const ELITE_MODS: Record<EliteMod, { name: string; desc: string; color: string }> = {
  frenzied: { name: "Frenzied", desc: "Moves and attacks much faster.", color: "#ff7a3a" },
  armored: { name: "Armored", desc: "Takes 30% less damage.", color: "#8fb4ff" },
  volatile: { name: "Volatile", desc: "Explodes into a ring of bullets on death.", color: "#ffd24a" },
  giant: { name: "Giant", desc: "Bigger, tougher and hits harder.", color: "#b06aff" },
};

export interface BossDef {
  id: string;
  name: string;
  title: string;
  hp: number;
  dmg: number;
  bulletDmg: number;
  speed: number;
  radius: number;
  rotation: BossPattern[];
  addsPhase2: Exclude<EnemyKind, "boss">[];
  addsPhase3: Exclude<EnemyKind, "boss">[];
  palette: { body: number; armor: number; accent: number; glow: number; bone: number };
}

export interface ActDef {
  id: number;
  name: string;
  tagline: string;
  intro: string;
  palette: {
    bgTop: RGB;
    bgBottom: RGB;
    glow: RGB;
    abyss: number;
    floorA: number;
    floorB: number;
    floorC: number;
    seam: number;
    wallA: number;
    wallB: number;
    wallTop: number;
    trim: number;
    torch: number;
  };
  accent: RGB;
  accentHex: string;
  tints: { grunt: number; spitter: number; brute: number; wisp: number };
  ambient: "embers" | "spores" | "shards";
  boss: BossDef;
}

export const ACTS: ActDef[] = [
  {
    id: 1,
    name: "THE BONE YARD",
    tagline: "Where good dogs go to rot.",
    intro: "The first circle smells of wet rust and old meat. Something is already chewing.",
    palette: {
      bgTop: [0.04, 0.016, 0.022],
      bgBottom: [0.2, 0.045, 0.03],
      glow: [1.0, 0.32, 0.1],
      abyss: 0x9a2a12,
      floorA: 0x45343d,
      floorB: 0x4f3b45,
      floorC: 0x392a33,
      seam: 0x170f14,
      wallA: 0x543e49,
      wallB: 0x44313b,
      wallTop: 0x6b505c,
      trim: 0x9c6e42,
      torch: 0xff8a2a,
    },
    accent: [1.0, 0.42, 0.2],
    accentHex: "#ff6a3c",
    tints: { grunt: 0xb8443f, spitter: 0x7ea23a, brute: 0x6a4a3a, wisp: 0xc45aff },
    ambient: "embers",
    boss: {
      id: "butcher",
      name: "THE BUTCHER",
      title: "Warden of the Bone Yard",
      hp: 2300,
      dmg: 22,
      bulletDmg: 9,
      speed: 1.55,
      radius: 1.2,
      rotation: ["ring", "fan", "charge", "cleave", "fan"],
      addsPhase2: ["grunt", "grunt"],
      addsPhase3: ["grunt", "grunt", "spitter"],
      palette: { body: 0x7a1f1f, armor: 0x342828, accent: 0xc9b79a, glow: 0xff6a2a, bone: 0xd9cdb4 },
    },
  },
  {
    id: 2,
    name: "THE GILDED MAW",
    tagline: "Everything here wants to eat you. Some of it will.",
    intro: "The second circle is a stomach. You are inside it now. Try to be difficult to digest.",
    palette: {
      bgTop: [0.012, 0.03, 0.028],
      bgBottom: [0.035, 0.14, 0.08],
      glow: [0.45, 1.0, 0.3],
      abyss: 0x247a3a,
      floorA: 0x2d4540,
      floorB: 0x37544c,
      floorC: 0x243833,
      seam: 0x0e1816,
      wallA: 0x3e594a,
      wallB: 0x30483c,
      wallTop: 0x557662,
      trim: 0xac9a3c,
      torch: 0xb4ff5a,
    },
    accent: [0.55, 1.0, 0.3],
    accentHex: "#8dff4a",
    tints: { grunt: 0x7aa53c, spitter: 0x3aa58a, brute: 0x5a5a2e, wisp: 0x4ad8ff },
    ambient: "spores",
    boss: {
      id: "glutton",
      name: "THE GLUTTON",
      title: "The Maw That Ate Itself",
      hp: 4700,
      dmg: 28,
      bulletDmg: 11,
      speed: 1.45,
      radius: 1.25,
      rotation: ["spiral", "gaps", "devour", "fan", "summon"],
      addsPhase2: ["spitter", "spitter"],
      addsPhase3: ["wisp", "wisp"],
      palette: { body: 0x3f6a2a, armor: 0x40341c, accent: 0xc9b34a, glow: 0xa6ff3a, bone: 0xd6cfa8 },
    },
  },
  {
    id: 3,
    name: "THE THRONE OF CUBES",
    tagline: "Kneel before the final block.",
    intro: "The last circle is silent. Every cube here was once somebody. The Crowned One is waiting.",
    palette: {
      bgTop: [0.022, 0.012, 0.045],
      bgBottom: [0.11, 0.035, 0.17],
      glow: [0.85, 0.25, 1.0],
      abyss: 0x5a2490,
      floorA: 0x352c50,
      floorB: 0x403563,
      floorC: 0x2a2142,
      seam: 0x100c1c,
      wallA: 0x46396c,
      wallB: 0x372c58,
      wallTop: 0x635090,
      trim: 0xba9440,
      torch: 0xff5ae0,
    },
    accent: [1.0, 0.32, 0.85],
    accentHex: "#ff4ad8",
    tints: { grunt: 0x7a4ab8, spitter: 0x4a7ad0, brute: 0x4a3a6a, wisp: 0xff4ad8 },
    ambient: "shards",
    boss: {
      id: "crowned",
      name: "THE CROWNED",
      title: "The Last Block",
      hp: 8200,
      dmg: 34,
      bulletDmg: 13,
      speed: 1.6,
      radius: 1.3,
      rotation: ["spiral", "gaps", "mirror", "charge", "fan"],
      addsPhase2: ["wisp", "wisp"],
      addsPhase3: ["grunt", "grunt", "wisp"],
      palette: { body: 0x2e2348, armor: 0x1c1828, accent: 0xf2c84a, glow: 0xff3ad0, bone: 0xe8dfc8 },
    },
  },
];

export function getAct(act: number): ActDef {
  return ACTS[Math.min(ACTS.length, Math.max(1, act)) - 1];
}

export const FINAL_ACT = ACTS.length;

/** Enemy stat scaling per act, depth (1..8) and campaign Torment. */
export function scaleFor(act: number, depth: number, torment = 0): { hp: number; dmg: number } {
  return {
    hp: (1 + 0.7 * (act - 1) + 0.085 * (depth - 1)) * (1 + 0.16 * torment),
    dmg: (1 + 0.42 * (act - 1) + 0.055 * (depth - 1)) * (1 + 0.12 * torment),
  };
}

export function itemLevelFor(act: number, depth: number): number {
  return (act - 1) * 8 + depth;
}

// ---------------------------------------------------------------------------
// Room modifiers: optional twists applied to battle / elite rooms.
// ---------------------------------------------------------------------------

export interface RoomModifierDef {
  id: RoomModifierId;
  name: string;
  desc: string;
  color: string;
}

export const ROOM_MODIFIERS: Record<RoomModifierId, RoomModifierDef> = {
  frenzy: { id: "frenzy", name: "BLOOD FRENZY", desc: "Enemies move and attack 20% faster.", color: "#ff6a3c" },
  ember_rain: { id: "ember_rain", name: "EMBER RAIN", desc: "Burning cubes rain from above. Keep moving.", color: "#ffb347" },
  swarm: { id: "swarm", name: "SWARM", desc: "Far more enemies, but each one is frailer.", color: "#ffd24a" },
  glass: { id: "glass", name: "GLASS BODIES", desc: "Enemies have 25% less HP but hit 25% harder.", color: "#8fd8ff" },
  tax: { id: "tax", name: "BLOOD TAX", desc: "Hearts heal half as much. Enemies drop far more Ash.", color: "#c77bff" },
};

export const ROOM_MODIFIER_LIST: RoomModifierId[] = ["frenzy", "ember_rain", "swarm", "glass", "tax"];

export function rollRoomModifier(rng: Rng, depth: number, nodeType: NodeType, torment = 0): RoomModifierId | null {
  if (nodeType !== "battle" && nodeType !== "elite") return null;
  if (depth <= 1) return null;
  // Torment rules: higher Torment makes room modifiers more likely; Torment 4+ always rolls one.
  const chance = (nodeType === "elite" ? 0.55 : 0.3 + Math.min(0.2, depth * 0.02)) + Math.min(0.35, torment * 0.07);
  if (torment >= 4 || rng.chance(chance)) return rng.pick(ROOM_MODIFIER_LIST);
  return null;
}

// ---------------------------------------------------------------------------
// Encounter generation
// ---------------------------------------------------------------------------

export interface SpawnDef {
  kind: EnemyKind;
  elite?: boolean;
  mod?: EliteMod;
}

export interface WaveDef {
  spawns: SpawnDef[];
}

export function unlockedKinds(act: number, depth: number): Exclude<EnemyKind, "boss">[] {
  const kinds: Exclude<EnemyKind, "boss">[] = ["grunt"];
  if (depth >= 2 || act >= 2) kinds.push("spitter");
  if (depth >= 3 || act >= 2) kinds.push("brute");
  if ((act >= 2 && depth >= 3) || act >= 3 || (act === 1 && depth >= 5)) kinds.push("wisp");
  return kinds;
}

const ELITE_MOD_LIST: EliteMod[] = ["frenzied", "armored", "volatile", "giant"];

/** Survival encounters: how long the player must hold out (seconds) in a battle / elite room. */
export function survivalDuration(act: number, depth: number, nodeType: NodeType): number {
  const base = 55 + depth * 6 + (act - 1) * 10; // 61s (act 1, depth 1) … 123s (act 3, depth 8)
  return Math.round(nodeType === "elite" ? base * 0.7 : base);
}

/** Seconds between spawn packs at a given intensity (0 = start, 1 = last moment). */
export function survivalSpawnInterval(intensity: number, eliteRoom: boolean, torment = 0): number {
  // Horde pacing: a fresh pack every ~1.35s at the start, down to ~0.55s at the end.
  // Each Torment level tightens the cadence slightly.
  const base = 1.35 - 0.8 * Math.min(1, Math.max(0, intensity));
  const tormentMul = 1 - Math.min(0.24, Math.max(0, torment) * 0.04);
  return base * (eliteRoom ? 1.12 : 1) * tormentMul;
}

/**
 * One spawn pack for a survival encounter. Enemies never stop arriving: packs start as a small
 * mob and grow into proper horde waves as the timer runs down. Occasional elites join late packs.
 */
export function pickSurvivalPack(
  rng: Rng,
  act: number,
  depth: number,
  intensity: number,
  eliteRoom: boolean,
  swarm: boolean,
  torment = 0,
): SpawnDef[] {
  const kinds = unlockedKinds(act, depth);
  let budget =
    (3.6 + depth * 0.8 + (act - 1) * 2.2) *
    (0.75 + 0.85 * intensity) *
    (swarm ? 1.35 : 1) *
    (eliteRoom ? 0.85 : 1) *
    (1 + Math.min(0.3, Math.max(0, torment) * 0.03));
  const out: SpawnDef[] = [];
  let brutes = 0;
  let guard = 0;
  const maxCount = swarm ? 30 : 24;
  const maxBrutes = act >= 3 ? 3 : act >= 2 ? 2 : 1;
  while (budget > 0.5 && out.length < maxCount && guard++ < 80) {
    const affordable = kinds.filter((k) => ENEMY_BASE[k].cost <= budget + 0.35);
    if (affordable.length === 0) break;
    const weights: [Exclude<EnemyKind, "boss">, number][] = affordable.map((k) => {
      let w = 1;
      if (k === "grunt") w = 4.8;
      else if (k === "spitter") w = 2.5;
      else if (k === "wisp") w = 2.3;
      else if (k === "brute") w = brutes < maxBrutes ? 1.0 : 0;
      return [k, w];
    });
    const usable = weights.filter((w) => w[1] > 0);
    if (usable.length === 0) break;
    const kind = rng.weighted(usable);
    out.push({ kind });
    budget -= ENEMY_BASE[kind].cost;
    if (kind === "brute") brutes++;
  }
  if (out.length === 0) out.push({ kind: "grunt" });
  // Occasional elite joins a pack later in the timer (Torment adds extra elites).
  if (depth >= 4 && intensity > 0.45) {
    const chance = (0.07 + 0.03 * act) * (intensity - 0.3) * 2 + Math.min(0.2, Math.max(0, torment) * 0.03);
    if (rng.chance(chance)) {
      const idx = rng.int(0, out.length - 1);
      if (out[idx].kind !== "brute") {
        out[idx].elite = true;
        out[idx].mod = rng.pick(ELITE_MOD_LIST);
      }
    }
  }
  return out;
}

/**
 * Surge pack: a coordinated ranged volley plus an elite leader. Fired every ~15s during survival
 * rooms so danger comes in readable spikes instead of a flat wall of bodies.
 */
export function pickSurgePack(rng: Rng, act: number, depth: number, torment = 0): SpawnDef[] {
  const kinds = unlockedKinds(act, depth);
  const ranged = kinds.filter((k) => k === "spitter" || k === "wisp");
  const out: SpawnDef[] = [];
  const count = 5 + Math.min(7, depth) + (act - 1) * 2 + Math.min(4, Math.max(0, torment));
  for (let i = 0; i < count; i++) out.push({ kind: ranged.length > 0 ? rng.pick(ranged) : "grunt" });
  const lead = rng.weighted<Exclude<EnemyKind, "boss">>([
    ["brute", 1.2],
    ["spitter", 1.6],
    ["wisp", kinds.includes("wisp") ? 1.4 : 0],
    ["grunt", 1.8],
  ]);
  out.push({ kind: lead, elite: true, mod: rng.pick(ELITE_MOD_LIST) });
  return out;
}

/** Elite rooms always start with a champion (an elite of an unlocked kind). */
export function pickEliteChampion(rng: Rng, act: number, depth: number): SpawnDef {
  const kinds = unlockedKinds(act, depth);
  const kind = rng.weighted<Exclude<EnemyKind, "boss">>([
    ["grunt", 3],
    ["spitter", 2],
    ["brute", 1.6],
    ["wisp", kinds.includes("wisp") ? 1.6 : 0],
  ]);
  return { kind, elite: true, mod: rng.pick(ELITE_MOD_LIST) };
}
