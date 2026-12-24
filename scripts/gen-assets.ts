// Build-time asset generator: bakes voxel/cube assets into compact binary files.
// Usage: bun run scripts/gen-assets.ts [outDir]   (default: dist/assets)
//
// Outputs:
//   assets/manifest.json            index of generated files, cube counts and byte sizes
//   assets/icons.hcvx               HCVX v1 voxel box models for the 2D item icons
//   assets/shells/<act>_<layout>.hcshell   HCSH v1 static cube instances per act × layout
//
// The formats are documented in docs/ASSET_FORMAT.md.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ACTS } from "../src/game/data/acts";
import { LAYOUT_IDS, layoutObstacles, shellKey, shellSeed } from "../src/game/layout";
import { FLOATS_PER_CUBE, buildShellInstances, encodeShell } from "../src/game/shell";
import { ICON_MODELS } from "../src/gamedata/icon-models";
import type { Box } from "../src/gamedata/icon-models";

const GENERATOR = "hellcube-gen-assets v1";

export interface GeneratedManifest {
  version: number;
  generator: string;
  shells: Record<string, { file: string; cubes: number; bytes: number; act: number; layout: string }>;
  icons: { file: string; models: number; boxes: number; bytes: number };
  audio: {
    file: string;
    count: number;
    bytes: number;
    codec: string;
    assets: Record<string, { kind: string; loop: boolean; gain: number; codec: number; bytes: number }>;
  } | null;
}

/** HCVX v1: magic "HCVX", u16 version, u16 modelCount, directory, 16-byte quantized boxes. */
export function encodeIconModels(models: Record<string, Box[]>): Uint8Array {
  const enc = new TextEncoder();
  const names = Object.keys(models);
  let dirSize = 0;
  for (const name of names) dirSize += 1 + enc.encode(name).length + 2 + 4;
  let offset = 8 + dirSize;
  const entries = names.map((name) => {
    const nameBytes = enc.encode(name);
    const boxes = models[name];
    const entry = { nameBytes, boxes: boxes.length, dataOffset: offset };
    offset += boxes.length * 16;
    return entry;
  });
  const buf = new ArrayBuffer(offset);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  u8.set([0x48, 0x43, 0x56, 0x58], 0); // "HCVX"
  dv.setUint16(4, 1, true);
  dv.setUint16(6, names.length, true);
  let p = 8;
  for (const e of entries) {
    dv.setUint8(p++, e.nameBytes.length);
    u8.set(e.nameBytes, p);
    p += e.nameBytes.length;
    dv.setUint16(p, e.boxes, true);
    p += 2;
    dv.setUint32(p, e.dataOffset, true);
    p += 4;
  }
  const q = (v: number): number => Math.round(v * 64);
  for (const name of names) {
    for (const b of models[name]) {
      dv.setInt16(p, q(b[0]), true);
      dv.setInt16(p + 2, q(b[1]), true);
      dv.setInt16(p + 4, q(b[2]), true);
      dv.setInt16(p + 6, q(b[3]), true);
      dv.setInt16(p + 8, q(b[4]), true);
      dv.setInt16(p + 10, q(b[5]), true);
      const hex = b[6];
      dv.setUint8(p + 12, (hex >> 16) & 255);
      dv.setUint8(p + 13, (hex >> 8) & 255);
      dv.setUint8(p + 14, hex & 255);
      dv.setUint8(p + 15, 0);
      p += 16;
    }
  }
  return u8;
}

export async function generateAssets(outDir: string): Promise<GeneratedManifest> {
  const assetsDir = join(outDir, "assets");
  const shellsDir = join(assetsDir, "shells");
  mkdirSync(shellsDir, { recursive: true });

  const manifest: GeneratedManifest = {
    version: 1,
    generator: GENERATOR,
    shells: {},
    icons: { file: "icons.hcvx", models: 0, boxes: 0, bytes: 0 },
    audio: null,
  };

  // 1) Arena shells: one binary per act × layout.
  for (const act of ACTS) {
    for (const layout of LAYOUT_IDS) {
      const obstacles = layoutObstacles(layout, shellSeed(act.id, layout));
      const cubes = buildShellInstances(act, layout, obstacles);
      const bytes = encodeShell(act.id, cubes);
      const key = shellKey(act.id, layout);
      const file = `shells/${key}.hcshell`;
      await Bun.write(join(assetsDir, file), bytes);
      manifest.shells[key] = {
        file,
        cubes: Math.floor(cubes.length / FLOATS_PER_CUBE),
        bytes: bytes.byteLength,
        act: act.id,
        layout,
      };
    }
  }

  // 2) Icon voxel models.
  const iconBytes = encodeIconModels(ICON_MODELS);
  await Bun.write(join(assetsDir, manifest.icons.file), iconBytes);
  manifest.icons.models = Object.keys(ICON_MODELS).length;
  manifest.icons.boxes = Object.values(ICON_MODELS).reduce((n, boxes) => n + boxes.length, 0);
  manifest.icons.bytes = iconBytes.byteLength;

  await Bun.write(join(assetsDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  return manifest;
}

function fmtBytes(n: number): string {
  return n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`;
}

if (import.meta.main) {
  const outDir = process.argv[2] ?? join(import.meta.dir, "..", "dist");
  const manifest = await generateAssets(outDir);
  console.log(`[assets] generated into ${join(outDir, "assets")}`);
  let totalBytes = 0;
  let totalCubes = 0;
  for (const [key, entry] of Object.entries(manifest.shells)) {
    totalBytes += entry.bytes;
    totalCubes += entry.cubes;
    console.log(`  shells/${key}.hcshell`.padEnd(34) + `${String(entry.cubes).padStart(5)} cubes  ${fmtBytes(entry.bytes).padStart(9)}`);
  }
  console.log(`  ${manifest.icons.file}`.padEnd(34) + `${String(manifest.icons.models).padStart(5)} models ${fmtBytes(manifest.icons.bytes).padStart(9)}  (${manifest.icons.boxes} boxes)`);
  console.log(`  total: ${Object.keys(manifest.shells).length} shells · ${totalCubes} cubes · ${fmtBytes(totalBytes + manifest.icons.bytes)} (+ manifest.json)`);
  if (existsSync(join(outDir, "index.html"))) {
    // Quick self-check: the manifest is valid JSON.
    JSON.parse(readFileSync(join(outDir, "assets", "manifest.json"), "utf8"));
  }
}
