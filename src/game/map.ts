import { Rng } from "../engine/rng";
import { NodeType } from "./types";

export interface MapNode {
  id: string;
  row: number;
  lane: number;
  type: NodeType;
  next: string[];
}

export interface ActMap {
  act: number;
  rows: MapNode[][];
}

export const MAP_ROWS = 8;

function assignRowTypes(rng: Rng, row: number, count: number, act: number): NodeType[] {
  if (row === 0) return Array.from({ length: count }, () => "battle" as NodeType);
  if (row === 1) {
    const types: NodeType[] = [];
    for (let i = 0; i < count; i++) types.push(rng.chance(0.22) ? "treasure" : "battle");
    if (!types.includes("battle")) types[0] = "battle";
    // at most one treasure on the second row
    let seenTreasure = false;
    for (let i = 0; i < types.length; i++) {
      if (types[i] === "treasure") {
        if (seenTreasure) types[i] = "battle";
        seenTreasure = true;
      }
    }
    return types;
  }
  const isLate = row === MAP_ROWS - 2;
  const weights: [NodeType, number][] = isLate
    ? [
        ["battle", 16],
        ["elite", 22 + act * 2],
        ["shop", 24],
        ["rest", 26],
        ["treasure", 10],
        ["event", 12],
      ]
    : [
        ["battle", 42],
        ["elite", 17 + act * 2],
        ["shop", 11],
        ["rest", 11],
        ["treasure", 15],
        ["event", 11],
      ];
  const types: NodeType[] = [];
  const usedUnique = new Set<NodeType>();
  for (let i = 0; i < count; i++) {
    let pick = rng.weighted(weights);
    if ((pick === "shop" || pick === "rest" || pick === "treasure" || pick === "event") && usedUnique.has(pick)) pick = "battle";
    types.push(pick);
    usedUnique.add(pick);
  }
  if (!types.includes("battle") && rng.chance(0.6)) types[rng.int(0, count - 1)] = "battle";
  return types;
}

/** Generates a branching act map (8 rows, boss on the last row). */
export function generateActMap(act: number, rng: Rng): ActMap {
  const rows: MapNode[][] = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    if (r === MAP_ROWS - 1) {
      rows.push([{ id: `n_${r}_1`, row: r, lane: 1, type: "boss", next: [] }]);
      continue;
    }
    let lanes: number[];
    // Every run starts on the single centre node at the bottom of the map.
    if (r === 0) lanes = [1];
    else if (r === 1) lanes = rng.chance(0.6) ? [0, 1, 2] : rng.pick([[0, 1], [1, 2]]);
    else {
      const three = rng.chance(0.45);
      lanes = three ? [0, 1, 2] : rng.pick([[0, 1], [1, 2], [0, 2]]);
    }
    const types = assignRowTypes(rng, r, lanes.length, act);
    rows.push(
      lanes.map((lane, i) => ({
        id: `n_${r}_${lane}`,
        row: r,
        lane,
        type: types[i],
        next: [] as string[],
      })),
    );
  }

  for (let r = 0; r < MAP_ROWS - 1; r++) {
    const cur = rows[r];
    const nxt = rows[r + 1];
    if (r === MAP_ROWS - 2) {
      // Every path converges on the boss.
      for (const a of cur) a.next = [nxt[0].id];
      continue;
    }
    for (const a of cur) {
      const cands = nxt
        .filter((b) => Math.abs(b.lane - a.lane) <= 1)
        .sort((x, y) => Math.abs(x.lane - a.lane) - Math.abs(y.lane - a.lane));
      if (cands.length === 0) {
        const nearest = nxt.slice().sort((x, y) => Math.abs(x.lane - a.lane) - Math.abs(y.lane - a.lane))[0];
        a.next.push(nearest.id);
        continue;
      }
      for (const c of cands) {
        const d = Math.abs(c.lane - a.lane);
        if (d === 0 || cands.length === 1 || rng.chance(d === 1 ? 0.55 : 0.35)) {
          if (!a.next.includes(c.id)) a.next.push(c.id);
        }
      }
      if (a.next.length === 0) a.next.push(cands[0].id);
      if (a.next.length > 2) a.next = rng.shuffle(a.next).slice(0, 2);
    }
    // Every node must be reachable from the previous row.
    for (const b of nxt) {
      if (!cur.some((a) => a.next.includes(b.id))) {
        const nearest = cur.slice().sort((x, y) => Math.abs(x.lane - b.lane) - Math.abs(y.lane - b.lane))[0];
        nearest.next.push(b.id);
      }
    }
  }

  return { act, rows };
}

export function findNode(map: ActMap, id: string | null): MapNode | null {
  if (!id) return null;
  for (const row of map.rows) for (const n of row) if (n.id === id) return n;
  return null;
}
