// Minimal static server for the built site (dist/), mirroring GitHub Pages.
// Usage: bun run preview  (http://localhost:4173)
import { join } from "node:path";

const dist = join(import.meta.dir, "..", "dist");
const port = Number(process.env.PORT ?? 4173);

const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
  ".ico": "image/x-icon",
};

Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith("/")) pathname += "index.html";
    let file = Bun.file(join(dist, pathname));
    if (!(await file.exists())) file = Bun.file(join(dist, "index.html"));
    const ext = pathname.slice(pathname.lastIndexOf("."));
    return new Response(file, {
      headers: { "content-type": mime[ext] ?? "application/octet-stream" },
    });
  },
});

console.log(`[preview] HELLCUBE built site at http://localhost:${port}`);
