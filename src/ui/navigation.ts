/** Directional menu routing. The caller supplies visible cells and owns DOM focus.
 * Use one memory per screen instance and discard it when its run/profile changes.
 */
export type Direction = "up" | "down" | "left" | "right";

export interface Entry {
  id: string;
  group: string;
  row: number;
  column: number;
  enabled: boolean;
  /** Reachable by deliberate movement, never selected by automatic recovery. */
  destructive?: boolean;
}

export interface Layout {
  entries: readonly Entry[];
  /** Edge direction -> destination group. Missing edges are intentional stops. */
  exits?: Record<string, Partial<Record<Direction, string>>>;
  /** Destination group -> safe control ID when the group is exhausted. */
  safeExit?: Record<string, string>;
}

interface Visit {
  id: string;
  row: number;
  column: number;
  preferred: number;
  slot: number;
}

export type Memory = ReadonlyMap<string, Visit>;
export type Move = { kind: "focus" | "stay"; id: string; memory: Memory };

/** Supply the rendered column count. Include disabled cells to preserve their slots. */
export function grid(group: string, ids: readonly string[], columns: number): Entry[] {
  if (!Number.isInteger(columns) || columns < 1) throw new RangeError("Invalid column count");
  return ids.map((id, index) => ({
    id, group, row: Math.floor(index / columns), column: index % columns, enabled: true,
  }));
}

function cells(layout: Layout, group: string): Entry[] {
  return layout.entries.filter(e => e.group === group).sort((a, b) => a.row - b.row || a.column - b.column);
}

function visit(memory: Memory, group: Entry[], entry: Entry, preferred = entry.column): Memory {
  const { id, row, column } = entry;
  return new Map(memory).set(entry.group, { id, row, column, preferred, slot: group.indexOf(entry) });
}

/** Pointer and Tab selection establish a new preferred column. */
export function remember(layout: Layout, id: string, memory: Memory = new Map()): Memory {
  const entry = layout.entries.find(e => e.enabled && e.id === id);
  return entry ? visit(memory, cells(layout, entry.group), entry) : memory;
}

function preference(entry: Entry, last?: Visit): number {
  // Coordinates can change after reflow. Retain the ID, discard stale geometry.
  return last?.id === entry.id && last.row === entry.row && last.column === entry.column
    ? last.preferred : entry.column;
}

function restore(layout: Layout, group: string, memory: Memory): Entry | undefined {
  const list = cells(layout, group);
  const last = memory.get(group);
  const safe = (e: Entry) => e.enabled && !e.destructive;
  if (last) {
    const exact = list.find(e => e.id === last.id && e.enabled);
    if (exact) return exact;
    for (let i = Math.min(last.slot, list.length - 1); i >= 0; i--) {
      if (safe(list[i])) return list[i];
    }
  } else {
    const first = list.find(safe);
    if (first) return first;
  }
  const fallback = layout.safeExit?.[group];
  return layout.entries.find(e => e.id === fallback && safe(e));
}

/** A stay consumes the direction. Never pass it on to a geometric fallback. */
export function move(layout: Layout, id: string, dir: Direction, memory: Memory = new Map()): Move {
  const stay: Move = { kind: "stay", id, memory };
  const from = layout.entries.find(e => e.id === id && e.enabled);
  if (!from) return stay;
  const group = cells(layout, from.group);
  const preferred = preference(from, memory.get(from.group));
  const vertical = dir === "up" || dir === "down";
  const sign = dir === "up" || dir === "left" ? -1 : 1;
  const candidates = group.filter(e => e.enabled && (vertical
    ? sign * (e.row - from.row) > 0
    : e.row === from.row && sign * (e.column - from.column) > 0));
  candidates.sort((a, b) => vertical
    ? sign * (a.row - b.row) || Math.abs(a.column - preferred) - Math.abs(b.column - preferred) || a.column - b.column
    : sign * (a.column - b.column));

  const next = candidates[0];
  if (next) {
    return { kind: "focus", id: next.id, memory: visit(memory, group, next, vertical ? preferred : next.column) };
  }

  const exit = layout.exits?.[from.group]?.[dir];
  if (!exit) return stay;
  const target = restore(layout, exit, memory);
  if (!target || target.id === id) return stay;
  const leaving = visit(memory, group, from, preferred);
  return {
    kind: "focus",
    id: target.id,
    memory: visit(leaving, cells(layout, target.group), target, preference(target, memory.get(target.group))),
  };
}
