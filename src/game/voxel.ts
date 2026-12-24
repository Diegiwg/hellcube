// Data-driven voxel models: definitions live in src/gamedata/models3d.json and are edited with
// the visual modeler (bun run modeler -> tools/modeler.html). This module compiles the JSON into
// flat arrays and evaluates parts + keyframe animations (translation, scale, yaw) per frame.
//
// Part coordinates: x = right, y = up, z = forward. Colors can be palette roles ("@body",
// "@armor", "@accent", "@glow", "@skin", "@bone", "@tint", "@core") or fixed hex "#rrggbb".
import { CubeSink } from "../engine/cubesink";
import { flashHex, rgb, shadeHex, type RGB } from "../engine/color";

export const VOXEL_ROLES = ["body", "armor", "accent", "glow", "skin", "bone", "tint", "core"] as const;
export type VoxelRole = (typeof VOXEL_ROLES)[number];
const ROLE_INDEX: Record<string, number> = Object.fromEntries(VOXEL_ROLES.map((r, i) => [r, i]));

export interface PartDef {
  id: string;
  group?: string;
  pos: [number, number, number];
  size: [number, number, number];
  /** Palette role ("@body") or fixed hex ("#ff8800"). */
  color: string;
  /** Multiplier applied to the resolved color (0.5 = darker, 1.3 = brighter). */
  shade?: number;
  glow?: number;
  /** Static yaw in degrees around the part pivot. */
  yaw?: number;
  /** Local pivot for yaw rotation (defaults to model origin). */
  pivot?: [number, number, number];
}

export interface Keyframe {
  t: number;
  pos?: [number, number, number];
  scale?: [number, number, number];
  yaw?: number;
}

export interface AnimDef {
  name: string;
  duration: number;
  loop: boolean;
  tracks: Record<string, Keyframe[]>;
}

export interface ModelDef {
  id: string;
  name: string;
  category: "heel" | "enemy" | "boss" | "weapon" | "prop" | "icon" | "vfx";
  palette: "heel" | "enemy" | "boss" | "arena" | "none";
  /** Optional reference image filename in docs/reference/. */
  ref?: string;
  parts: PartDef[];
  anims: AnimDef[];
}

export interface ModelsFile {
  version: 1;
  models: ModelDef[];
}

export interface CompiledPart {
  group: number;
  px: number;
  py: number;
  pz: number;
  sx: number;
  sy: number;
  sz: number;
  pvx: number;
  pvy: number;
  pvz: number;
  yaw: number;
  role: number;
  hex: number;
  shade: number;
  glow: number;
}

export interface CompiledTrack {
  group: number;
  keys: Keyframe[];
}

export interface CompiledAnim {
  name: string;
  duration: number;
  loop: boolean;
  tracks: CompiledTrack[];
}

export interface CompiledModel {
  def: ModelDef;
  id: string;
  parts: CompiledPart[];
  anims: CompiledAnim[];
  groupCount: number;
  groups: string[];
  top: number;
}

function parseColor(c: string): { role: number; hex: number } {
  if (c.startsWith("@")) {
    const idx = ROLE_INDEX[c.slice(1)];
    if (idx !== undefined) return { role: idx, hex: 0xffffff };
  }
  const hex = parseInt(c.replace("#", ""), 16);
  return { role: -1, hex: Number.isFinite(hex) ? hex : 0xff00ff };
}

export function compileModel(def: ModelDef): CompiledModel {
  const groups: string[] = [];
  const groupIndex = new Map<string, number>();
  const gid = (name: string): number => {
    let i = groupIndex.get(name);
    if (i === undefined) {
      i = groups.length;
      groups.push(name);
      groupIndex.set(name, i);
    }
    return i;
  };
  const parts: CompiledPart[] = def.parts.map((p) => {
    const col = parseColor(p.color);
    const pivot = p.pivot ?? [0, 0, 0];
    return {
      group: gid(p.group ?? p.id),
      px: p.pos[0],
      py: p.pos[1],
      pz: p.pos[2],
      sx: p.size[0],
      sy: p.size[1],
      sz: p.size[2],
      pvx: pivot[0],
      pvy: pivot[1],
      pvz: pivot[2],
      yaw: ((p.yaw ?? 0) * Math.PI) / 180,
      role: col.role,
      hex: col.hex,
      shade: p.shade ?? 1,
      glow: p.glow ?? 0,
    };
  });
  const anims: CompiledAnim[] = (def.anims ?? []).map((a) => {
    const tracks: CompiledTrack[] = [];
    for (const [name, keys] of Object.entries(a.tracks ?? {})) {
      if (!keys || keys.length === 0) continue;
      // Ensure the group exists even if no part currently uses it (tool editing safety).
      const group = gid(name);
      const sorted = keys.slice().sort((x, y) => x.t - y.t);
      tracks.push({ group, keys: sorted });
    }
    return { name: a.name, duration: Math.max(0.01, a.duration), loop: a.loop !== false, tracks };
  });
  let top = 0;
  for (const p of parts) top = Math.max(top, p.py + p.sy * 0.5);
  return { def, id: def.id, parts, anims, groupCount: groups.length, groups, top };
}

export function compileModels(file: ModelsFile): Map<string, CompiledModel> {
  const map = new Map<string, CompiledModel>();
  for (const m of file.models) map.set(m.id, compileModel(m));
  return map;
}

/** Resolves a palette into role colors: [body, armor, accent, glow, skin, bone, tint, core]. */
export function makeRoles(p: {
  body: number;
  armor: number;
  accent: number;
  glow: number;
  skin: number;
  bone?: number;
  tint?: number;
  core?: number;
}): Uint32Array {
  return new Uint32Array([
    p.body,
    p.armor,
    p.accent,
    p.glow,
    p.skin,
    p.bone ?? 0xd9cdb4,
    p.tint ?? p.body,
    p.core ?? p.glow,
  ]);
}

function shadeInt(hex: number, factor: number): number {
  const r = Math.max(0, Math.min(255, Math.round(((hex >> 16) & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((hex >> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round((hex & 255) * factor)));
  return (r << 16) | (g << 8) | b;
}

// Scratch buffers for animation sampling (sized on demand; no per-frame allocations).
let scratchGroups = 0;
let gPosX = new Float32Array(32);
let gPosY = new Float32Array(32);
let gPosZ = new Float32Array(32);
let gSclX = new Float32Array(32);
let gSclY = new Float32Array(32);
let gSclZ = new Float32Array(32);
let gYaw = new Float32Array(32);

function ensureScratch(n: number): void {
  if (n <= scratchGroups) return;
  const size = Math.max(32, n * 2);
  scratchGroups = size;
  gPosX = new Float32Array(size);
  gPosY = new Float32Array(size);
  gPosZ = new Float32Array(size);
  gSclX = new Float32Array(size);
  gSclY = new Float32Array(size);
  gSclZ = new Float32Array(size);
  gYaw = new Float32Array(size);
}

export interface DrawModelOpts {
  x: number;
  z: number;
  yaw: number;
  roles: Uint32Array;
  anim?: string;
  /** Seconds within the animation. */
  time?: number;
  scale?: number;
  flash?: number;
  /** Extra vertical offset in world units (before scale). */
  yOffset?: number;
}

/**
 * Draws a compiled voxel model into a cube sink. Animations interpolate linearly between
 * keyframes for each group: translation offset, scale and yaw around the part pivot.
 */
export function drawModelDef(sink: CubeSink, model: CompiledModel, o: DrawModelOpts): void {
  const scale = o.scale ?? 1;
  const flash = o.flash ?? 0;
  const roles = o.roles;
  const n = model.groupCount;
  if (n > 0) {
    ensureScratch(n);
    gPosX.fill(0, 0, n);
    gPosY.fill(0, 0, n);
    gPosZ.fill(0, 0, n);
    gSclX.fill(1, 0, n);
    gSclY.fill(1, 0, n);
    gSclZ.fill(1, 0, n);
    gYaw.fill(0, 0, n);
  }
  // Sample the active animation (fallback to the first one).
  if (model.anims.length > 0) {
    let anim = o.anim ? model.anims.find((a) => a.name === o.anim) : undefined;
    if (!anim) anim = model.anims[0];
    let t = o.time ?? 0;
    if (anim.loop) {
      t = t % anim.duration;
      if (t < 0) t += anim.duration;
    } else {
      t = Math.max(0, Math.min(anim.duration, t));
    }
    for (const track of anim.tracks) {
      const keys = track.keys;
      const g = track.group;
      if (g >= n) continue;
      let k0 = keys[0];
      let k1 = keys[keys.length - 1];
      if (t <= k0.t) {
        k1 = k0;
      } else if (t >= k1.t) {
        k0 = k1;
      } else {
        for (let i = 0; i < keys.length - 1; i++) {
          if (t >= keys[i].t && t <= keys[i + 1].t) {
            k0 = keys[i];
            k1 = keys[i + 1];
            break;
          }
        }
      }
      const span = k1.t - k0.t;
      const f = span > 1e-6 ? (t - k0.t) / span : 0;
      const p0 = k0.pos;
      const p1 = k1.pos;
      if (p0 || p1) {
        gPosX[g] = (p0 ? p0[0] : 0) + ((p1 ? p1[0] : 0) - (p0 ? p0[0] : 0)) * f;
        gPosY[g] = (p0 ? p0[1] : 0) + ((p1 ? p1[1] : 0) - (p0 ? p0[1] : 0)) * f;
        gPosZ[g] = (p0 ? p0[2] : 0) + ((p1 ? p1[2] : 0) - (p0 ? p0[2] : 0)) * f;
      }
      const s0 = k0.scale;
      const s1 = k1.scale;
      if (s0 || s1) {
        gSclX[g] = (s0 ? s0[0] : 1) + ((s1 ? s1[0] : 1) - (s0 ? s0[0] : 1)) * f;
        gSclY[g] = (s0 ? s0[1] : 1) + ((s1 ? s1[1] : 1) - (s0 ? s0[1] : 1)) * f;
        gSclZ[g] = (s0 ? s0[2] : 1) + ((s1 ? s1[2] : 1) - (s0 ? s0[2] : 1)) * f;
      }
      const y0 = k0.yaw ?? 0;
      const y1 = k1.yaw ?? 0;
      if (y0 || y1) gYaw[g] = ((y0 + (y1 - y0) * f) * Math.PI) / 180;
    }
  }
  const cy = Math.cos(o.yaw);
  const sy = Math.sin(o.yaw);
  const yOff = (o.yOffset ?? 0) * scale;
  const parts = model.parts;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const g = p.group;
    const gpx = g < n ? gPosX[g] : 0;
    const gpy = g < n ? gPosY[g] : 0;
    const gpz = g < n ? gPosZ[g] : 0;
    const gsx = g < n ? gSclX[g] : 1;
    const gsy = g < n ? gSclY[g] : 1;
    const gsz = g < n ? gSclZ[g] : 1;
    const yaw = p.yaw + (g < n ? gYaw[g] : 0);
    let lx = (p.px - p.pvx) * gsx;
    let lz = (p.pz - p.pvz) * gsz;
    if (yaw !== 0) {
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const rx = lx * c + lz * s;
      const rz = -lx * s + lz * c;
      lx = rx;
      lz = rz;
    }
    lx += p.pvx + gpx;
    const ly = (p.py - p.pvy) * gsy + p.pvy + gpy;
    lz += p.pvz + gpz;
    const wx = o.x + lx * cy + lz * sy;
    const wz = o.z - lx * sy + lz * cy;
    let hex = p.role >= 0 ? roles[p.role] : p.hex;
    if (p.shade !== 1) hex = shadeInt(hex, p.shade);
    const color: RGB = flash > 0.01 ? flashHex(hex, flash) : p.shade !== 1 ? shadeHex(hex, 1) : rgb(hex);
    sink.cube(
      wx,
      ly * scale + yOff,
      wz,
      p.sx * gsx * scale,
      p.sy * gsy * scale,
      p.sz * gsz * scale,
      color,
      o.yaw + yaw,
      p.glow,
    );
  }
}

/** Returns the local-space center of a part after animation (used by the modeler for picking). */
export function partWorldPosition(model: CompiledModel, partIndex: number, o: DrawModelOpts): [number, number, number] {
  const p = model.parts[partIndex];
  const scale = o.scale ?? 1;
  let lx = p.px;
  let ly = p.py;
  let lz = p.pz;
  if (model.anims.length > 0 && o.anim) {
    const anim = model.anims.find((a) => a.name === o.anim);
    const track = anim?.tracks.find((tr) => tr.group === p.group);
    if (anim && track) {
      let t = o.time ?? 0;
      if (anim.loop) {
        t = t % anim.duration;
        if (t < 0) t += anim.duration;
      }
      const keys = track.keys;
      let k0 = keys[0];
      let k1 = keys[keys.length - 1];
      for (let i = 0; i < keys.length - 1; i++) {
        if (t >= keys[i].t && t <= keys[i + 1].t) {
          k0 = keys[i];
          k1 = keys[i + 1];
          break;
        }
      }
      const span = k1.t - k0.t;
      const f = span > 1e-6 ? Math.max(0, Math.min(1, (t - k0.t) / span)) : 0;
      const p0 = k0.pos;
      const p1 = k1.pos;
      lx += (p0 ? p0[0] : 0) + ((p1 ? p1[0] : 0) - (p0 ? p0[0] : 0)) * f;
      ly += (p0 ? p0[1] : 0) + ((p1 ? p1[1] : 0) - (p0 ? p0[1] : 0)) * f;
      lz += (p0 ? p0[2] : 0) + ((p1 ? p1[2] : 0) - (p0 ? p0[2] : 0)) * f;
    }
  }
  const cy = Math.cos(o.yaw);
  const sy = Math.sin(o.yaw);
  return [o.x + (lx * cy + lz * sy) * scale, ly * scale + (o.yOffset ?? 0) * scale, o.z + (-lx * sy + lz * cy) * scale];
}
