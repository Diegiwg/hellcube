// Build-time audio compiler: turns generated/recorded audio files in audio-src/ into the
// binary pack dist/assets/audio.hcaud (HCAU v1). The game only loads and plays the baked pack.
//
// Usage: bun run scripts/compile-audio.ts [outDir]
// Source files: audio-src/<asset-id>.(ogg|mp3|wav|flac|m4a|opus|aiff)
//   e.g. audio-src/music_combat.ogg, audio-src/shoot.wav
// Assets without a source file are simply absent from the pack and the game falls back to its
// procedural WebAudio synth for those ids only.
//
// Env overrides: HELLCUBE_AUDIO_SRC (source dir), HELLCUBE_AUDIO_CODEC (ogg|mp3|wav)
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { AUDIO_ASSETS, AUDIO_CODEC, HCAU_VERSION, type AudioAssetDef } from "../src/gamedata/audio";

const SRC_EXTS = [".ogg", ".mp3", ".wav", ".flac", ".m4a", ".opus", ".aiff", ".aif"];

export interface CompiledAudioAsset {
  kind: string;
  loop: boolean;
  gain: number;
  codec: number;
  bytes: number;
  seconds: number;
  source: string;
}

export interface CompiledAudio {
  file: string;
  count: number;
  bytes: number;
  codec: string;
  assets: Record<string, CompiledAudioAsset>;
}

function findSource(srcDir: string, id: string): string | null {
  for (const ext of SRC_EXTS) {
    const p = join(srcDir, id + ext);
    if (existsSync(p)) return p;
  }
  return null;
}

function codecName(codec: number): string {
  return codec === AUDIO_CODEC.OGG ? "ogg" : codec === AUDIO_CODEC.MP3 ? "mp3" : "wav";
}

function probeDuration(file: string): number {
  try {
    const res = Bun.spawnSync(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file]);
    const v = parseFloat(res.stdout.toString().trim());
    return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
  } catch {
    return 0;
  }
}

function transcode(src: string, outFile: string, def: AudioAssetDef, codec: number): boolean {
  const args = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", src];
  if (def.kind === "sfx") args.push("-ac", "1", "-ar", "44100");
  else args.push("-ac", "2", "-ar", "44100");
  if (codec === AUDIO_CODEC.OGG) args.push("-c:a", "libvorbis", "-q:a", def.kind === "sfx" ? "4" : "3");
  else if (codec === AUDIO_CODEC.MP3) args.push("-c:a", "libmp3lame", "-b:a", def.kind === "sfx" ? "128k" : "160k");
  else args.push("-c:a", "pcm_s16le");
  args.push(outFile);
  try {
    const res = Bun.spawnSync(args);
    return res.exitCode === 0 && existsSync(outFile);
  } catch {
    return false;
  }
}

/** Encodes entries into the HCAU v1 binary container. */
export function encodeAudioPack(entries: { def: AudioAssetDef; data: Uint8Array }[], codec: number): Uint8Array {
  const enc = new TextEncoder();
  const dirEntries = entries.map((e) => ({ idBytes: enc.encode(e.def.id), def: e.def }));
  let dirSize = 0;
  for (const e of dirEntries) dirSize += 1 + e.idBytes.length + 16;
  let offset = 8 + dirSize;
  const offsets: number[] = [];
  for (const e of entries) {
    offsets.push(offset);
    offset += e.data.byteLength;
  }
  const buf = new ArrayBuffer(offset);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  // Magic "HCAU"
  u8.set([0x48, 0x43, 0x41, 0x55], 0);
  dv.setUint16(4, HCAU_VERSION, true);
  dv.setUint16(6, entries.length, true);
  let p = 8;
  dirEntries.forEach((e, i) => {
    dv.setUint8(p++, e.idBytes.length);
    u8.set(e.idBytes, p);
    p += e.idBytes.length;
    dv.setUint8(p++, e.def.kind === "music" ? 1 : 0);
    dv.setUint8(p++, e.def.loop ? 1 : 0);
    dv.setUint8(p++, codec);
    dv.setUint8(p++, 0);
    dv.setUint32(p, entries[i].data.byteLength, true);
    p += 4;
    dv.setUint32(p, offsets[i], true);
    p += 4;
    dv.setFloat32(p, e.def.gain, true);
    p += 4;
  });
  entries.forEach((e, i) => {
    u8.set(e.data, offsets[i]);
  });
  return u8;
}

export async function compileAudio(outDir: string, opts: { srcDir?: string; codec?: string } = {}): Promise<CompiledAudio | null> {
  const root = join(import.meta.dir, "..");
  const srcDir = opts.srcDir ?? process.env.HELLCUBE_AUDIO_SRC ?? join(root, "audio-src");
  const codecArg = (opts.codec ?? process.env.HELLCUBE_AUDIO_CODEC ?? "ogg").toLowerCase();
  const codec = codecArg === "mp3" ? AUDIO_CODEC.MP3 : codecArg === "wav" ? AUDIO_CODEC.WAV : AUDIO_CODEC.OGG;
  if (!existsSync(srcDir)) return null;

  const tmp = join(tmpdir(), `hellcube-audio-${process.pid}-${Date.now()}`);
  mkdirSync(tmp, { recursive: true });
  const entries: { def: AudioAssetDef; data: Uint8Array; seconds: number; source: string }[] = [];
  const missing: string[] = [];
  const failed: string[] = [];
  try {
    for (const def of AUDIO_ASSETS) {
      const src = findSource(srcDir, def.id);
      if (!src) {
        missing.push(def.id);
        continue;
      }
      const ext = extname(src).toLowerCase();
      let data: Uint8Array | null = null;
      let seconds = 0;
      // Raw PCM WAV can be used as-is when targeting WAV; everything else is transcoded with ffmpeg.
      if (codec === AUDIO_CODEC.WAV && ext === ".wav") {
        data = new Uint8Array(await Bun.file(src).arrayBuffer());
        seconds = probeDuration(src);
      } else {
        const outFile = join(tmp, `${def.id}.${codecName(codec)}`);
        if (transcode(src, outFile, def, codec)) {
          data = new Uint8Array(await Bun.file(outFile).arrayBuffer());
          seconds = probeDuration(outFile);
        }
      }
      if (!data || data.byteLength === 0) {
        failed.push(`${def.id} (${basename(src)})`);
        continue;
      }
      entries.push({ def, data, seconds, source: basename(src) });
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  if (failed.length > 0) console.warn(`[audio] could not transcode: ${failed.join(", ")}`);
  if (entries.length === 0) {
    if (missing.length < AUDIO_ASSETS.length) console.warn("[audio] no usable audio sources found — procedural WebAudio fallback stays active.");
    return null;
  }

  const bytes = encodeAudioPack(entries, codec);
  const assetsDir = join(outDir, "assets");
  mkdirSync(assetsDir, { recursive: true });
  await Bun.write(join(assetsDir, "audio.hcaud"), bytes);

  const assets: Record<string, CompiledAudioAsset> = {};
  for (const e of entries) {
    assets[e.def.id] = { kind: e.def.kind, loop: e.def.loop, gain: e.def.gain, codec, bytes: e.data.byteLength, seconds: e.seconds, source: e.source };
  }
  const result: CompiledAudio = { file: "audio.hcaud", count: entries.length, bytes: bytes.byteLength, codec: codecName(codec), assets };
  if (missing.length > 0) result["missing" as keyof CompiledAudio] = missing as never;
  return result;
}

function fmtBytes(n: number): string {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(2)} MB` : n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`;
}

if (import.meta.main) {
  const root = join(import.meta.dir, "..");
  const outDir = process.argv[2] ?? join(root, "dist");
  const res = await compileAudio(outDir);
  if (!res) {
    console.log("[audio] no audio-src files found — nothing baked.");
    console.log("        Drop files like audio-src/music_combat.ogg or audio-src/shoot.wav (see docs/AUDIO_PROMPTS.md) and run again.");
    console.log("        The game keeps using its procedural WebAudio synth until then.");
  } else {
    console.log(`[audio] baked ${res.count}/${AUDIO_ASSETS.length} assets into ${join(outDir, "assets", res.file)} (${fmtBytes(res.bytes)}, codec=${res.codec})`);
    for (const [id, a] of Object.entries(res.assets)) {
      console.log(`  ${id.padEnd(14)} ${a.kind.padEnd(5)} ${String(a.seconds).padStart(6)}s  ${fmtBytes(a.bytes).padStart(9)}  <- audio-src/${a.source}`);
    }
    const baked = new Set(Object.keys(res.assets));
    const missing = AUDIO_ASSETS.filter((a) => !baked.has(a.id)).map((a) => a.id);
    if (missing.length) console.log(`  still procedural (${missing.length}): ${missing.join(", ")}`);
  }
}
