import { RGB } from "../engine/color";
import { CubeSink } from "../engine/cubesink";
import { ActDef } from "./data/acts";
import { LayoutId, Obstacle } from "./layout";
import * as models from "./models";

/** Floats per cube instance: pos(3), size(3), yaw(1), rgb(3), glow(1). Matches the renderer's instance layout. */
export const FLOATS_PER_CUBE = 11;
/** "HCSH" + version u16 + actId u8 + reserved u8 + cubeCount u32 + reserved u32. */
export const SHELL_HEADER_BYTES = 16;
export const SHELL_VERSION = 1;

/** A CubeSink that records cubes into a Float32Array (used at build time and for the runtime fallback). */
export class CubeRecorder implements CubeSink {
  data: Float32Array;
  count = 0;

  constructor(capacity = 18000) {
    this.data = new Float32Array(capacity * FLOATS_PER_CUBE);
  }

  cube(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: RGB, yaw = 0, glow = 0): void {
    if (this.count >= this.data.length / FLOATS_PER_CUBE) return;
    const o = this.count * FLOATS_PER_CUBE;
    const d = this.data;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = sx;
    d[o + 4] = sy;
    d[o + 5] = sz;
    d[o + 6] = yaw;
    d[o + 7] = c[0];
    d[o + 8] = c[1];
    d[o + 9] = c[2];
    d[o + 10] = glow;
    this.count++;
  }

  finish(): Float32Array {
    return this.data.slice(0, this.count * FLOATS_PER_CUBE);
  }
}

/**
 * Records the static cube geometry of an arena shell (floor, walls, gate, towers, banners,
 * obstacles, backdrop, abyss). Runs in Bun at build time and in the browser as a fallback.
 */
export function buildShellInstances(act: ActDef, layout: LayoutId, obstacles: Obstacle[]): Float32Array {
  const rec = new CubeRecorder(20000);
  models.drawArenaShell(rec, act, layout, obstacles);
  return rec.finish();
}

/** Encodes cube instances into the .hcshell binary format (little-endian). */
export function encodeShell(actId: number, cubes: Float32Array): Uint8Array {
  const count = Math.floor(cubes.length / FLOATS_PER_CUBE);
  const buf = new ArrayBuffer(SHELL_HEADER_BYTES + cubes.length * 4);
  const dv = new DataView(buf);
  // Magic "HCSH"
  dv.setUint8(0, 0x48);
  dv.setUint8(1, 0x43);
  dv.setUint8(2, 0x53);
  dv.setUint8(3, 0x48);
  dv.setUint16(4, SHELL_VERSION, true);
  dv.setUint8(6, actId);
  dv.setUint8(7, 0);
  dv.setUint32(8, count, true);
  dv.setUint32(12, 0, true);
  new Float32Array(buf, SHELL_HEADER_BYTES, cubes.length).set(cubes);
  return new Uint8Array(buf);
}

/** Decodes a .hcshell buffer into a Float32Array view (zero copy), or null when invalid. */
export function decodeShell(buf: ArrayBuffer): Float32Array | null {
  if (buf.byteLength < SHELL_HEADER_BYTES) return null;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== 0x48 || dv.getUint8(1) !== 0x43 || dv.getUint8(2) !== 0x53 || dv.getUint8(3) !== 0x48) return null;
  if (dv.getUint16(4, true) !== SHELL_VERSION) return null;
  const count = dv.getUint32(8, true);
  const need = SHELL_HEADER_BYTES + count * FLOATS_PER_CUBE * 4;
  if (buf.byteLength < need) return null;
  return new Float32Array(buf, SHELL_HEADER_BYTES, count * FLOATS_PER_CUBE);
}
