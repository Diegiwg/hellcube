// Dev server: rebuilds on change and live-reloads the browser via SSE.
// Usage: bun run dev  (http://localhost:3000)
import { watch } from "node:fs";
import { join } from "node:path";
import { build } from "./build";

const root = join(import.meta.dir, "..");
const dist = join(root, "dist");
const port = Number(process.env.PORT ?? 3000);

await build();

const clients = new Set<ReadableStreamDefaultController<Uint8Array>>();
const encoder = new TextEncoder();
function notifyReload(): void {
  for (const c of clients) {
    try {
      c.enqueue(encoder.encode("data: reload\n\n"));
    } catch {
      clients.delete(c);
    }
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
function scheduleRebuild(): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    try {
      await build();
      notifyReload();
    } catch (err) {
      console.error("[dev] build error:", err);
    }
  }, 80);
}

for (const dir of ["src", "public"]) {
  watch(join(root, dir), { recursive: true }, scheduleRebuild);
}
watch(join(root, "index.html"), scheduleRebuild);

const server = Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/__reload") {
      let ctrl: ReadableStreamDefaultController<Uint8Array> | null = null;
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          ctrl = controller;
          clients.add(controller);
          controller.enqueue(encoder.encode(": connected\n\n"));
        },
        cancel() {
          if (ctrl) clients.delete(ctrl);
        },
      });
      return new Response(stream, {
        headers: { "content-type": "text/event-stream", "cache-control": "no-store" },
      });
    }

    let pathname = decodeURIComponent(url.pathname);
    if (pathname === "/") pathname = "/index.html";
    let file = Bun.file(join(dist, pathname));
    if (!(await file.exists())) {
      if (!pathname.includes(".")) file = Bun.file(join(dist, "index.html"));
      else return new Response("Not found", { status: 404 });
    }
    const headers: Record<string, string> = { "cache-control": "no-store" };
    if (pathname === "/index.html" || !pathname.includes(".")) {
      const html = await file.text();
      headers["content-type"] = "text/html; charset=utf-8";
      return new Response(
        html.replace(
          "</body>",
          `<script>new EventSource('/__reload').onmessage=()=>location.reload();</script></body>`,
        ),
        { headers },
      );
    }
    return new Response(file, { headers });
  },
});

console.log(`[dev] HELLCUBE running at http://localhost:${server.port}`);
