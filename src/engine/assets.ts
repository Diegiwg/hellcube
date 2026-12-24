import { LayoutId, shellKey } from "../game/layout";
import { decodeShell } from "../game/shell";
import { loadIconModels } from "../ui/icons";
import { decodeAudioPack } from "./audioPack";
import type { AudioPackAsset } from "./audio";

export interface ShellManifestEntry {
  file: string;
  cubes: number;
  bytes: number;
}

export interface AudioManifestInfo {
  file: string;
  count: number;
  bytes: number;
  codec: string;
  assets: Record<string, { kind: string; loop: boolean; gain: number; codec: number; bytes: number }>;
}

export interface AssetManifest {
  version: number;
  generator: string;
  shells: Record<string, ShellManifestEntry>;
  icons: { file: string; models: number; boxes: number; bytes: number };
  audio?: AudioManifestInfo | null;
}

/**
 * Runtime library for the build-time generated asset pack (dist/assets/).
 * - Arena shells (*.hcshell): pre-baked static cube geometry, one file per act × layout.
 * - Icon voxel models (icons.hcvx): item/weapon/consumable icon boxes.
 * Everything degrades gracefully: if the pack is missing, the game captures shells at runtime
 * and uses fallback icon models.
 */
export class AssetLibrary {
  manifest: AssetManifest | null = null;
  private shells = new Map<string, Float32Array>();
  shellsLoaded = 0;
  shellsExpected = 0;
  iconsBinary = false;
  iconsModels = 0;
  /** Baked audio pack entries (empty when no audio-src files were compiled yet). */
  audioPack: AudioPackAsset[] = [];
  audioLoaded = false;
  audioBytes = 0;
  audioExpected = 0;
  base = "./assets/";

  async load(base = "./assets/"): Promise<void> {
    this.base = base;
    try {
      const res = await fetch(`${base}manifest.json`, { cache: "no-cache" });
      if (!res.ok) return;
      const manifest = (await res.json()) as AssetManifest;
      if (!manifest || manifest.version !== 1 || !manifest.shells) return;
      this.manifest = manifest;
      const keys = Object.keys(manifest.shells);
      this.shellsExpected = keys.length;
      const jobs: Promise<void>[] = keys.map(async (key) => {
        try {
          const r = await fetch(`${base}${manifest.shells[key].file}`, { cache: "force-cache" });
          if (!r.ok) return;
          const arr = decodeShell(await r.arrayBuffer());
          if (arr) {
            this.shells.set(key, arr);
            this.shellsLoaded++;
          }
        } catch {
          // Fallback: the arena captures this shell at runtime.
        }
      });
      jobs.push(
        loadIconModels(base).then((ok) => {
          this.iconsBinary = ok;
          this.iconsModels = ok ? manifest.icons?.models ?? 0 : 0;
        }),
      );
      const audioInfo = manifest.audio;
      if (audioInfo && audioInfo.file) {
        this.audioExpected = audioInfo.count ?? 0;
        jobs.push(
          (async () => {
            try {
              const r = await fetch(`${base}${audioInfo.file}`, { cache: "force-cache" });
              if (!r.ok) return;
              const entries = decodeAudioPack(await r.arrayBuffer());
              if (!entries || entries.length === 0) return;
              this.audioPack = entries.map((e) => ({ id: e.id, kind: e.kind, loop: e.loop, gain: e.gain, codec: e.codec, bytes: e.bytes }));
              this.audioBytes = audioInfo.bytes ?? 0;
              this.audioLoaded = true;
            } catch {
              // No pack: the audio engine keeps using its procedural synth.
            }
          })(),
        );
      }
      await Promise.allSettled(jobs);
    } catch {
      // No baked assets available: runtime fallbacks are used.
    }
  }

  getShell(actId: number, layout: LayoutId): Float32Array | null {
    return this.shells.get(shellKey(actId, layout)) ?? null;
  }

  get summary(): string {
    const files = this.manifest ? Object.keys(this.manifest.shells).length : 0;
    return `shells ${this.shellsLoaded}/${this.shellsExpected} · icons=${this.iconsBinary ? `binary(${this.iconsModels})` : "fallback"} · audio=${this.audioLoaded ? `${this.audioPack.length} baked` : "procedural"} · manifest=${files ? files + " shells" : "none"}`;
  }
}

/** Global asset library, loaded once during boot in src/main.ts. */
export const assets = new AssetLibrary();
