// Visual voxel modeler server: serves tools/modeler.html + bundles tools/modeler.ts on request and
// exposes the model JSON for reading/saving (src/gamedata/models3d.json) plus reference art.
// Usage: bun run modeler  (http://localhost:3220)
import { join } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";

const root = join(import.meta.dir, "..");
const port = Number(process.env.MODELER_PORT ?? 3220);
const modelsPath = join(root, "src", "gamedata", "models3d.json");
const refsDir = join(root, "docs", "reference");

async function bundle(): Promise<string> {
  const result = await Bun.build({
    entrypoints: [join(root, "tools", "modeler.ts")],
    target: "browser",
    format: "iife",
    minify: false,
    sourcemap: "inline",
  });
  if (!result.success) {
    const msg = result.logs.map((l) => String(l)).join("\n");
    return `document.body.innerHTML = '<pre style="color:#f88;padding:16px;white-space:pre-wrap">Build error:\\n${msg.replace(/[`\\]/g, "")}</pre>';`;
  }
  return await result.outputs[0].text();
}

const server = Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url);
    const path = decodeURIComponent(url.pathname);
    if (path === "/" || path === "/index.html") {
      return new Response(Bun.file(join(root, "tools", "modeler.html")), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    }
    if (path === "/modeler.js") {
      const js = await bundle();
      return new Response(js, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store" } });
    }
    if (path === "/api/models") {
      if (req.method === "POST") {
        try {
          const body = await req.text();
          const data = JSON.parse(body);
          if (!data || data.version !== 1 || !Array.isArray(data.models)) {
            return Response.json({ ok: false, error: "invalid models file" }, { status: 400 });
          }
          writeFileSync(modelsPath, JSON.stringify(data, null, 1) + "\n");
          return Response.json({ ok: true, bytes: Buffer.byteLength(body) });
        } catch (err) {
          return Response.json({ ok: false, error: String(err) }, { status: 400 });
        }
      }
      try {
        const text = readFileSync(modelsPath, "utf8");
        return new Response(text, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
      } catch (err) {
        return Response.json({ version: 1, models: [] });
      }
    }
    if (path.startsWith("/ref/")) {
      const name = path.slice(5);
      if (!/^[A-Za-z0-9_.\-]+$/.test(name)) return new Response("bad name", { status: 400 });
      const file = Bun.file(join(refsDir, name));
      if (!(await file.exists())) return new Response("not found", { status: 404 });
      return new Response(file);
    }
    return new Response("not found", { status: 404 });
  },
});

console.log(`[modeler] HELLCUBE Modeler at http://localhost:${server.port}`);
