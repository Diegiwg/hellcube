// Builds the static site into dist/ using Bun's bundler.
// Usage: bun run scripts/build.ts [--dev]
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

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
  console.log(`[build] dist/ ready (${dev ? "dev" : "release"})`);
}

if (import.meta.main) {
  await build();
}
