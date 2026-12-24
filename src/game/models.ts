import { CubeSink } from "../engine/cubesink";
import { RGB, flashHex, mixHex, rgb, shadeHex } from "../engine/color";
import { hashSeed } from "../engine/rng";
import { clamp, TAU } from "../engine/math";
import { ActDef, EliteMod } from "./data/acts";
import { BuildStats, CharacterDef, CharacterPalette, Equipment, WeaponSpec } from "./types";
import { LayoutId, Obstacle } from "./layout";
import { ORDERS } from "./orders";
import type { Enemy, EBullet, Gib, Decal, Hazard, Particle, Pickup, PlayerState, Shot } from "./arena";

const ELITE_HEX: Record<EliteMod, number> = {
  frenzied: 0xff7a3a,
  armored: 0x8fb4ff,
  volatile: 0xffd24a,
  giant: 0xb06aff,
};

/** Darkens/brightens a hex color and returns a hex color (clamped per channel). */
function dh(hex: number, f: number): number {
  const r = Math.max(0, Math.min(255, Math.round(((hex >> 16) & 255) * f)));
  const g = Math.max(0, Math.min(255, Math.round(((hex >> 8) & 255) * f)));
  const b = Math.max(0, Math.min(255, Math.round((hex & 255) * f)));
  return (r << 16) | (g << 8) | b;
}

function hexOfRgb(c: RGB): number {
  return (Math.round(c[0] * 255) << 16) | (Math.round(c[1] * 255) << 8) | Math.round(c[2] * 255);
}

/** Draws cubes in an entity's local space (x = right, z = forward, y = up). One shared instance is reused. */
class ModelCtx {
  r!: CubeSink;
  ox = 0;
  oz = 0;
  yaw = 0;

  add(lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, hex: number, glow = 0, flash = 0, spin = 0): void {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    const x = this.ox + lx * c + lz * s;
    const z = this.oz - lx * s + lz * c;
    const color = flash > 0.01 ? flashHex(hex, flash) : rgb(hex);
    this.r.cube(x, ly, z, sx, sy, sz, color, this.yaw + spin, glow);
  }

  addRgb(lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, color: RGB, glow = 0, spin = 0): void {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    const x = this.ox + lx * c + lz * s;
    const z = this.oz - lx * s + lz * c;
    this.r.cube(x, ly, z, sx, sy, sz, color, this.yaw + spin, glow);
  }
}

const MC = new ModelCtx();

/** Points the shared ModelCtx at an entity and returns it (zero allocations). */
function useModel(r: CubeSink, ox: number, oz: number, yaw: number): ModelCtx {
  MC.r = r;
  MC.ox = ox;
  MC.oz = oz;
  MC.yaw = yaw;
  return MC;
}

function shadow(r: CubeSink, x: number, z: number, size: number): void {
  r.cube(x, 0.047, z, size, 0.012, size * 0.86, rgb(0x060406), 0, 0);
}

// ===========================================================================
// Environment
// ===========================================================================

function flame(r: CubeSink, x: number, y: number, z: number, hex: number, time: number, scale: number): void {
  const f1 = 1 + Math.sin(time * 9 + x * 3.1) * 0.14;
  const f2 = 1 + Math.sin(time * 12 + z * 2.3 + 1) * 0.2;
  r.cube(x, y + 0.1 * scale, z, 0.36 * scale, 0.4 * scale * f1, 0.36 * scale, rgb(hex), time * 0.7, 1);
  r.cube(x + 0.04 * scale, y + 0.4 * scale * f1, z - 0.03 * scale, 0.24 * scale, 0.32 * scale * f2, 0.24 * scale, shadeHex(hex, 1.5), time * 1.1, 1);
  r.cube(x - 0.05 * scale, y + 0.62 * scale * f1 * f2, z + 0.02 * scale, 0.13 * scale, 0.22 * scale, 0.13 * scale, mixHex(hex, 0xffffff, 0.65), time * 1.4, 1);
}

function drawBackdrop(r: CubeSink, act: ActDef): void {
  const p = act.palette;
  // Ring of distant monoliths with glowing windows.
  for (let i = 0; i < 16; i++) {
    const h = hashSeed(i, 91, act.id);
    const ang = (i / 16) * TAU + 0.22 + (h % 100) * 0.004;
    const rad = 20 + (h % 7) * 1.1;
    const x = Math.sin(ang) * rad * 1.12;
    const z = Math.cos(ang) * rad * 0.82;
    const w = 2.4 + ((h >> 3) % 5) * 0.55;
    const ht = 6 + ((h >> 6) % 7) * 1.1;
    const baseY = -3.2;
    const hex = dh(p.wallB, 0.5 + ((h >> 9) % 4) * 0.07);
    r.cube(x, baseY + ht / 2, z, w, ht, w, rgb(hex), 0, 0);
    r.cube(x, baseY + ht + 0.35, z, w * 0.68, 0.7, w * 0.68, rgb(dh(p.wallTop, 0.55)), 0, 0);
    const wins = 2 + ((h >> 12) % 3);
    for (let k = 0; k < wins; k++) {
      const wy = baseY + 1.8 + (k / Math.max(1, wins - 1)) * (ht - 3.4) + ((h >> (k + 2)) % 3) * 0.25;
      const wx = x + (((h >> (k + 5)) % 5) - 2) * w * 0.14;
      const wz = z + (z > 0 ? -w * 0.52 : w * 0.52);
      const flick = 0.62 + ((h >> (k + 9)) % 4) * 0.08;
      r.cube(wx, wy, wz, w * 0.15, 0.5, 0.12, rgb(p.torch), 0, flick);
    }
  }
  // Giant slabs behind the north wall for a strong silhouette.
  for (let i = 0; i < 5; i++) {
    const h = hashSeed(i, 77, act.id * 3);
    const x = (i - 2) * 9.5 + ((h % 5) - 2) * 0.8;
    const w = 4.2 + (h % 3) * 1.1;
    const ht = 11 + ((h >> 4) % 5) * 1.8;
    r.cube(x, ht / 2 - 5, -25 - (h % 4) * 1.6, w, ht, w, rgb(dh(p.wallA, 0.4)), 0, 0);
    r.cube(x, ht - 5 + 0.5, -25 - (h % 4) * 1.6, w * 0.5, 1.0, w * 0.5, rgb(dh(p.wallTop, 0.5)), 0, 0);
    r.cube(x, ht - 6.8, -24.6, 0.5, 1.8, 0.3, rgb(p.torch), 0, 0.42);
  }
}

function drawWalls(r: CubeSink, act: ActDef): void {
  const p = act.palette;
  const accentHex = hexOfRgb(act.accent);
  // North wall: 3 layers + crenellations, with a central gate.
  for (let ix = -13; ix <= 13; ix++) {
    for (let layer = 0; layer < 3; layer++) {
      const h = hashSeed(ix, layer, 11 + act.id);
      const hex = h % 3 === 0 ? p.wallB : p.wallA;
      r.cube(ix, 0.5 + layer, -8.05, 0.98, 0.98, 0.98, rgb(dh(hex, 0.82 + layer * 0.1)), 0, 0);
    }
    if (hashSeed(ix, 77, act.id) % 100 < 58) {
      r.cube(ix, 3.5, -8.05, 0.9, 0.9, 0.9, rgb(p.wallTop), 0, 0);
      if (hashSeed(ix, 78, act.id) % 100 < 30) r.cube(ix, 4.1, -8.05, 0.42, 0.42, 0.42, rgb(p.trim), 0, 0);
    }
    // South wall (kept low so it never hides the playable floor).
    {
      const h = hashSeed(ix, 5, 23 + act.id);
      r.cube(ix, 0.26, 8.05, 0.98, 0.52, 0.98, rgb(h % 3 === 0 ? p.wallB : p.wallA), 0, 0);
      if (h % 100 < 35) r.cube(ix, 0.64, 8.05, 0.55, 0.26, 0.55, rgb(p.wallTop), 0, 0);
    }
  }
  // The Gate on the north wall.
  const gateZ = -7.36;
  for (const side of [-1, 1]) {
    const gx = side * 2.55;
    for (let l = 0; l < 3; l++) {
      r.cube(gx, 0.55 + l * 0.95, gateZ, 0.8 - l * 0.03, 0.92, 0.72, rgb(l % 2 ? p.wallTop : p.wallA), 0, 0);
    }
    r.cube(gx, 3.42, gateZ, 0.98, 0.24, 0.88, rgb(p.trim), 0, 0);
    r.cube(gx, 3.72, gateZ, 0.42, 0.36, 0.42, rgb(p.wallTop), 0, 0);
  }
  r.cube(0, 3.3, gateZ, 6.5, 0.5, 0.74, rgb(dh(p.trim, 0.82)), 0, 0);
  r.cube(0, 3.76, gateZ, 4.2, 0.34, 0.62, rgb(p.wallTop), 0, 0);
  const gpulse = 0.82;
  r.cube(0, 3.32, gateZ + 0.4, 0.84, 0.36, 0.1, rgb(p.torch), 0, gpulse);
  r.cube(0, 3.32, gateZ + 0.47, 0.3, 0.3, 0.08, rgb(0xfff0c0), 0, 1);
  for (const side of [-1, 1]) {
    r.cube(side * 2.04, 1.55, gateZ + 0.2, 0.12, 2.3, 0.1, rgb(p.torch), 0, 0.5 + 0.3 * gpulse);
  }
  // East & west walls.
  for (let iz = -7; iz <= 7; iz++) {
    for (const side of [-1, 1]) {
      for (let layer = 0; layer < 2; layer++) {
        const h = hashSeed(iz, layer, side * 13 + 41 + act.id);
        r.cube(side * 13.05, 0.5 + layer, iz, 0.98, 0.98, 0.98, rgb(dh(h % 3 === 0 ? p.wallB : p.wallA, 0.84 + layer * 0.15)), 0, 0);
      }
      if (hashSeed(iz, 44, side * 3 + 17 + act.id) % 100 < 60) {
        r.cube(side * 13.05, 2.5, iz, 0.9, 0.9, 0.9, rgb(p.wallTop), 0, 0);
        if (hashSeed(iz, 45, side * 5 + act.id) % 100 < 26) r.cube(side * 13.05, 3.12, iz, 0.42, 0.42, 0.42, rgb(p.trim), 0, 0);
      }
    }
  }
  // Corner towers (taller on the far side).
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * 13.05;
      const cz = sz * 8.05;
      const layers = sz < 0 ? 5 : 4;
      for (let l = 0; l < layers; l++) {
        r.cube(cx, 0.5 + l, cz, 1.3 - l * 0.07, 0.98, 1.3 - l * 0.07, rgb(l % 2 ? p.wallA : p.wallB), 0, 0);
      }
      const topY = 0.5 + layers;
      r.cube(cx, topY, cz, 1.04, 0.24, 1.04, rgb(p.trim), 0, 0);
    }
  }
  // Hanging banners on the north wall.
  for (const bx of [-7.4, 7.4]) {
    r.cube(bx, 2.95, -7.5, 1.05, 0.1, 0.1, rgb(p.trim), 0, 0);
    r.cube(bx, 2.16, -7.49, 0.68, 1.42, 0.07, rgb(dh(accentHex, 0.55)), 0, 0);
    r.cube(bx, 2.16, -7.44, 0.32, 0.42, 0.06, rgb(accentHex), 0, 0.58);
    r.cube(bx, 1.4, -7.47, 0.74, 0.12, 0.09, rgb(p.trim), 0, 0);
    r.cube(bx - 0.24, 1.3, -7.49, 0.16, 0.16, 0.07, rgb(dh(accentHex, 0.55)), 0, 0);
    r.cube(bx + 0.24, 1.3, -7.49, 0.16, 0.16, 0.07, rgb(dh(accentHex, 0.55)), 0, 0);
  }
  // Wall torches.
  const torchXs = [-10.4, -4.6, 4.6, 10.4];
  torchXs.forEach((tx, i) => {
    r.cube(tx, 1.75, -7.5, 0.18, 0.36, 0.16, rgb(p.trim), 0, 0);
    r.cube(tx, 1.98, -7.42, 0.32, 0.12, 0.32, rgb(dh(p.trim, 0.7)), 0, 0);
  });
  for (const side of [-1, 1]) {
    for (const tz of [-2.6, 2.6]) {
      r.cube(side * 12.5, 1.66, tz, 0.16, 0.34, 0.18, rgb(p.trim), 0, 0);
    }
  }
  // Glowing runes along the north wall base.
  for (let ix = -11; ix <= 11; ix += 2) {
    if (Math.abs(ix) < 2.4) continue;
    r.cube(ix, 0.09, -7.46, 0.55, 0.06, 0.1, rgb(p.torch), 0, 0.62);
  }
}

function drawBrazierBase(r: CubeSink, x: number, z: number, act: ActDef, scale: number): void {
  const p = act.palette;
  r.cube(x, 0.11 * scale, z, 0.62 * scale, 0.22 * scale, 0.62 * scale, rgb(p.trim), 0, 0);
  r.cube(x, 0.42 * scale, z, 0.3 * scale, 0.42 * scale, 0.3 * scale, rgb(dh(p.trim, 0.7)), 0, 0);
  r.cube(x, 0.7 * scale, z, 0.72 * scale, 0.16 * scale, 0.72 * scale, rgb(p.wallTop), 0, 0);
}

function drawObstacle(r: CubeSink, o: Obstacle, act: ActDef): void {
  const p = act.palette;
  if (o.kind === "brazier") {
    drawBrazierBase(r, o.x, o.z, act, 1.0);
    return;
  }
  if (o.kind === "pillar") {
    r.cube(o.x, 0.12, o.z, 1.12, 0.24, 1.12, rgb(p.trim), 0, 0);
    for (let i = 0; i < 3; i++) {
      const w = 0.86 - i * 0.03;
      const y = 0.55 + i * 0.62;
      r.cube(o.x, y, o.z, w, 0.6, w, rgb(i % 2 ? p.wallB : p.wallA), 0, 0);
    }
    r.cube(o.x, 1.12, o.z, 0.94, 0.1, 0.94, rgb(p.trim), 0, 0);
    r.cube(o.x, 2.24, o.z, 1.02, 0.22, 1.02, rgb(p.wallTop), 0, 0);
    const pulse = 0.82;
    r.cube(o.x, 2.46, o.z, 0.34, 0.24, 0.34, rgb(p.torch), 0, pulse);
    // glowing slits on all four sides
    for (const s of [-1, 1]) {
      r.cube(o.x, 1.42, o.z + s * 0.43, 0.12, 0.44, 0.05, rgb(p.torch), 0, pulse * 0.8);
      r.cube(o.x + s * 0.43, 1.42, o.z, 0.05, 0.44, 0.12, rgb(p.torch), 0, pulse * 0.8);
    }
    return;
  }
  // Wall block
  const alongZ = o.hz >= o.hx;
  const len = alongZ ? o.hz * 2 : o.hx * 2;
  const wid = alongZ ? o.hx * 2 : o.hz * 2;
  const count = Math.max(1, Math.round(len / 0.9));
  const step = len / count;
  for (let i = 0; i < count; i++) {
    const off = -len / 2 + step * (i + 0.5);
    const cx = alongZ ? o.x : o.x + off;
    const cz = alongZ ? o.z + off : o.z;
    const h1 = hashSeed(i, o.seed, 5);
    const hex = h1 % 3 === 0 ? p.wallB : p.wallA;
    if (alongZ) {
      r.cube(cx, 0.44, cz, wid, 0.88, step * 0.97, rgb(hex), 0, 0);
      r.cube(cx, 1.16, cz, wid * 0.9, 0.58, step * 0.9, rgb(dh(hex, 0.86)), 0, 0);
    } else {
      r.cube(cx, 0.44, cz, step * 0.97, 0.88, wid, rgb(hex), 0, 0);
      r.cube(cx, 1.16, cz, step * 0.9, 0.58, wid * 0.9, rgb(dh(hex, 0.86)), 0, 0);
    }
  }
  const pulse = 0.78;
  r.cube(o.x, o.h + 0.08, o.z, 0.36, 0.14, 0.36, rgb(p.torch), 0, pulse);
  r.cube(o.x, o.h + 0.03, o.z, 0.5, 0.06, 0.5, rgb(p.wallTop), 0, 0);
}

function drawAmbient(r: CubeSink, act: ActDef, time: number): void {
  const p = act.palette;
  const count = act.ambient === "spores" ? 54 : 42;
  for (let i = 0; i < count; i++) {
    const h = hashSeed(i, 555, act.id);
    const hx = (h % 1000) / 1000;
    const hz = ((h >> 10) % 1000) / 1000;
    const speed = 0.3 + (((h >> 20) % 100) / 100) * 0.65;
    const baseY = ((h >> 5) % 1000) / 1000;
    const y = ((baseY * 7 + time * speed) % 7) + 0.2;
    const drift = act.ambient === "spores" ? 1.4 : 0.7;
    const x = (hx - 0.5) * 30 + Math.sin(time * 0.5 + i) * drift;
    const z = (hz - 0.5) * 20 + Math.cos(time * 0.4 + i * 1.7) * drift;
    const s = 0.06 + ((h >> 14) % 5) * 0.018;
    let colHex = p.torch;
    if (act.ambient === "shards" && i % 3 === 0) colHex = 0xffffff;
    if (act.ambient === "spores" && i % 4 === 0) colHex = 0xd8ff8a;
    r.cube(x, y, z, s, s, s, rgb(colHex), time * 0.6 + i, 0.9);
  }
}

export function drawArenaShell(r: CubeSink, act: ActDef, layout: LayoutId, obstacles: Obstacle[]): void {
  const p = act.palette;
  // The abyss below the diorama glows faintly.
  r.cube(0, -2.7, 0, 130, 0.2, 130, shadeHex(p.abyss, 0.36), 0, 0.3);
  drawBackdrop(r, act);

  // Floor tiles
  for (let ix = -12; ix <= 12; ix++) {
    for (let iz = -7; iz <= 7; iz++) {
      const h = hashSeed(ix + 101, iz + 57, act.id * 31);
      const pick = h % 100;
      const checker = (ix + iz) & 1;
      let baseHex = checker === 0 ? p.floorA : p.floorB;
      if (pick < 12) baseHex = p.floorC;
      r.cube(ix, -0.06, iz, 0.97, 0.12, 0.97, rgb(baseHex), 0, 0);
      const diamond = Math.abs(ix) + Math.abs(iz);
      let innerHex = dh(baseHex, pick < 86 ? 1.1 : 0.9);
      let innerSize = 0.72;
      if (diamond === 9) {
        innerHex = dh(p.trim, 0.72);
        innerSize = 0.8;
      } else if (Math.abs(ix) <= 1 && Math.abs(iz) <= 1) {
        innerHex = dh(p.trim, 0.78);
        innerSize = 0.8;
      } else if (diamond === 4) {
        innerHex = dh(p.trim, 0.58);
      }
      r.cube(ix, 0.008, iz, innerSize, 0.02, innerSize, rgb(innerHex), 0, 0);
      const h2 = hashSeed(ix + 7, iz + 13, act.id * 17 + 5) % 100;
      if (h2 < 5) {
        const cx = ix + ((h2 % 5) - 2) * 0.09;
        const cz = iz + (((h2 >> 2) % 5) - 2) * 0.09;
        r.cube(cx, 0.025, cz, 0.34, 0.02, 0.08, rgb(p.seam), 0.7 + (h2 % 3) * 0.4, 0);
        r.cube(cx + 0.1, 0.025, cz + 0.06, 0.22, 0.02, 0.07, rgb(p.seam), 0.3, 0);
      } else if (h2 < 12) {
        r.cube(ix + 0.2, 0.07, iz - 0.15, 0.12, 0.1, 0.16, rgb(p.wallTop), h2 * 0.7, 0);
      }
    }
  }
  // Inner trim line on the floor edge
  for (let ix = -12; ix <= 12; ix++) {
    r.cube(ix, 0.015, -7.35, 0.86, 0.03, 0.1, rgb(dh(p.trim, 0.75)), 0, 0);
    r.cube(ix, 0.015, 7.35, 0.86, 0.03, 0.1, rgb(dh(p.trim, 0.6)), 0, 0);
  }
  drawWalls(r, act);

  // Glowing rune diamonds at the four cardinal points of the arena.
  for (const [rx, rz] of [[4, 0], [-4, 0], [0, 4], [0, -4]] as const) {
    r.cube(rx, 0.03, rz, 0.42, 0.02, 0.42, rgb(p.torch), Math.PI / 4, 0.7);
    r.cube(rx, 0.036, rz, 0.2, 0.02, 0.2, rgb(0xfff0c0), Math.PI / 4, 1);
  }
  for (const o of obstacles) drawObstacle(r, o, act);
  void layout;
}

/** Animated set dressing that is drawn every frame on top of the cached static shell. */
export function drawArenaDynamic(r: CubeSink, act: ActDef, obstacles: Obstacle[], time: number): void {
  const p = act.palette;
  // Gate flames.
  for (const side of [-1, 1]) flame(r, side * 2.55, 3.95, -7.36, p.torch, time + side, 0.4);
  // Corner tower flames.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const layers = sz < 0 ? 5 : 4;
      flame(r, sx * 13.05, 0.5 + layers + 0.3, sz * 8.05, p.torch, time + sx + sz * 2, 0.62);
    }
  }
  // Wall torches.
  const torchXs = [-10.4, -4.6, 4.6, 10.4];
  torchXs.forEach((tx, i) => flame(r, tx, 2.1, -7.4, p.torch, time + i * 1.7, 0.46));
  for (const side of [-1, 1]) {
    for (const tz of [-2.6, 2.6]) flame(r, side * 12.4, 1.94, tz, p.torch, time + tz + side * 2, 0.38);
  }
  // Brazier obstacles.
  for (const o of obstacles) {
    if (o.kind !== "brazier") continue;
    flame(r, o.x, 0.84, o.z, p.torch, time + o.seed, 0.56);
    r.cube(o.x + 0.22, 0.86, o.z, 0.09, 0.09, 0.09, rgb(p.torch), time, 1);
    r.cube(o.x - 0.22, 0.88, o.z + 0.1, 0.08, 0.08, 0.08, rgb(p.torch), -time, 1);
  }
  // Floating debris cubes drifting in the void.
  for (let i = 0; i < 16; i++) {
    const h = hashSeed(i, 33, act.id * 7);
    const ang = (i / 16) * TAU + 0.5;
    const rad = 16.5 + (h % 6) * 1.4;
    const x = Math.sin(ang) * rad * 1.1;
    const z = Math.cos(ang) * rad * 0.8;
    const y = 1.2 + ((h >> 4) % 9) * 0.65 + Math.sin(time * 0.5 + i * 1.3) * 0.35;
    const s = 0.35 + ((h >> 8) % 4) * 0.2;
    const emissive = h % 100 < 28;
    r.cube(x, y, z, s, s, s, emissive ? rgb(p.torch) : shadeHex(dh(p.wallTop, 0.9), 0.6), time * 0.25 + i, emissive ? 0.8 : 0);
  }
  drawAmbient(r, act, time);
}

export function drawDecals(r: CubeSink, decals: Decal[], gibs: Gib[]): void {
  for (let i = 0; i < decals.length; i++) {
    const d = decals[i];
    r.cube(d.x, 0.032 + (i % 24) * 0.0005, d.z, d.size, 0.012, d.size * 0.82, d.color, d.yaw, 0);
  }
  for (const g of gibs) {
    r.cube(g.x, 0.05 + g.size * 0.4, g.z, g.size, g.size * 0.8, g.size * 0.9, g.color, g.yaw, 0);
  }
}

export function drawHazards(r: CubeSink, hazards: Hazard[], time: number): void {
  for (const h of hazards) {
    if (!h.exploded) {
      const k = 1 - h.t / h.dur;
      const pulse = 0.55 + 0.45 * Math.sin(time * 18);
      const size = 1.9 * (1 - k * 0.3);
      const half = size / 2;
      const th = 0.1;
      const glow = 0.55 + 0.35 * pulse;
      r.cube(h.x, 0.05, h.z - half, size, 0.03, th, rgb(0xff8a2a), 0, glow);
      r.cube(h.x, 0.05, h.z + half, size, 0.03, th, rgb(0xff8a2a), 0, glow);
      r.cube(h.x - half, 0.05, h.z, th, 0.03, size, rgb(0xff8a2a), 0, glow);
      r.cube(h.x + half, 0.05, h.z, th, 0.03, size, rgb(0xff8a2a), 0, glow);
      r.cube(h.x, 0.044, h.z, size * 0.4, 0.02, size * 0.4, rgb(0xff5a1a), Math.PI / 4, 0.2 + 0.45 * k);
      const fallY = 6.8 * (1 - k) + 0.45;
      r.cube(h.x, fallY, h.z, 0.28, 0.28, 0.28, rgb(0xff8a2a), time * 5, 1);
    } else {
      const k = Math.max(0, h.gone / 0.25);
      const s = 2.3 * (1.25 - k * 0.5);
      r.cube(h.x, 0.06, h.z, s, 0.03, s, rgb(0xffb347), 0, k);
    }
  }
}

export function drawPortal(r: CubeSink, x: number, z: number, t: number, time: number, act: ActDef): void {
  void act;
  const col = 0x5cffd0;
  const pulse = 0.7 + 0.3 * Math.sin(time * 4);
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + time * 0.8;
    r.cube(x + Math.sin(a) * 0.95, 0.08, z + Math.cos(a) * 0.95, 0.2, 0.12, 0.2, rgb(col), a, 0.85 * pulse);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = x + sx * 0.9;
      const pz = z + sz * 0.9;
      r.cube(px, 0.3, pz, 0.26, 0.6, 0.26, rgb(0x1c2a2c), 0, 0);
      r.cube(px, 0.72, pz, 0.32, 0.16, 0.32, rgb(0x2e4a48), 0, 0);
      r.cube(px, 0.94 + Math.sin(time * 3 + sx + sz) * 0.05, pz, 0.16, 0.16, 0.16, rgb(col), time * 2, 1);
    }
  }
  const grow = Math.min(1, t / 0.45);
  for (let i = 0; i < 5; i++) {
    const s = Math.max(0.05, (0.5 - i * 0.075) * grow);
    const y = 0.35 + i * 0.36 + Math.sin(time * 2.4 + i * 0.9) * 0.08;
    const a = time * (1.5 + i * 0.3) + i;
    const rad = 0.16 * (1 - i / 8);
    r.cube(x + Math.sin(a) * rad, y, z + Math.cos(a) * rad, s, 0.2, s, rgb(i % 2 ? 0x36c9aa : col), a, i === 4 ? 0.9 : 0.6);
  }
  for (let i = 0; i < 5; i++) {
    const a = time * 1.2 + i * 1.26;
    r.cube(x + Math.sin(a) * 1.25, 0.75 + 0.35 * Math.sin(time * 2 + i), z + Math.cos(a) * 1.25, 0.1, 0.1, 0.1, rgb(col), a, 1);
  }
}

export function drawPickups(r: CubeSink, pickups: Pickup[], time: number): void {
  for (const pk of pickups) {
    if (pk.dead) continue;
    const bob = Math.sin(time * 4 + pk.age * 5) * 0.08;
    if (pk.kind === "ash") {
      r.cube(pk.x, 0.042, pk.z, 0.26, 0.012, 0.26, rgb(0x060406), 0, 0);
      r.cube(pk.x, 0.42 + bob, pk.z, 0.2, 0.2, 0.2, rgb(0xffd24a), time * 3 + pk.age, 0.95);
      r.cube(pk.x, 0.42 + bob, pk.z, 0.1, 0.27, 0.1, rgb(0xfff0a0), time * 3 + pk.age, 1);
    } else {
      r.cube(pk.x, 0.042, pk.z, 0.36, 0.012, 0.36, rgb(0x060406), 0, 0);
      const s = 0.3 + 0.03 * Math.sin(time * 6 + pk.age);
      r.cube(pk.x, 0.45 + bob, pk.z, s, s, s, rgb(0xff4d6a), time * 1.5, 0.85);
      r.cube(pk.x, 0.45 + bob, pk.z, s * 0.42, s * 0.42, s * 1.1, rgb(0xffe0e6), 0, 1);
      r.cube(pk.x, 0.45 + bob, pk.z, s * 1.1, s * 0.42, s * 0.42, rgb(0xffe0e6), 0, 1);
    }
  }
}

/** Boss pattern wind-up tell: a pulsing ring (and warning square for heavy patterns) on the floor. */
export function drawCastTelegraph(
  r: CubeSink,
  x: number,
  z: number,
  pattern: string | null,
  stateT: number,
  total: number,
  time: number,
  radius: number,
): void {
  const k = clamp(1 - stateT / total, 0, 1);
  const color = pattern === "cleave" ? 0xff7a2a : pattern === "devour" ? 0xa6ff3a : pattern === "mirror" ? 0xff4ad8 : 0xffd24a;
  const rr = radius + 0.55 + (1 - k) * 0.7;
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + time * (pattern === "mirror" ? -2.5 : 2.5);
    const s = 0.17 + 0.06 * Math.sin(time * 18 + i);
    r.cube(x + Math.sin(a) * rr, 0.05, z + Math.cos(a) * rr, s, 0.04, 0.12, rgb(color), -a, 0.9);
  }
  if (pattern === "cleave" || pattern === "devour") {
    const size = (radius * 2 + 1.5) * (0.7 + 0.3 * k);
    const half = size / 2;
    const th = 0.08;
    r.cube(x, 0.045, z - half, size, 0.03, th, rgb(color), 0, 0.8);
    r.cube(x, 0.045, z + half, size, 0.03, th, rgb(color), 0, 0.8);
    r.cube(x - half, 0.045, z, th, 0.03, size, rgb(color), 0, 0.8);
    r.cube(x + half, 0.045, z, th, 0.03, size, rgb(color), 0, 0.8);
  }
}

export function drawSpawnTelegraph(
  r: CubeSink,
  x: number,
  z: number,
  radius: number,
  spawnT: number,
  isBoss: boolean,
  time: number,
  act: ActDef,
): void {
  const total = isBoss ? 1.0 : 0.82;
  const k = clamp(1 - spawnT / total, 0, 1);
  const size = Math.max(0.7, radius * 2.1) * (1.25 - 0.25 * k);
  const half = size / 2;
  const pulse = 0.55 + 0.45 * Math.sin(time * 22 + x);
  const th = 0.07;
  const glow = 0.55 + 0.4 * pulse;
  r.cube(x, 0.05, z - half, size, 0.03, th, rgb(0xff3b30), 0, glow);
  r.cube(x, 0.05, z + half, size, 0.03, th, rgb(0xff3b30), 0, glow);
  r.cube(x - half, 0.05, z, th, 0.03, size, rgb(0xff3b30), 0, glow);
  r.cube(x + half, 0.05, z, th, 0.03, size, rgb(0xff3b30), 0, glow);
  r.cube(x, 0.043, z, size * 0.3, 0.02, size * 0.3, rgb(0xff3b30), Math.PI / 4, 0.15 + 0.45 * k);
  for (let i = 0; i < 4; i++) {
    const a = time * 3 + i * 1.6;
    const rad = radius * 0.7;
    const y = 0.15 + ((time * 1.6 + i * 0.25) % 1) * 1.2;
    r.cube(x + Math.sin(a) * rad, y, z + Math.cos(a) * rad, 0.07, 0.07, 0.07, rgb(0xff6a3c), a, 0.9);
  }
  if (isBoss) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + time * 0.5;
      r.cube(x + Math.sin(a) * radius * 1.55, 0.3 + k * 0.9, z + Math.cos(a) * radius * 1.55, 0.22, 0.5 + k, 0.22, rgb(act.boss.palette.glow), a, 0.85);
    }
  }
}

export function drawChargeTelegraph(
  r: CubeSink,
  x: number,
  z: number,
  dx: number,
  dz: number,
  length: number,
  stateT: number,
  total: number,
  time: number,
  radius: number,
): void {
  const k = clamp(1 - stateT / total, 0, 1);
  const yaw = Math.atan2(dx, dz);
  const steps = Math.floor(length / 0.55);
  const reach = radius + 0.5 + length * (0.35 + 0.65 * k);
  for (let i = 0; i < steps; i++) {
    const d = radius + 0.55 + i * 0.55;
    if (d > reach) break;
    const s = 0.34 - i * 0.012;
    const px = x + dx * d;
    const pz = z + dz * d;
    const pulse = 0.4 + 0.4 * Math.sin(time * 20 - i * 0.8);
    r.cube(px, 0.06, pz, s, 0.03, s, rgb(0xff5a2a), yaw + Math.PI / 4, pulse);
  }
}

// ===========================================================================
// Player
// ===========================================================================

function drawWeapon(m: ModelCtx, w: WeaponSpec, kick: number, pal: CharacterPalette, time: number, kickAmt: number): void {
  const x = 0.31;
  const y = 0.84;
  const z = 0.6 - kick;
  const k = kickAmt;
  switch (w.archetype) {
    case "scattergun":
    case "meatgrinder": {
      m.add(x, y, z + 0.06, 0.2, 0.2, 0.46, 0x4a3a2c, 0, 0);
      m.add(x, y + 0.06, z + 0.4, 0.075, 0.075, 0.34, 0x26221e, 0, 0);
      m.add(x - 0.06, y + 0.06, z + 0.4, 0.075, 0.075, 0.34, 0x26221e, 0, 0);
      m.add(x + 0.06, y + 0.06, z + 0.4, 0.075, 0.075, 0.34, 0x26221e, 0, 0);
      m.add(x, y - 0.02, z - 0.22, 0.16, 0.2, 0.22, 0x5a4636, 0, 0);
      m.add(x, y + 0.02, z + 0.02, 0.21, 0.06, 0.2, pal.accent, 0, 0);
      m.addRgb(x, y + 0.06, z + 0.58, 0.2, 0.07, 0.05, w.color, 0.9);
      break;
    }
    case "repeater":
    case "whisk": {
      m.add(x, y, z + 0.04, 0.18, 0.18, 0.42, 0x2c3a40, 0, 0);
      m.add(x, y + 0.05, z + 0.42, 0.09, 0.09, 0.42, 0x1e282c, 0, 0);
      m.add(x + 0.12, y - 0.1, z + 0.02, 0.2, 0.2, 0.18, pal.accent, 0, 0);
      m.add(x, y + 0.1, z + 0.02, 0.1, 0.05, 0.24, pal.accent, 0, 0);
      m.addRgb(x, y + 0.05, z + 0.66, 0.1, 0.1, 0.07, w.color, 1);
      break;
    }
    case "handcannon":
    case "deadweight": {
      m.add(x, y, z + 0.1, 0.24, 0.26, 0.55, 0x3a2a26, 0, 0);
      m.add(x, y + 0.07, z + 0.5, 0.18, 0.18, 0.36, 0x241e1c, 0, 0);
      m.add(x, y + 0.07, z + 0.7, 0.27, 0.27, 0.09, pal.accent, 0, 0);
      m.add(x, y - 0.2, z - 0.04, 0.16, 0.24, 0.16, 0x241e1c, 0, 0);
      m.addRgb(x, y + 0.07, z + 0.75, 0.14, 0.14, 0.05, w.color, 1);
      break;
    }
    case "hexorb":
    case "sermon": {
      // Floating cursed cube + orbiting shards, no gun.
      const bob = Math.sin(time * 3.2) * 0.06;
      m.addRgb(0.4, 1.02 + bob, 0.62, 0.28, 0.28, 0.28, w.color, 0.95, time * 2.6);
      m.addRgb(0.4, 1.02 + bob, 0.62, 0.13, 0.34, 0.13, [1, 1, 1], 1, time * 2.6);
      for (let i = 0; i < 3; i++) {
        const a = time * 3.4 + (i * TAU) / 3;
        m.addRgb(0.4 + Math.sin(a) * 0.26, 1.02 + bob + Math.cos(a * 1.3) * 0.12, 0.62 + Math.cos(a) * 0.26, 0.09, 0.09, 0.09, w.color, 1, time * 3 + i);
      }
      m.add(0.31, 0.92 + bob * 0.5, 0.42, 0.16, 0.16, 0.16, pal.skin, 0, 0);
      break;
    }
    default: {
      // Nailgun
      m.add(x, y, z + 0.08, 0.16, 0.2, 0.5, 0x3a3a44, 0, 0);
      m.add(x, y + 0.12, z + 0.04, 0.12, 0.06, 0.3, pal.accent, 0, 0);
      m.add(x, y + 0.04, z + 0.38, 0.08, 0.08, 0.28, 0x22222a, 0, 0);
      m.add(x, y - 0.14, z + 0.02, 0.1, 0.22, 0.12, pal.accent, 0, 0);
      m.addRgb(x, y + 0.04, z + 0.54, 0.1, 0.1, 0.06, w.color, 1);
      break;
    }
  }
  void k;
}

export function drawPlayer(
  r: CubeSink,
  p: PlayerState,
  ch: CharacterDef,
  eq: Equipment,
  weapon: WeaponSpec,
  time: number,
  stats: BuildStats,
): void {
  if (!p.alive) return;
  // High-contrast floor ring so the player stays readable in the middle of a horde. Drawn even
  // during i-frame blink.
  const ringPulse = 0.88 + Math.sin(time * 4.5) * 0.12;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + time * 0.5;
    r.cube(p.x + Math.sin(a) * 0.82, 0.04, p.z + Math.cos(a) * 0.82, 0.2 * ringPulse, 0.05, 0.1, rgb(0xfff3c8), -a, 1);
  }
  // I-frame blink (not while dashing).
  if (p.iframes > 0 && p.dashT <= 0 && p.hurtFlash <= 0.05 && Math.floor(time * 26) % 2 === 0) return;

  const pal = ch.palette;
  const flash = p.hurtFlash;
  const m = useModel(r, p.x, p.z, p.yaw);
  const bob = Math.sin(p.walkPhase * 2) * 0.03;
  const moving = Math.hypot(p.vx, p.vz) > 0.7;
  const swing = moving ? Math.sin(p.walkPhase) * 0.16 : 0;
  shadow(r, p.x, p.z, 0.95);

  // Cape / banner on the back (class accent)
  m.add(0, 0.8 + bob, -0.24, 0.42, 0.52, 0.08, dh(pal.armor, 0.75), 0, flash);
  // Legs
  m.add(-0.13, 0.22 + Math.abs(swing) * 0.05, swing, 0.16, 0.42, 0.18, dh(pal.body, 0.85), 0, flash);
  m.add(0.13, 0.22 + Math.abs(swing) * 0.05, -swing, 0.16, 0.42, 0.18, dh(pal.body, 0.85), 0, flash);
  m.add(-0.13, 0.08, swing + 0.03, 0.19, 0.14, 0.26, dh(pal.body, 0.55), 0, flash);
  m.add(0.13, 0.08, -swing + 0.03, 0.19, 0.14, 0.26, dh(pal.body, 0.55), 0, flash);
  // Torso
  m.add(0, 0.68 + bob, 0, 0.48, 0.5, 0.32, pal.armor, 0, flash);
  m.add(0, 0.73 + bob, 0.17, 0.26, 0.24, 0.06, pal.accent, 0, flash);
  m.add(0, 0.75 + bob, 0.21, 0.1, 0.1, 0.04, pal.glow, 0.55, 0);
  m.add(0, 0.45 + bob, 0, 0.52, 0.1, 0.36, dh(pal.accent, 0.65), 0, flash);
  // Shoulders
  m.add(-0.33, 0.88 + bob, 0, 0.2, 0.16, 0.24, dh(pal.armor, 0.8), 0, flash);
  m.add(0.33, 0.88 + bob, 0, 0.2, 0.16, 0.24, dh(pal.armor, 0.8), 0, flash);
  // Head + glowing eyes + horns
  m.add(0, 1.14 + bob, 0.02, 0.36, 0.34, 0.34, pal.skin, 0, flash);
  m.add(-0.085, 1.17 + bob, 0.2, 0.075, 0.06, 0.04, pal.glow, 1, 0);
  m.add(0.085, 1.17 + bob, 0.2, 0.075, 0.06, 0.04, pal.glow, 1, 0);
  m.add(-0.21, 1.36 + bob, 0, 0.1, 0.2, 0.1, pal.accent, 0, flash);
  m.add(0.21, 1.36 + bob, 0, 0.1, 0.2, 0.1, pal.accent, 0, flash);
  m.add(-0.27, 1.49 + bob, 0, 0.08, 0.14, 0.08, pal.accent, 0, flash);
  m.add(0.27, 1.49 + bob, 0, 0.08, 0.14, 0.08, pal.accent, 0, flash);
  // Left arm
  m.add(-0.32, 0.68 + bob, -swing * 0.7, 0.14, 0.36, 0.14, dh(pal.body, 0.95), 0, flash);
  // Right arm + weapon
  const kick = p.weaponKick * 0.09;
  m.add(0.31, 0.8 + bob, 0.2 - kick * 0.5, 0.14, 0.14, 0.36, dh(pal.body, 0.95), 0, flash);
  m.add(0.31, 0.8 + bob, 0.42 - kick, 0.16, 0.16, 0.16, pal.skin, 0, flash);
  drawWeapon(m, weapon, kick, pal, time, p.weaponKick);

  // Dash ghosting cubes around the player
  if (p.dashT > 0) {
    m.addRgb(-0.4, 0.7, -0.1, 0.2, 0.5, 0.2, rgb(pal.glow), 0.7, 0);
    m.addRgb(0.4, 0.7, -0.1, 0.2, 0.5, 0.2, rgb(pal.glow), 0.7, 0);
  }
  void eq;
  void stats;
}

// ===========================================================================
// Enemies
// ===========================================================================

function drawCrown(m: ModelCtx, y: number, z: number, s: number, hex: number): void {
  m.add(-0.17 * s, y, z, 0.1 * s, 0.18 * s, 0.1 * s, hex, 0.9, 0);
  m.add(0, y + 0.04 * s, z, 0.11 * s, 0.24 * s, 0.11 * s, hex, 0.9, 0);
  m.add(0.17 * s, y, z, 0.1 * s, 0.18 * s, 0.1 * s, hex, 0.9, 0);
}

function drawGrunt(r: CubeSink, e: Enemy, act: ActDef, time: number): void {
  const tint = act.tints.grunt;
  const s = e.sizeMul;
  const hop = Math.abs(Math.sin(e.walkPhase)) * 0.09;
  const f = e.hitFlash;
  const m = useModel(r, e.x, e.z, e.yaw);
  shadow(r, e.x, e.z, 0.92 * s);
  const sw = Math.sin(e.walkPhase) * 0.18;
  // feet
  m.add(-0.2 * s, 0.09, sw, 0.22 * s, 0.16 * s, 0.3 * s, dh(tint, 0.45), 0, f);
  m.add(0.2 * s, 0.09, -sw, 0.22 * s, 0.16 * s, 0.3 * s, dh(tint, 0.45), 0, f);
  // body
  m.add(0, 0.56 + hop, 0, 0.72 * s, 0.62 * s, 0.64 * s, tint, 0, f);
  m.add(0, 0.27 + hop * 0.5, 0.02, 0.74 * s, 0.2 * s, 0.66 * s, dh(tint, 0.65), 0, f);
  // arms
  m.add(-0.46 * s, 0.6 + hop, sw * 0.9, 0.18 * s, 0.36 * s, 0.18 * s, dh(tint, 0.85), 0, f);
  m.add(0.46 * s, 0.6 + hop, -sw * 0.9, 0.18 * s, 0.36 * s, 0.18 * s, dh(tint, 0.85), 0, f);
  m.add(-0.48 * s, 0.4 + hop, sw * 0.9 + 0.05, 0.22 * s, 0.2 * s, 0.22 * s, dh(tint, 1.1), 0, f);
  m.add(0.48 * s, 0.4 + hop, -sw * 0.9 + 0.05, 0.22 * s, 0.2 * s, 0.22 * s, dh(tint, 1.1), 0, f);
  // head
  m.add(0, 1.03 + hop, 0.12 * s, 0.46 * s, 0.4 * s, 0.42 * s, dh(tint, 1.15), 0, f);
  m.add(-0.11 * s, 1.08 + hop, 0.34 * s, 0.09 * s, 0.08 * s, 0.05, 0xffe066, 1, 0);
  m.add(0.11 * s, 1.08 + hop, 0.34 * s, 0.09 * s, 0.08 * s, 0.05, 0xffe066, 1, 0);
  m.add(-0.1 * s, 0.88 + hop, 0.33 * s, 0.07 * s, 0.1 * s, 0.06, 0xe8dfc8, 0, f);
  m.add(0.1 * s, 0.88 + hop, 0.33 * s, 0.07 * s, 0.1 * s, 0.06, 0xe8dfc8, 0, f);
  if (e.elite) {
    drawCrown(m, 1.34 + hop, 0.12 * s, s, ELITE_HEX[e.mod ?? "frenzied"]);
    m.addRgb(0, 0.7 + hop, 0.33 * s, 0.16 * s, 0.16 * s, 0.05, rgb(ELITE_HEX[e.mod ?? "frenzied"]), 0.9);
  }
  void time;
}

function drawSpitter(r: CubeSink, e: Enemy, act: ActDef, time: number): void {
  const tint = act.tints.spitter;
  const s = e.sizeMul;
  const float = Math.sin(e.anim * 2.2 + e.orbitAngle) * 0.09;
  const f = e.hitFlash;
  const m = useModel(r, e.x, e.z, e.yaw);
  shadow(r, e.x, e.z, 0.82 * s);
  const charge = e.cd < 0.3 ? 1 : 0;
  const pulse = 1 + Math.sin(e.anim * 5) * 0.08;
  // tendrils
  m.add(-0.16 * s, 0.62 + float, 0.05, 0.12 * s, 0.24 * s, 0.12 * s, dh(tint, 0.6), 0, f);
  m.add(0.16 * s, 0.58 + float, -0.05, 0.12 * s, 0.28 * s, 0.12 * s, dh(tint, 0.6), 0, f);
  // body
  m.add(0, 0.98 + float, 0, 0.64 * s, 0.64 * s, 0.6 * s, tint, 0, f);
  m.add(0, 1.31 + float, -0.04, 0.44 * s, 0.18 * s, 0.4 * s, dh(tint, 1.2), 0, f);
  // side sacs
  m.add(-0.39 * s, 0.88 + float, 0, 0.22 * s * pulse, 0.26 * s * pulse, 0.24 * s, dh(tint, 0.8), 0, f);
  m.add(0.39 * s, 0.88 + float, 0, 0.22 * s * pulse, 0.26 * s * pulse, 0.24 * s, dh(tint, 0.8), 0, f);
  // glowing maw
  const ms = 1 + charge * 0.14;
  m.add(0, 0.96 + float, 0.31 * s, 0.34 * s * ms, 0.26 * s * ms, 0.1 * s, dh(tint, 1.5), 1, 0);
  m.add(0, 0.96 + float, 0.37 * s, 0.17 * s, 0.11 * s, 0.05, 0x1a1a10, 0, 0);
  // eyes
  m.add(-0.16 * s, 1.21 + float, 0.28 * s, 0.08 * s, 0.08 * s, 0.06, 0xffe066, 1, 0);
  m.add(0.16 * s, 1.21 + float, 0.28 * s, 0.08 * s, 0.08 * s, 0.06, 0xffe066, 1, 0);
  if (e.elite) drawCrown(m, 1.48 + float, -0.02, s, ELITE_HEX[e.mod ?? "frenzied"]);
  void time;
}

function drawBrute(r: CubeSink, e: Enemy, act: ActDef, time: number): void {
  const tint = act.tints.brute;
  const s = e.sizeMul;
  const f = e.hitFlash;
  const windup = e.state === "windup";
  const charging = e.state === "charge";
  const shakeX = windup ? Math.sin(time * 46) * 0.045 : 0;
  const m = useModel(r, e.x + shakeX, e.z, e.yaw);
  const bob = Math.abs(Math.sin(e.walkPhase)) * 0.07;
  const sw = Math.sin(e.walkPhase) * 0.2;
  const lean = charging ? 0.16 : 0;
  const coreHex = act.palette.torch;
  const corePulse = windup ? 1.18 + 0.1 * Math.sin(time * 24) : 1 + 0.08 * Math.sin(e.anim * 6);
  shadow(r, e.x, e.z, 1.55 * s);
  // legs
  m.add(-0.28 * s, 0.27, sw, 0.32 * s, 0.52 * s, 0.36 * s, dh(tint, 0.55), 0, f);
  m.add(0.28 * s, 0.27, -sw, 0.32 * s, 0.52 * s, 0.36 * s, dh(tint, 0.55), 0, f);
  m.add(-0.28 * s, 0.09, sw + 0.06, 0.36 * s, 0.18 * s, 0.46 * s, dh(tint, 0.4), 0, f);
  m.add(0.28 * s, 0.09, -sw + 0.06, 0.36 * s, 0.18 * s, 0.46 * s, dh(tint, 0.4), 0, f);
  // torso
  m.add(0, 1.02 + bob, lean, 1.06 * s, 0.95 * s, 0.82 * s, tint, 0, f);
  m.add(0, 0.6 + bob, lean, 0.94 * s, 0.3 * s, 0.86 * s, dh(tint, 0.65), 0, f);
  // shoulders + arms + fists
  m.add(-0.72 * s, 1.4 + bob, lean, 0.48 * s, 0.48 * s, 0.52 * s, dh(tint, 0.8), 0, f);
  m.add(0.72 * s, 1.4 + bob, lean, 0.48 * s, 0.48 * s, 0.52 * s, dh(tint, 0.8), 0, f);
  const armSwing = charging ? 0.3 : sw * 0.5;
  m.add(-0.84 * s, 0.96 + bob, lean + armSwing, 0.36 * s, 0.82 * s, 0.38 * s, dh(tint, 0.92), 0, f);
  m.add(0.84 * s, 0.96 + bob, lean - armSwing, 0.36 * s, 0.82 * s, 0.38 * s, dh(tint, 0.92), 0, f);
  m.add(-0.86 * s, 0.5 + bob, lean + armSwing + 0.05, 0.5 * s, 0.48 * s, 0.5 * s, dh(tint, 1.12), 0, f);
  m.add(0.86 * s, 0.5 + bob, lean - armSwing + 0.05, 0.5 * s, 0.48 * s, 0.5 * s, dh(tint, 1.12), 0, f);
  // head
  m.add(0, 1.8 + bob, 0.12 * s + lean, 0.48 * s, 0.44 * s, 0.46 * s, dh(tint, 1.18), 0, f);
  m.add(-0.26 * s, 2.08 + bob, 0.1 * s, 0.12 * s, 0.32 * s, 0.12 * s, 0xd9cdb4, 0, f);
  m.add(0.26 * s, 2.08 + bob, 0.1 * s, 0.12 * s, 0.32 * s, 0.12 * s, 0xd9cdb4, 0, f);
  m.addRgb(-0.12 * s, 1.85 + bob, 0.36 * s + lean, 0.1 * s, 0.09 * s, 0.05, rgb(windup ? 0xffffff : coreHex), 1);
  m.addRgb(0.12 * s, 1.85 + bob, 0.36 * s + lean, 0.1 * s, 0.09 * s, 0.05, rgb(windup ? 0xffffff : coreHex), 1);
  // chest core
  m.addRgb(0, 1.14 + bob, 0.43 * s + lean, 0.32 * s * corePulse, 0.32 * s * corePulse, 0.1, rgb(coreHex), 1);
  // back spikes
  m.add(-0.26 * s, 1.55 + bob, -0.42 * s, 0.16 * s, 0.32 * s, 0.16 * s, dh(tint, 0.7), 0, f);
  m.add(0.26 * s, 1.55 + bob, -0.42 * s, 0.16 * s, 0.32 * s, 0.16 * s, dh(tint, 0.7), 0, f);
  if (e.elite) drawCrown(m, 2.28 + bob, 0.12 * s, s, ELITE_HEX[e.mod ?? "frenzied"]);
  if (windup) {
    // gathering embers around the fists
    for (let i = 0; i < 3; i++) {
      const a = time * 12 + i * 2.1;
      m.addRgb(-0.86 * s + Math.sin(a) * 0.35, 0.6 + Math.cos(a) * 0.25, 0.2, 0.09, 0.09, 0.09, rgb(coreHex), 1);
    }
  }
}

function drawWisp(r: CubeSink, e: Enemy, act: ActDef, time: number): void {
  const tint = act.tints.wisp;
  const s = e.sizeMul;
  const f = e.hitFlash;
  const float = Math.sin(e.anim * 2.4 + e.orbitAngle) * 0.12;
  const m = useModel(r, e.x, e.z, e.yaw);
  shadow(r, e.x, e.z, 0.7 * s);
  // tail cubes
  m.add(0, 0.82 + float, 0, 0.18 * s, 0.18 * s, 0.18 * s, tint, 0.6, 0, time * 2.1);
  m.add(0, 0.6 + float, 0, 0.12 * s, 0.12 * s, 0.12 * s, tint, 0.35, 0, time * 2.6);
  // core
  m.add(0, 1.12 + float, 0, 0.42 * s, 0.42 * s, 0.42 * s, f > 0.1 ? dh(tint, 1.4) : tint, 0.95, f, time * 1.8);
  m.add(0, 1.12 + float, 0, 0.24 * s, 0.24 * s, 0.24 * s, 0xffffff, 1, 0, -time * 2.4);
  // orbiters
  for (let i = 0; i < 4; i++) {
    const a = time * 2.3 * e.orbitDir + (i * TAU) / 4;
    const rad = 0.52 * s;
    m.addRgb(Math.sin(a) * rad, 1.12 + float + Math.sin(time * 3 + i * 1.7) * 0.14, Math.cos(a) * rad, 0.14 * s, 0.14 * s, 0.14 * s, rgb(tint), 1, time * 3 + i);
  }
  if (e.elite) {
    for (let i = 0; i < 5; i++) {
      const a = time * 1.4 + (i * TAU) / 5;
      m.addRgb(Math.sin(a) * 0.42 * s, 1.5 + float, Math.cos(a) * 0.42 * s, 0.1, 0.16, 0.1, rgb(ELITE_HEX[e.mod ?? "frenzied"]), 0.95, a);
    }
  }
}

function drawBoss(r: CubeSink, e: Enemy, act: ActDef, time: number): void {
  const pal = act.boss.palette;
  const f = e.hitFlash;
  const dying = e.state === "dying";
  const windup = e.state === "windup";
  const charging = e.state === "charge";
  const casting = e.state === "cast";
  const shakeX = dying ? Math.sin(time * 60) * 0.12 : windup ? Math.sin(time * 40) * 0.06 : 0;
  const m = useModel(r, e.x + shakeX, e.z, e.yaw);
  const bob = dying ? 0 : Math.sin(e.walkPhase * 2) * 0.05;
  const sw = dying ? 0 : Math.sin(e.walkPhase) * 0.2;
  const lean = charging ? 0.3 : casting ? 0.06 : 0;
  const raise = casting ? 0.2 : 0;
  const body = pal.body;
  const armor = pal.armor;
  const accent = pal.accent;
  const glowHex = pal.glow;
  const bone = pal.bone;
  const flash = dying ? 0.45 + 0.45 * Math.sin(time * 34) : f;
  const corePulse = casting ? 1.2 + 0.12 * Math.sin(time * 14) : windup ? 1.25 + 0.1 * Math.sin(time * 24) : 1 + 0.1 * Math.sin(e.anim * 5);
  shadow(r, e.x, e.z, 3.3);

  // Legs
  m.add(-0.58, 0.38, sw, 0.64, 0.74, 0.7, armor, 0, flash);
  m.add(0.58, 0.38, -sw, 0.64, 0.74, 0.7, armor, 0, flash);
  m.add(-0.58, 0.1, sw + 0.12, 0.72, 0.2, 0.94, dh(armor, 0.7), 0, flash);
  m.add(0.58, 0.1, -sw + 0.12, 0.72, 0.2, 0.94, dh(armor, 0.7), 0, flash);
  // Torso
  m.add(0, 1.78 + bob, lean, 1.72, 1.5, 1.26, body, 0, flash);
  m.add(0, 1.0 + bob, lean, 1.52, 0.36, 1.16, armor, 0, flash);
  // Chest plates + core
  m.add(-0.56, 1.98 + bob, 0.62 + lean, 0.5, 0.62, 0.14, armor, 0, flash);
  m.add(0.56, 1.98 + bob, 0.62 + lean, 0.5, 0.62, 0.14, armor, 0, flash);
  m.addRgb(0, 1.95 + bob, 0.67 + lean, 0.5 * corePulse, 0.5 * corePulse, 0.14, rgb(windup ? 0xffffff : glowHex), 1);
  // Act-specific torso details
  if (act.boss.id === "glutton") {
    m.add(0, 1.34 + bob, 0.1 + lean, 1.94, 0.86, 1.44, dh(body, 1.14), 0, flash);
    for (let i = -1; i <= 1; i++) {
      const p = 0.8 + 0.2 * Math.sin(e.anim * 4 + i);
      m.addRgb(i * 0.5, 1.42 + bob + (i === 0 ? 0.18 : 0), 0.83 + lean, 0.26 * p, 0.26 * p, 0.1, rgb(glowHex), 0.95);
    }
  } else if (act.boss.id === "butcher") {
    // Bone apron
    for (let i = -1; i <= 1; i++) {
      m.add(i * 0.36, 0.86 + bob, 0.6 + lean, 0.26, 0.42, 0.1, bone, 0, flash);
    }
    m.add(-0.9, 1.7 + bob, 0.62 + lean, 0.3, 0.7, 0.1, bone, 0, flash);
    m.add(0.9, 1.7 + bob, 0.62 + lean, 0.3, 0.7, 0.1, bone, 0, flash);
  } else if (act.boss.id === "crowned") {
    // Gilded ribcage
    m.add(-0.55, 1.5 + bob, 0.66 + lean, 0.56, 0.14, 0.1, accent, 0, flash);
    m.add(0.55, 1.5 + bob, 0.66 + lean, 0.56, 0.14, 0.1, accent, 0, flash);
    m.add(0, 2.42 + bob, 0.66 + lean, 0.34, 0.2, 0.12, accent, 0, flash);
  }
  // Shoulders
  m.add(-1.24, 2.38 + bob + raise * 0.5, lean, 0.76, 0.74, 0.78, armor, 0, flash);
  m.add(1.24, 2.38 + bob + raise * 0.5, lean, 0.76, 0.74, 0.78, armor, 0, flash);
  m.add(-1.3, 2.88 + bob + raise * 0.5, lean, 0.24, 0.36, 0.24, bone, 0, flash);
  m.add(1.3, 2.88 + bob + raise * 0.5, lean, 0.24, 0.36, 0.24, bone, 0, flash);
  // Arms
  m.add(-1.36, 1.66 + bob + raise, lean + 0.05, 0.54, 1.15, 0.54, body, 0, flash);
  m.add(1.36, 1.66 + bob + raise, lean + 0.05, 0.54, 1.15, 0.54, body, 0, flash);
  // Left fist
  m.add(-1.38, 0.94 + bob + raise * 1.4, 0.16 + lean + raise * 0.4, 0.78, 0.76, 0.78, armor, 0, flash);
  m.add(-1.38, 0.62 + bob + raise * 1.4, 0.2 + lean, 0.6, 0.16, 0.6, bone, 0, flash);
  // Right arm: giant cleaver
  const hz = 0.36 + lean + raise * 0.4;
  const hy = 1.0 + bob + raise * 1.2;
  m.add(1.38, 1.3 + bob + raise, hz, 0.22, 0.95, 0.22, dh(accent, 0.55), 0, flash);
  m.add(1.38, hy, hz + 0.62, 0.2, 1.05, 1.05, accent, 0, flash);
  m.addRgb(1.5, hy, hz + 1.16, 0.06, 0.95, 0.12, rgb(glowHex), 0.95);
  m.addRgb(1.26, hy, hz + 1.16, 0.06, 0.95, 0.12, rgb(glowHex), 0.95);
  m.add(1.38, hy + 0.42, hz + 0.62, 0.3, 0.2, 0.3, dh(accent, 0.7), 0, flash);
  // Head
  m.add(0, 3.02 + bob, 0.16 + lean, 0.9, 0.8, 0.82, dh(body, 1.12), 0, flash);
  m.add(0, 2.64 + bob, 0.42 + lean, 0.74, 0.26, 0.56, bone, 0, flash);
  for (const tx of [-0.24, -0.08, 0.08, 0.24]) {
    m.add(tx, 2.8 + bob, 0.7 + lean, 0.1, 0.18, 0.1, dh(bone, 1.1), 0, flash);
  }
  // Eyes
  m.addRgb(-0.24, 3.14 + bob, 0.58 + lean, 0.17, 0.17, 0.06, rgb(windup ? 0xffffff : glowHex), 1);
  m.addRgb(0.24, 3.14 + bob, 0.58 + lean, 0.17, 0.17, 0.06, rgb(windup ? 0xffffff : glowHex), 1);
  // Horns
  m.add(-0.44, 3.5 + bob, 0.1 + lean, 0.22, 0.38, 0.22, bone, 0, flash);
  m.add(0.44, 3.5 + bob, 0.1 + lean, 0.22, 0.38, 0.22, bone, 0, flash);
  m.add(-0.56, 3.78 + bob, 0.1 + lean, 0.16, 0.3, 0.16, bone, 0, flash);
  m.add(0.56, 3.78 + bob, 0.1 + lean, 0.16, 0.3, 0.16, bone, 0, flash);
  m.add(-0.64, 4.0 + bob, 0.1 + lean, 0.12, 0.22, 0.12, bone, 0, flash);
  m.add(0.64, 4.0 + bob, 0.1 + lean, 0.12, 0.22, 0.12, bone, 0, flash);
  // Crown for the final boss
  if (act.boss.id === "crowned") {
    const cy = 3.52 + bob;
    m.add(0, cy + 0.14, 0.16 + lean, 0.26, 0.36, 0.26, accent, 0.35, 0);
    m.add(-0.28, cy + 0.06, 0.16 + lean, 0.2, 0.28, 0.2, accent, 0.35, 0);
    m.add(0.28, cy + 0.06, 0.16 + lean, 0.2, 0.28, 0.2, accent, 0.35, 0);
    m.add(-0.52, cy - 0.02, 0.16 + lean, 0.16, 0.22, 0.16, accent, 0.35, 0);
    m.add(0.52, cy - 0.02, 0.16 + lean, 0.16, 0.22, 0.16, accent, 0.35, 0);
    m.addRgb(0, cy + 0.16, 0.3 + lean, 0.12, 0.14, 0.06, rgb(glowHex), 1);
  }
  // Back spikes
  for (const sx of [-0.48, 0, 0.48]) {
    m.add(sx, 2.56 + bob, -0.66, 0.28, 0.52, 0.28, armor, 0, flash);
  }
  // Casting embers orbiting the core
  if (casting || windup) {
    for (let i = 0; i < 5; i++) {
      const a = time * 4 + (i * TAU) / 5;
      m.addRgb(Math.sin(a) * 1.4, 2.1 + Math.cos(a) * 0.6 + bob, 0.7 + lean + Math.cos(a) * 0.3, 0.14, 0.14, 0.14, rgb(glowHex), 1, a);
    }
  }
}

function enemyTopY(e: Enemy): number {
  switch (e.kind) {
    case "grunt":
      return 1.5 * e.sizeMul;
    case "spitter":
      return 1.75 * e.sizeMul;
    case "brute":
      return 2.45 * e.sizeMul;
    case "wisp":
      return 1.7 * e.sizeMul;
    case "boss":
      return 4.6;
  }
}

export function drawEnemy(r: CubeSink, e: Enemy, act: ActDef, time: number): void {
  switch (e.kind) {
    case "grunt":
      drawGrunt(r, e, act, time);
      break;
    case "spitter":
      drawSpitter(r, e, act, time);
      break;
    case "brute":
      drawBrute(r, e, act, time);
      break;
    case "wisp":
      drawWisp(r, e, act, time);
      break;
    case "boss":
      drawBoss(r, e, act, time);
      break;
  }
  if (e.isBoss) return;
  const top = enemyTopY(e);
  if (e.rank >= 3) {
    // Commander marker: a floating diamond in the colour of the current squad order.
    const hex = e.order !== "none" ? ORDERS[e.order].hex : 0xffd24a;
    const bob = Math.sin(time * 3 + e.id) * 0.07;
    r.cube(e.x, top + 0.42 + bob, e.z, 0.24, 0.24, 0.24, rgb(hex), time * 1.6, 0.9);
    r.cube(e.x, top + 0.68 + bob, e.z, 0.11, 0.11, 0.11, rgb(0xfff2c0), time * 1.6, 1);
  } else if (e.order !== "none" && e.commanderId !== null) {
    // Squad pip: tiny cube above the head showing the current order.
    const hex = ORDERS[e.order].hex;
    const bob = Math.sin(time * 5 + e.id * 1.7) * 0.05;
    r.cube(e.x, top + 0.28 + bob, e.z, 0.13, 0.13, 0.13, rgb(hex), time * 2, 0.85);
  }
  // Hexed by the Preacher's Sermon: a violet cube orbiting above the head.
  if (e.hexT > 0) {
    const a = time * 4 + e.id;
    r.cube(e.x + Math.sin(a) * 0.28, top + 0.22 + Math.sin(time * 6 + e.id) * 0.05, e.z + Math.cos(a) * 0.28, 0.17, 0.17, 0.17, rgb(0xc77bff), a, 0.95);
  }
}

// ===========================================================================
// Projectiles & particles
// ===========================================================================

export function drawBullets(r: CubeSink, bullets: EBullet[], time: number): void {
  for (const b of bullets) {
    if (b.dead) continue;
    const y = 0.62 + Math.sin(time * 5 + b.spin) * 0.04;
    r.cube(b.x, y, b.z, b.size, b.size, b.size, b.color, b.spin + time * 3.2, 1);
  }
}

export function drawShots(r: CubeSink, shots: Shot[], time: number): void {
  void time;
  for (const s of shots) {
    if (s.dead) continue;
    const yaw = Math.atan2(s.vx, s.vz);
    const len = s.size * (s.heavy ? 2.6 : 2.0);
    r.cube(s.x, 0.68, s.z, s.size, s.size, len, s.color, yaw, 1);
    if (s.crit) r.cube(s.x, 0.7, s.z, s.size * 0.5, s.size * 0.5, len * 0.7, rgb(0xffffff), yaw, 1);
  }
}

export function drawParticles(r: CubeSink, particles: Particle[]): void {
  for (const p of particles) {
    if (p.dead) continue;
    let glow = p.glow;
    let s = p.size;
    if (p.kind === "trail" || p.kind === "dust") {
      const k = Math.max(0, p.life / p.maxLife);
      glow = p.glow * k;
      if (p.kind === "trail") s = p.size * (0.35 + 0.65 * k);
    }
    r.cube(p.x, Math.max(p.size * 0.5, p.y), p.z, s, s, s, p.color, p.kind === "gore" ? 0.6 : 0, glow);
  }
}

export { hexOfRgb };
