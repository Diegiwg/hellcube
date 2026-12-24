import { AudioKind, HCAU_VERSION } from "../gamedata/audio";

export interface DecodedPackEntry {
  id: string;
  kind: AudioKind;
  loop: boolean;
  gain: number;
  codec: number;
  bytes: ArrayBuffer;
}

/**
 * Decodes the .hcaud binary pack (HCAU v1, little-endian):
 *   header: magic "HCAU" (4) · version u16 · assetCount u16
 *   directory (per asset): idLen u8 · id ASCII · kind u8 (0 sfx, 1 music) · loop u8 ·
 *                          codec u8 (0 ogg, 1 mp3, 2 wav) · reserved u8 ·
 *                          byteLength u32 · dataOffset u32 · gain f32
 *   payload: raw encoded audio bytes (ogg/mp3/wav) referenced by dataOffset/byteLength
 */
export function decodeAudioPack(buf: ArrayBuffer): DecodedPackEntry[] | null {
  if (buf.byteLength < 8) return null;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== 0x48 || dv.getUint8(1) !== 0x43 || dv.getUint8(2) !== 0x41 || dv.getUint8(3) !== 0x55) return null; // "HCAU"
  if (dv.getUint16(4, true) !== HCAU_VERSION) return null;
  const count = dv.getUint16(6, true);
  let off = 8;
  const dec = new TextDecoder();
  const out: DecodedPackEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (off + 1 > buf.byteLength) return null;
    const idLen = dv.getUint8(off);
    off += 1;
    if (off + idLen + 16 > buf.byteLength) return null;
    const id = dec.decode(new Uint8Array(buf, off, idLen));
    off += idLen;
    const kind: AudioKind = dv.getUint8(off) === 1 ? "music" : "sfx";
    const loop = dv.getUint8(off + 1) === 1;
    const codec = dv.getUint8(off + 2);
    const byteLength = dv.getUint32(off + 4, true);
    const dataOffset = dv.getUint32(off + 8, true);
    const gain = dv.getFloat32(off + 12, true);
    off += 16;
    if (dataOffset + byteLength > buf.byteLength) return null;
    out.push({ id, kind, loop, gain, codec, bytes: buf.slice(dataOffset, dataOffset + byteLength) });
  }
  return out;
}
