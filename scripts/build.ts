// Builds the static site into dist/ using Bun's bundler.
// Usage: bun run scripts/build.ts [--dev]
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { generateAssets } from "./gen-assets";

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
  console.log(`[build] dist/ ready (${dev ? "dev" : "release"})`);
}

if (import.meta.main) {
  await build();
}
