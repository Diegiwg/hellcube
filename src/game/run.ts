import { Rng, hashSeed, randomSeed } from "../engine/rng";
import { ATTR_MAX, Attr, Attrs, ConsumableId, Equipment, Inventory, Item, NodeType, Slot } from "./types";
import { getCharacter } from "./data/characters";
import {
  CONSUMABLE_DEFS,
  cloneInventory,
  cloneItem,
  consumableBuyPrice,
  emptyInventory,
  generateItem,
  generateRewardChoices,
  sellPrice,
  starterWeapon,
} from "./data/items";
import { FINAL_ACT, RoomModifierId, getAct, itemLevelFor, rollRoomModifier } from "./data/acts";
import { PerkDef, rollPerk } from "./data/perks";
import { ActMap, MapNode, findNode, generateActMap } from "./map";
import { computeStats } from "./stats";
import { Campaign } from "./campaign";

export const BAG_CAPACITY = 30;

export interface RewardOffer {
  items: Item[];
  ash: number;
  consumable?: ConsumableId;
  /** Optional run perk offered alongside the items (one more card in the reward screen). */
  perk: PerkDef | null;
  title: string;
  subtitle: string;
}

export interface ShopOffer {
  items: Item[];
  healCost: number;
  flaskPrices: Record<ConsumableId, number>;
}

export interface RunStats {
  kills: number;
  rooms: number;
  time: number;
  ashEarned: number;
  damageDealt: number;
}

export interface RunState {
  mode: "campaign" | "roguelike";
  heroName: string;
  seed: number;
  rng: Rng;
  characterId: string;
  traits: string[];
  baseAttrs: Attrs;
  level: number;
  xp: number;
  attrPoints: number;
  ash: number;
  inventory: Inventory;
  equipment: Equipment;
  /** Roguelike only: armor/trinket items stacked permanently onto the Heel (no bag in roguelike). */
  relics: Item[];
  /** Run-scoped triggered perks (picked from rewards / altars). */
  perks: string[];
  act: number;
  /** 1-based depth of the current (or next) node inside the act. */
  depth: number;
  map: ActMap;
  current: string | null;
  available: string[];
  nodeType: NodeType | null;
  roomModifier: RoomModifierId | null;
  hp: number;
  secondWindUsed: boolean;
  stats: RunStats;
  pendingReward: RewardOffer | null;
  pendingShop: ShopOffer | null;
  startedAct: number;
  torment: number;
}

export interface Carrier {
  inventory: Inventory;
  equipment: Equipment;
}

function cloneEquipment(eq: Equipment): Equipment {
  return {
    weapon: eq.weapon ? cloneItem(eq.weapon) : null,
    armor: eq.armor ? cloneItem(eq.armor) : null,
    trinket: eq.trinket ? cloneItem(eq.trinket) : null,
  };
}

export function runMaxHp(run: RunState): number {
  return computeStats({
    characterId: run.characterId,
    traits: run.traits,
    baseAttrs: run.baseAttrs,
    level: run.level,
    equipment: run.equipment,
    relics: run.relics,
  }).maxHp;
}

function baseRunFields(): Omit<RunState, "mode" | "heroName" | "seed" | "rng" | "characterId" | "traits" | "baseAttrs" | "level" | "xp" | "attrPoints" | "ash" | "inventory" | "equipment" | "act" | "depth" | "map" | "current" | "available" | "nodeType" | "hp" | "torment" | "startedAct"> {
  return {
    relics: [],
    perks: [],
    roomModifier: null,
    secondWindUsed: false,
    stats: { kills: 0, rooms: 0, time: 0, ashEarned: 0, damageDealt: 0 },
    pendingReward: null,
    pendingShop: null,
  };
}

export function startCampaignRun(c: Campaign, startAct = 1): RunState {
  const act = Math.max(1, Math.min(c.unlockedAct, startAct));
  const seed = randomSeed();
  const rng = new Rng(seed);
  const map = generateActMap(act, rng);
  const run: RunState = {
    ...baseRunFields(),
    mode: "campaign",
    heroName: c.name,
    seed,
    rng,
    characterId: c.characterId,
    traits: c.traits.slice(),
    baseAttrs: { ...c.baseAttrs },
    level: c.level,
    xp: c.xp,
    attrPoints: c.attrPoints,
    ash: c.ash,
    inventory: cloneInventory(c.inventory),
    equipment: cloneEquipment(c.equipment),
    act,
    depth: 1,
    map,
    current: null,
    available: map.rows[0].map((n) => n.id),
    nodeType: null,
    hp: 1,
    startedAct: act,
    torment: c.torment,
  };
  run.hp = runMaxHp(run);
  return run;
}

export function startRoguelikeRun(characterId: string, seed = randomSeed()): RunState {
  const ch = getCharacter(characterId);
  const rng = new Rng(seed);
  const map = generateActMap(1, rng);
  const inv = emptyInventory();
  inv.consumables.blood_flask = 1;
  const run: RunState = {
    ...baseRunFields(),
    mode: "roguelike",
    heroName: ch.name,
    seed,
    rng,
    characterId: ch.id,
    traits: [],
    baseAttrs: { might: 7, vitality: 7, agility: 7, guile: 7 },
    level: 1,
    xp: 0,
    attrPoints: 0,
    ash: 0,
    inventory: inv,
    equipment: { weapon: starterWeapon(ch.id, ch.weapon), armor: null, trinket: null },
    act: 1,
    depth: 1,
    map,
    current: null,
    available: map.rows[0].map((n) => n.id),
    nodeType: null,
    hp: 1,
    startedAct: 1,
    torment: 0,
  };
  run.hp = runMaxHp(run);
  return run;
}

// ---------------------------------------------------------------------------
// Inventory operations (shared by runs, pause menu and hub)
// ---------------------------------------------------------------------------

export function addItem(carrier: Carrier, item: Item): "added" | "sold" {
  if (carrier.inventory.items.length >= BAG_CAPACITY) {
    // Bag is full: the item is auto-sold for its sell value.
    return "sold";
  }
  carrier.inventory.items.push(item);
  return "added";
}

export function addConsumable(inv: Inventory, id: ConsumableId, count = 1): void {
  inv.consumables[id] = Math.max(0, (inv.consumables[id] ?? 0) + count);
}

export function equipFromBag(carrier: Carrier, uid: string): boolean {
  const idx = carrier.inventory.items.findIndex((i) => i.uid === uid);
  if (idx < 0) return false;
  const item = carrier.inventory.items[idx];
  const slot = item.slot as Slot;
  const prev = carrier.equipment[slot];
  carrier.equipment[slot] = item;
  if (prev) carrier.inventory.items[idx] = prev;
  else carrier.inventory.items.splice(idx, 1);
  return true;
}

export function unequipSlot(carrier: Carrier, slot: Slot): boolean {
  if (slot === "weapon") return false; // always keep a weapon equipped
  const item = carrier.equipment[slot];
  if (!item) return false;
  if (carrier.inventory.items.length >= BAG_CAPACITY) return false;
  carrier.inventory.items.push(item);
  carrier.equipment[slot] = null;
  return true;
}

export function sellBagItem(carrier: Carrier, uid: string): number {
  const idx = carrier.inventory.items.findIndex((i) => i.uid === uid);
  if (idx < 0) return 0;
  const item = carrier.inventory.items[idx];
  const price = sellPrice(item);
  carrier.inventory.items.splice(idx, 1);
  return price;
}

export function sellConsumable(inv: Inventory, id: ConsumableId): number {
  if ((inv.consumables[id] ?? 0) <= 0) return 0;
  inv.consumables[id]--;
  return CONSUMABLE_DEFS[id].baseSell;
}

export function spendAttrPoint(carrier: { baseAttrs: Attrs; attrPoints: number }, attr: Attr): boolean {
  if (carrier.attrPoints <= 0) return false;
  if ((carrier.baseAttrs[attr] ?? 0) >= ATTR_MAX) return false;
  carrier.baseAttrs[attr]++;
  carrier.attrPoints--;
  return true;
}

// ---------------------------------------------------------------------------
// Map / node flow
// ---------------------------------------------------------------------------

export function nodeById(run: RunState, id: string | null): MapNode | null {
  return findNode(run.map, id);
}

export function currentNode(run: RunState): MapNode | null {
  return nodeById(run, run.current);
}

/** Selects the next node to enter. Returns the node or null if not available. */
export function enterNode(run: RunState, nodeId: string): MapNode | null {
  if (!run.available.includes(nodeId)) return null;
  const node = nodeById(run, nodeId);
  if (!node) return null;
  run.current = node.id;
  run.nodeType = node.type;
  run.depth = node.row + 1;
  run.available = [];
  run.roomModifier = rollRoomModifier(run.rng, run.depth, node.type, run.torment);
  return node;
}

/** Marks the current node resolved and opens the next set of choices. */
export function finishNode(run: RunState): void {
  const node = currentNode(run);
  run.stats.rooms++;
  if (!node) {
    // Dev-only path (rooms entered directly without a map node): restart from the first row.
    run.available = run.map.rows[0].map((n) => n.id);
    return;
  }
  run.available = node.next.slice();
}

/** Moves to the next act. Returns false if the run is complete. */
export function advanceAct(run: RunState): boolean {
  if (run.act >= FINAL_ACT) return false;
  run.act++;
  run.map = generateActMap(run.act, run.rng);
  run.current = null;
  run.nodeType = null;
  run.available = run.map.rows[0].map((n) => n.id);
  run.depth = 1;
  run.roomModifier = null;
  const maxHp = runMaxHp(run);
  run.hp = Math.min(maxHp, run.hp + Math.round(maxHp * 0.25));
  return true;
}

export function depthOfNext(run: RunState): number {
  if (run.available.length === 0) return run.depth;
  const nodes = run.available.map((id) => nodeById(run, id)).filter((n): n is MapNode => !!n);
  if (nodes.length === 0) return run.depth;
  return Math.min(...nodes.map((n) => n.row + 1));
}

// ---------------------------------------------------------------------------
// Rewards & shops
// ---------------------------------------------------------------------------

export function createReward(run: RunState, source: "battle" | "elite" | "treasure"): RewardOffer {
  const rng = run.rng;
  const ilvl = itemLevelFor(run.act, run.depth);
  const boost = source === "elite" ? 0.32 : source === "treasure" ? 0.22 : 0;
  const weaponId = getCharacter(run.characterId).weapon;
  const items = generateRewardChoices(rng, ilvl, { rarityBoost: boost, count: 3, weaponId });
  const base = source === "elite" ? 16 + run.depth * 3 + run.act * 5 : source === "treasure" ? 12 + run.depth * 2 + run.act * 4 : 7 + run.depth * 2 + run.act * 3;
  const ash = Math.max(4, Math.round(base + rng.range(-2, 3)));
  let consumable: ConsumableId | undefined;
  if (source === "treasure") consumable = rng.chance(0.6) ? "blood_flask" : "hellfire_flask";
  else if (source === "elite" && rng.chance(0.5)) consumable = rng.chance(0.55) ? "blood_flask" : "hellfire_flask";
  // Perks show up often in elite/cache rewards and occasionally after normal rooms.
  const perkChance = source === "elite" ? 0.75 : source === "treasure" ? 0.55 : 0.28;
  const perk = rng.chance(perkChance) ? rollPerk(rng, run.perks) : null;
  const title = source === "elite" ? "CHAMPION SLAIN" : source === "treasure" ? "CACHE OPENED" : "ROOM CLEARED";
  const subtitle = source === "elite" ? "The pit pays well for champions. Take your pick." : source === "treasure" ? "Somebody died rich. Their loss." : "Pick one, or skip it for extra Ash.";
  return { items, ash, consumable, perk, title, subtitle };
}

export function skipRewardAsh(run: RunState): number {
  return 10 + run.depth * 2 + run.act * 3;
}

/**
 * Roguelike items are not stored in a bag: weapons replace the equipped gun, armor and trinkets
 * stack permanently on the Heel for the rest of the run.
 */
export function applyRoguelikeItem(run: RunState, item: Item): { note: string; kind: "weapon" | "stack" } {
  const before = runMaxHp(run);
  let note: string;
  let kind: "weapon" | "stack";
  if (item.slot === "weapon") {
    const prev = run.equipment.weapon;
    run.equipment.weapon = item;
    note = `${item.name} equipped${prev ? ` — ${prev.name} retired` : ""}.`;
    kind = "weapon";
  } else {
    run.relics.push(item);
    note = `${item.name} stacks onto ${runCharacter(run).name} for the rest of the run.`;
    kind = "stack";
  }
  const after = runMaxHp(run);
  if (after > before) run.hp = Math.min(after, run.hp + (after - before));
  else run.hp = Math.min(after, run.hp);
  return { note, kind };
}

/** Takes the perk offered by the pending reward instead of an item. */
export function claimPerk(run: RunState, perkId: string): { ashGained: number; note: string } {
  const offer = run.pendingReward;
  if (!offer || !offer.perk || offer.perk.id !== perkId) return { ashGained: 0, note: "" };
  if (!run.perks.includes(perkId)) run.perks.push(perkId);
  const ashGained = offer.ash;
  let note = `Perk gained: ${offer.perk.name}.`;
  if (offer.consumable) {
    addConsumable(run.inventory, offer.consumable, 1);
    note += ` Found 1 ${CONSUMABLE_DEFS[offer.consumable].name}.`;
  }
  run.ash += ashGained;
  run.stats.ashEarned += ashGained;
  run.pendingReward = null;
  return { ashGained, note };
}

/** Applies a reward choice. Pass null to skip (grants skipAsh). */
export function claimReward(run: RunState, item: Item | null): { ashGained: number; note: string } {
  const offer = run.pendingReward;
  if (!offer) return { ashGained: 0, note: "" };
  let ashGained = 0;
  let note = "";
  if (item) {
    ashGained += offer.ash;
    if (run.mode === "roguelike") {
      // No bag in roguelike: the item immediately modifies the Heel.
      note = applyRoguelikeItem(run, item).note;
    } else {
      const result = addItem(run, item);
      if (result === "sold") {
        const sold = sellPrice(item);
        ashGained += sold;
        note = `Bag full — ${item.name} was auto-sold for ${sold} Ash.`;
      } else {
        note = `${item.name} added to your bag — press I to equip.`;
      }
    }
    if (offer.consumable) {
      addConsumable(run.inventory, offer.consumable, 1);
      note = (note ? note + " " : "") + `Found 1 ${CONSUMABLE_DEFS[offer.consumable].name}.`;
    }
  } else {
    ashGained += offer.ash + skipRewardAsh(run);
    note = "Skipped the loot for extra Ash.";
  }
  run.ash += ashGained;
  run.stats.ashEarned += ashGained;
  run.pendingReward = null;
  return { ashGained, note };
}

export function createShop(run: RunState): ShopOffer {
  const rng = run.rng;
  const ilvl = itemLevelFor(run.act, run.depth);
  const slots: Slot[] = ["weapon", "armor", "trinket", "weapon"];
  rng.shuffle(slots);
  const weaponId = getCharacter(run.characterId).weapon;
  const items: Item[] = slots.map((slot) => generateItem(rng, ilvl, { slot, rarityBoost: 0.18, weaponId }));
  const healCost = 22 + run.depth * 4 + (run.act - 1) * 12;
  return {
    items,
    healCost,
    flaskPrices: {
      blood_flask: consumableBuyPrice("blood_flask", ilvl),
      hellfire_flask: consumableBuyPrice("hellfire_flask", ilvl),
    },
  };
}

// ---------------------------------------------------------------------------
// Campaign sync
// ---------------------------------------------------------------------------

export function syncRunToCampaign(c: Campaign, run: RunState): void {
  if (run.mode !== "campaign") return;
  c.level = run.level;
  c.xp = run.xp;
  c.attrPoints = run.attrPoints;
  c.baseAttrs = { ...run.baseAttrs };
  c.ash = Math.max(0, Math.round(run.ash));
  c.inventory = cloneInventory(run.inventory);
  c.equipment = cloneEquipment(run.equipment);
  c.unlockedAct = Math.max(c.unlockedAct, Math.min(FINAL_ACT, run.act));
  c.updatedAt = Date.now();
}

export function runCharacter(run: RunState) {
  return getCharacter(run.characterId);
}

export function actBossName(act: number): string {
  return getAct(act).boss.name;
}

export function newSeed(): number {
  return hashSeed(randomSeed());
}
