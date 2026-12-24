// Run-scoped perks: triggered abilities (not stat multipliers) picked as rewards, at altars or
// from elite/treasure rooms. They stack for the rest of the current run only.

export interface PerkDef {
  id: string;
  name: string;
  desc: string;
  /** Icon model id from the baked icon pack (see src/gamedata/icon-models.ts). */
  icon: string;
}

export const PERKS: PerkDef[] = [
  {
    id: "crit_shard",
    name: "Shrapnel Crits",
    desc: "Critical hits fire 2 extra shards at nearby enemies.",
    icon: "fang",
  },
  {
    id: "dash_shock",
    name: "Impact Dash",
    desc: "Ending a dash releases a shockwave that damages and staggers nearby enemies.",
    icon: "feather",
  },
  {
    id: "hex_burst",
    name: "Hex Detonation",
    desc: "Killing a Hexed enemy detonates it, damaging everything around it.",
    icon: "sigil",
  },
  {
    id: "kill_frenzy",
    name: "Blood Rush",
    desc: "Every 10 kills: +1 projectile and +20% fire rate for 4 seconds.",
    icon: "die",
  },
  {
    id: "low_hp_dash",
    name: "Cornered Rat",
    desc: "Below 30% HP, dash recharges 60% faster.",
    icon: "heart",
  },
  {
    id: "rich_soil",
    name: "Grave Harvest",
    desc: "+25% Ash from pickups and hearts heal 50% more.",
    icon: "coin",
  },
  {
    id: "crit_heal",
    name: "Bloodletter",
    desc: "Critical hits heal 1 HP (brief cooldown).",
    icon: "heart",
  },
  {
    id: "dash_reload",
    name: "Quick Hands",
    desc: "Dashing refills your shot cooldown and grants +25% fire rate for 1s.",
    icon: "feather",
  },
  {
    id: "point_blank",
    name: "Point Blank",
    desc: "+35% damage to enemies within 2.5 units.",
    icon: "fang",
  },
  {
    id: "bulwark",
    name: "Last Stand",
    desc: "Taking a hit releases a damaging shockwave (6s cooldown).",
    icon: "sigil",
  },
];

export function getPerk(id: string): PerkDef | undefined {
  return PERKS.find((p) => p.id === id);
}

/** Picks a random perk the run does not own yet (or null if all are owned). */
export function rollPerk(rng: { pick: <T>(arr: T[]) => T }, owned: string[]): PerkDef | null {
  const pool = PERKS.filter((p) => !owned.includes(p.id));
  if (pool.length === 0) return null;
  return rng.pick(pool);
}
