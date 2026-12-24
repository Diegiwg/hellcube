// Builds the static site into dist/ using Bun's bundler.
// Usage: bun run scripts/build.ts [--dev]
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { generateAssets } from "./gen-assets";
import { compileAudio } from "./compile-audio";
import { generateArt } from "./gen-art";

const root = join(import.meta.dir, "..");
const outdir = join(root, "dist");
const dev = process.argv.includes("--dev");

export async function build(): Promise<void> {
  rmSync(outdir, { recursive: true, force: true });
  mkdirSync(outdir, { recursive: true });

  const result = await Bun.build({
    entrypoints: [join(root, "src/main.ts")],
    outdir,
    target: "browser",
    format: "iife",
    minify: !dev,
    sourcemap: dev ? "inline" : "none",
    naming: "bundle.js",
    define: { __DEV__: dev ? "true" : "false" },
  });

  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error("Build failed");
  }

  cpSync(join(root, "src/style.css"), join(outdir, "style.css"));
  cpSync(join(root, "index.html"), join(outdir, "index.html"));
  cpSync(join(root, "public"), outdir, { recursive: true });
  // .nojekyll keeps GitHub Pages from filtering files.
  await Bun.write(join(outdir, ".nojekyll"), "");

  if (!existsSync(join(outdir, "bundle.js"))) throw new Error("bundle.js was not emitted");

  // Bake cube/voxel assets into binary files (dist/assets): arena shells + icon models.
  const manifest = await generateAssets(outdir);
  const shellCubes = Object.values(manifest.shells).reduce((n, s) => n + s.cubes, 0);
  const shellBytes = Object.values(manifest.shells).reduce((n, s) => n + s.bytes, 0);
  console.log(
    `[assets] ${Object.keys(manifest.shells).length} shells (${shellCubes} cubes, ${(shellBytes / 1024).toFixed(0)} KB) + ${manifest.icons.models} icon models (${manifest.icons.bytes} B)`,
  );
  // Bake audio (audio-src/* -> assets/audio.hcaud) when source files exist; otherwise the
  // runtime keeps its procedural WebAudio fallback.
  const audio = await compileAudio(outdir);
  if (audio) {
    manifest.audio = {
      file: audio.file,
      count: audio.count,
      bytes: audio.bytes,
      codec: audio.codec,
      assets: Object.fromEntries(Object.entries(audio.assets).map(([id, a]) => [id, { kind: a.kind, loop: a.loop, gain: a.gain, codec: a.codec, bytes: a.bytes }])),
    };
    console.log(`[audio] baked ${audio.count} audio assets into assets/${audio.file} (${(audio.bytes / 1024).toFixed(0)} KB, ${audio.codec})`);
  } else {
    console.log("[audio] no audio-src files — procedural WebAudio fallback active (see docs/AUDIO_PROMPTS.md)");
  }
  await Bun.write(join(outdir, "assets", "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  // Optimized UI art thumbnails from docs/reference (character portraits, act cards, end screens).
  const art = await generateArt(outdir);
  console.log(`[art] ${art.count} UI thumbnails (${(art.bytes / 1024).toFixed(0)} KB)`);
  console.log(`[build] dist/ ready (${dev ? "dev" : "release"})`);
}

if (import.meta.main) {
  await build();
}
