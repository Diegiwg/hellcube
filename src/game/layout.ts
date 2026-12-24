import { Rng, hashSeed } from "../engine/rng";
import { NodeType } from "./types";

/** Playable half-extents of the arena floor (shared by simulation, navigation and rendering). */
export const ARENA_X = 12.05;
export const ARENA_Z = 7.05;

export type LayoutId = "open" | "colonnade" | "gate" | "cage" | "lanes" | "braziers" | "throne";

export interface Obstacle {
  x: number;
  z: number;
  hx: number;
  hz: number;
  h: number;
  kind: "pillar" | "block" | "brazier";
  seed: number;
}

export const LAYOUT_IDS: readonly LayoutId[] = ["open", "colonnade", "gate", "cage", "lanes", "braziers", "throne"];

/** Deterministic obstacle seed per act + layout so build-time baked shells match the runtime arena. */
export function shellSeed(actId: number, layout: LayoutId): number {
  return hashSeed(actId * 131 + LAYOUT_IDS.indexOf(layout) * 17 + 7, 4242);
}

export function shellKey(actId: number, layout: LayoutId): string {
  return `${actId}_${layout}`;
}

export const LAYOUT_INFO: Record<LayoutId, { name: string; desc: string }> = {
  open: { name: "Open Pit", desc: "Nowhere to hide." },
  colonnade: { name: "Colonnade", desc: "Four pillars. Shots and bodies stop at stone." },
  gate: { name: "The Gate", desc: "Two walls split the arena into three lanes." },
  cage: { name: "The Cage", desc: "A tight ring of pillars in the middle." },
  lanes: { name: "Long Lanes", desc: "Two long walls carve the pit lengthwise." },
  braziers: { name: "Pyre Ring", desc: "Burning braziers offer cover — and a warm death." },
  throne: { name: "The Throne", desc: "The Warden's arena." },
};

export function chooseLayout(rng: Rng, _act: number, depth: number, nodeType: NodeType): LayoutId {
  if (nodeType === "boss") return "throne";
  if (nodeType === "elite") return rng.pick<LayoutId>(["colonnade", "gate", "cage", "lanes"]);
  if (depth <= 1) return rng.chance(0.55) ? "open" : "braziers";
  return rng.weighted<LayoutId>([
    ["open", 3],
    ["braziers", 2],
    ["colonnade", 2.6],
    ["gate", 2],
    ["cage", 1.5],
    ["lanes", 1.9],
  ]);
}

export function layoutObstacles(id: LayoutId, seed: number): Obstacle[] {
  const pillar = (x: number, z: number, i: number): Obstacle => ({ x, z, hx: 0.52, hz: 0.52, h: 2.3, kind: "pillar", seed: seed + i * 7 });
  const block = (x: number, z: number, hx: number, hz: number, i: number): Obstacle => ({ x, z, hx, hz, h: 1.45, kind: "block", seed: seed + i * 11 });
  const brazier = (x: number, z: number, i: number): Obstacle => ({ x, z, hx: 0.36, hz: 0.36, h: 1.0, kind: "brazier", seed: seed + i * 13 });
  switch (id) {
    case "colonnade":
      return [pillar(-6.8, -3.3, 0), pillar(6.8, -3.3, 1), pillar(-6.8, 3.3, 2), pillar(6.8, 3.3, 3)];
    case "gate":
      return [block(-4.7, 0, 0.55, 1.9, 0), block(4.7, 0, 0.55, 1.9, 1)];
    case "cage":
      return [pillar(-2.4, -1.9, 0), pillar(2.4, -1.9, 1), pillar(-2.4, 1.9, 2), pillar(2.4, 1.9, 3)];
    case "lanes":
      return [block(-4.4, 0, 0.5, 2.6, 0), block(4.4, 0, 0.5, 2.6, 1)];
    case "braziers":
      return [brazier(-3.9, -2.2, 0), brazier(3.9, -2.2, 1), brazier(-3.9, 2.2, 2), brazier(3.9, 2.2, 3)];
    case "throne":
      return [pillar(-8.8, -4.4, 0), pillar(8.8, -4.4, 1)];
    default:
      return [];
  }
}

/** Pushes a circle out of all axis-aligned obstacles. Returns the resolved position. */
export function resolveObstacles(
  x: number,
  z: number,
  r: number,
  obstacles: Obstacle[],
): { x: number; z: number; hit: boolean; nx: number; nz: number } {
  let hit = false;
  let nx = 0;
  let nz = 0;
  for (const o of obstacles) {
    const cx = Math.max(o.x - o.hx, Math.min(x, o.x + o.hx));
    const cz = Math.max(o.z - o.hz, Math.min(z, o.z + o.hz));
    let dx = x - cx;
    let dz = z - cz;
    let d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    hit = true;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      const push = r - d;
      nx = dx / d;
      nz = dz / d;
      x += nx * push;
      z += nz * push;
    } else {
      // Center is inside the box: push out through the nearest face.
      const left = x - (o.x - o.hx);
      const right = o.x + o.hx - x;
      const top = z - (o.z - o.hz);
      const bottom = o.z + o.hz - z;
      const m = Math.min(left, right, top, bottom);
      if (m === left) {
        x = o.x - o.hx - r;
        nx = -1;
        nz = 0;
      } else if (m === right) {
        x = o.x + o.hx + r;
        nx = 1;
        nz = 0;
      } else if (m === top) {
        z = o.z - o.hz - r;
        nx = 0;
        nz = -1;
      } else {
        z = o.z + o.hz + r;
        nx = 0;
        nz = 1;
      }
    }
  }
  return { x, z, hit, nx, nz };
}

export function pointBlocked(x: number, z: number, pad: number, obstacles: Obstacle[]): boolean {
  for (const o of obstacles) {
    if (Math.abs(x - o.x) < o.hx + pad && Math.abs(z - o.z) < o.hz + pad) return true;
  }
  return false;
}

/** True if the segment A→B crosses any obstacle AABB (expanded by pad). Used for line of sight checks. */
export function segmentBlocked(ax: number, az: number, bx: number, bz: number, obstacles: Obstacle[], pad = 0.05): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  for (const o of obstacles) {
    const minX = o.x - o.hx - pad;
    const maxX = o.x + o.hx + pad;
    const minZ = o.z - o.hz - pad;
    const maxZ = o.z + o.hz + pad;
    let tmin = 0;
    let tmax = 1;
    let ok = true;
    if (Math.abs(dx) < 1e-9) {
      if (ax < minX || ax > maxX) ok = false;
    } else {
      let t1 = (minX - ax) / dx;
      let t2 = (maxX - ax) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) ok = false;
    }
    if (!ok) continue;
    if (Math.abs(dz) < 1e-9) {
      if (az < minZ || az > maxZ) continue;
    } else {
      let t1 = (minZ - az) / dz;
      let t2 = (maxZ - az) / dz;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    return true;
  }
  return false;
}
