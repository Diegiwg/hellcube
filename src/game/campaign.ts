import { Attrs, CharacterDef, Equipment, Inventory, TraitDef, ATTR_BASE, ATTR_FREE_POINTS, ATTR_MAX, ATTRS } from "./types";
import { CHARACTERS, TRAITS, defaultBaseAttrs, getCharacter, getTrait } from "./data/characters";
import { emptyInventory, starterWeapon, cloneInventory, cloneItem } from "./data/items";

export interface CampaignStats {
  runs: number;
  wins: number;
  kills: number;
  deaths: number;
  bestDepth: number;
  totalAsh: number;
}

export interface Campaign {
  version: number;
  name: string;
  characterId: string;
  traits: string[];
  baseAttrs: Attrs;
  level: number;
  xp: number;
  attrPoints: number;
  ash: number;
  torment: number;
  unlockedAct: number;
  inventory: Inventory;
  equipment: Equipment;
  stats: CampaignStats;
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  music: number;
  sfx: number;
  muted: boolean;
  shake: boolean;
  damageNumbers: boolean;
  /** Fire automatically toward your aim (and auto-target the nearest enemy on gamepad when the right stick is idle). */
  autoShoot: boolean;
  /** Gently bend aim toward nearby enemies. Disable together with autoShoot for fully manual aim + fire. */
  aimAssist: boolean;
  /** Performance overlay (FPS, lows, frame-time graph, CPU breakdown, GPU info). */
  showPerf: boolean;
  /** Accessibility: soften full-screen damage/pickup flashes. */
  reduceFlash: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  music: 0.5,
  sfx: 0.8,
  muted: false,
  shake: true,
  damageNumbers: true,
  autoShoot: true,
  aimAssist: true,
  showPerf: false,
  reduceFlash: false,
};

const CAMPAIGN_KEY = "hellcube.campaign.v1";
const SETTINGS_KEY = "hellcube.settings.v1";

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode / storage disabled: the game still works, progress just is not saved.
  }
}

function storageRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function loadSettings(): Settings {
  const raw = storageGet(SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      music: typeof parsed.music === "number" ? Math.max(0, Math.min(1, parsed.music)) : DEFAULT_SETTINGS.music,
      sfx: typeof parsed.sfx === "number" ? Math.max(0, Math.min(1, parsed.sfx)) : DEFAULT_SETTINGS.sfx,
      muted: !!parsed.muted,
      shake: parsed.shake !== false,
      damageNumbers: parsed.damageNumbers !== false,
      autoShoot: parsed.autoShoot !== false,
      aimAssist: parsed.aimAssist !== false,
      showPerf: parsed.showPerf === true,
      reduceFlash: parsed.reduceFlash === true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  storageSet(SETTINGS_KEY, JSON.stringify(s));
}

function sanitizeAttrs(a: Partial<Attrs> | undefined): Attrs {
  const out = defaultBaseAttrs(false);
  if (!a) return out;
  for (const k of ATTRS) {
    const v = a[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.max(1, Math.min(40, Math.round(v)));
  }
  return out;
}

function sanitizeEquipment(eq: Partial<Equipment> | undefined): Equipment {
  const out: Equipment = { weapon: null, armor: null, trinket: null };
  if (!eq) return out;
  if (eq.weapon && eq.weapon.slot === "weapon") out.weapon = cloneItem(eq.weapon);
  if (eq.armor && eq.armor.slot === "armor") out.armor = cloneItem(eq.armor);
  if (eq.trinket && eq.trinket.slot === "trinket") out.trinket = cloneItem(eq.trinket);
  return out;
}

export function loadCampaign(): Campaign | null {
  const raw = storageGet(CAMPAIGN_KEY);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<Campaign>;
    if (p.version !== 1) return null;
    if (!p.characterId || !CHARACTERS.some((c) => c.id === p.characterId)) return null;
    const inv: Inventory = emptyInventory();
    if (p.inventory && Array.isArray(p.inventory.items)) {
      inv.items = p.inventory.items.filter((i) => i && i.uid && i.slot).map((i) => cloneItem(i));
      inv.consumables = {
        blood_flask: Math.max(0, Math.round(p.inventory.consumables?.blood_flask ?? 0)),
        hellfire_flask: Math.max(0, Math.round(p.inventory.consumables?.hellfire_flask ?? 0)),
      };
    }
    const stats: CampaignStats = {
      runs: p.stats?.runs ?? 0,
      wins: p.stats?.wins ?? 0,
      kills: p.stats?.kills ?? 0,
      deaths: p.stats?.deaths ?? 0,
      bestDepth: p.stats?.bestDepth ?? 0,
      totalAsh: p.stats?.totalAsh ?? 0,
    };
    return {
      version: 1,
      name: String(p.name ?? "Nameless Heel").slice(0, 20) || "Nameless Heel",
      characterId: p.characterId,
      traits: Array.isArray(p.traits) ? p.traits.filter((t) => !!getTrait(t)).slice(0, 2) : [],
      baseAttrs: sanitizeAttrs(p.baseAttrs),
      level: Math.max(1, Math.round(p.level ?? 1)),
      xp: Math.max(0, Math.round(p.xp ?? 0)),
      attrPoints: Math.max(0, Math.round(p.attrPoints ?? 0)),
      ash: Math.max(0, Math.round(p.ash ?? 0)),
      torment: Math.max(0, Math.round(p.torment ?? 0)),
      unlockedAct: Math.max(1, Math.min(3, Math.round(p.unlockedAct ?? 1))),
      inventory: inv,
      equipment: sanitizeEquipment(p.equipment),
      stats,
      createdAt: p.createdAt ?? Date.now(),
      updatedAt: p.updatedAt ?? Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveCampaign(c: Campaign): void {
  c.updatedAt = Date.now();
  storageSet(CAMPAIGN_KEY, JSON.stringify(c));
}

export function deleteCampaign(): void {
  storageRemove(CAMPAIGN_KEY);
}

export interface CreateCampaignInput {
  name: string;
  characterId: string;
  traits: string[];
  baseAttrs: Attrs;
}

export function validateCreation(input: CreateCampaignInput): string | null {
  const name = input.name.trim();
  if (name.length < 1) return "Give your Heel a name.";
  if (name.length > 20) return "Name must be 20 characters or fewer.";
  if (!CHARACTERS.some((c) => c.id === input.characterId)) return "Pick a Heel.";
  if (input.traits.length !== 2) return "Pick exactly two traits.";
  if (new Set(input.traits).size !== 2) return "Pick two different traits.";
  if (input.traits.some((t) => !getTrait(t))) return "Unknown trait.";
  let spent = 0;
  for (const a of ATTRS) {
    const v = input.baseAttrs[a];
    if (!Number.isInteger(v)) return "Attributes must be whole numbers.";
    if (v < ATTR_BASE) return "Attributes cannot go below 5.";
    if (v > ATTR_MAX) return `Attributes cannot go above ${ATTR_MAX}.`;
    spent += v - ATTR_BASE;
  }
  if (spent > ATTR_FREE_POINTS) return "You spent too many attribute points.";
  return null;
}

export function createCampaign(input: CreateCampaignInput): Campaign {
  const ch = getCharacter(input.characterId);
  const inv = emptyInventory();
  inv.consumables.blood_flask = 1 + (ch.startingConsumables?.blood_flask ?? 0);
  inv.consumables.hellfire_flask = ch.startingConsumables?.hellfire_flask ?? 0;
  const now = Date.now();
  return {
    version: 1,
    name: input.name.trim().slice(0, 20),
    characterId: ch.id,
    traits: input.traits.slice(0, 2),
    baseAttrs: { ...input.baseAttrs },
    level: 1,
    xp: 0,
    attrPoints: 0,
    ash: 40,
    torment: 0,
    unlockedAct: 1,
    inventory: inv,
    equipment: { weapon: starterWeapon(ch.id, ch.weapon), armor: null, trinket: null },
    stats: { runs: 0, wins: 0, kills: 0, deaths: 0, bestDepth: 0, totalAsh: 0 },
    createdAt: now,
    updatedAt: now,
  };
}

/** Used by the UI to render the roster + trait list. */
export function roster(): CharacterDef[] {
  return CHARACTERS;
}

export function traitList(): TraitDef[] {
  return TRAITS;
}

export function cloneCampaignInventory(c: Campaign): Inventory {
  return cloneInventory(c.inventory);
}
