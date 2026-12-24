// Lightweight local run telemetry: aggregated outcomes used to balance difficulty and builds.
// Stored in localStorage; nothing leaves the browser.
import { RunState } from "./run";

export interface TelemetryData {
  version: 1;
  runs: number;
  wins: number;
  deaths: number;
  abandons: number;
  kills: number;
  time: number;
  deathsByAct: Record<string, number>;
  deathsByNode: Record<string, number>;
  weapons: Record<string, number>;
  perks: Record<string, number>;
  items: Record<string, number>;
}

const KEY = "hellcube.telemetry.v1";

export function emptyTelemetry(): TelemetryData {
  return { version: 1, runs: 0, wins: 0, deaths: 0, abandons: 0, kills: 0, time: 0, deathsByAct: {}, deathsByNode: {}, weapons: {}, perks: {}, items: {} };
}

export function loadTelemetry(): TelemetryData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyTelemetry();
    const parsed = JSON.parse(raw) as Partial<TelemetryData>;
    if (!parsed || parsed.version !== 1) return emptyTelemetry();
    return { ...emptyTelemetry(), ...parsed };
  } catch {
    return emptyTelemetry();
  }
}

export function saveTelemetry(t: TelemetryData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    // storage unavailable: telemetry is optional
  }
}

function bump(rec: Record<string, number>, key: string, n = 1): void {
  rec[key] = (rec[key] ?? 0) + n;
}

/** Records a finished (or abandoned) run and returns the updated aggregate. */
export function recordRunTelemetry(run: RunState, outcome: "win" | "death" | "abandon"): TelemetryData {
  const t = loadTelemetry();
  t.runs++;
  if (outcome === "win") t.wins++;
  else if (outcome === "death") t.deaths++;
  else t.abandons++;
  t.kills += run.stats.kills;
  t.time += Math.round(run.stats.time);
  if (outcome === "death") {
    bump(t.deathsByAct, `act${run.act}`);
    bump(t.deathsByNode, run.nodeType ?? "unknown");
  }
  const weapon = run.equipment.weapon;
  if (weapon) bump(t.weapons, weapon.defId);
  for (const p of run.perks) bump(t.perks, p);
  for (const it of run.relics) bump(t.items, it.defId);
  for (const it of run.inventory.items) bump(t.items, it.defId);
  if (run.equipment.armor) bump(t.items, run.equipment.armor.defId);
  if (run.equipment.trinket) bump(t.items, run.equipment.trinket.defId);
  saveTelemetry(t);
  return t;
}

export function formatTelemetry(t: TelemetryData): string[] {
  const top = (rec: Record<string, number>, n = 5): string =>
    Object.entries(rec)
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([k, v]) => `${k}×${v}`)
      .join(", ") || "none";
  return [
    `telemetry: runs=${t.runs} wins=${t.wins} deaths=${t.deaths} abandons=${t.abandons} kills=${t.kills} time=${t.time}s`,
    `deaths by act: ${top(t.deathsByAct, 3)} | by node: ${top(t.deathsByNode, 5)}`,
    `weapons: ${top(t.weapons)}`,
    `perks: ${top(t.perks)}`,
    `items: ${top(t.items)}`,
  ];
}
