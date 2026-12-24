// Build-time art optimizer: turns the approved reference images in docs/reference/ into small
// web-ready JPEG thumbnails in dist/assets/art/ for the UI (character portraits, act cards,
// merchant, end screens). Uses ffmpeg; if it is unavailable the UI falls back to voxel icons.
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

interface ArtJob {
  src: string;
  out: string;
  width: number;
}

const JOBS: ArtJob[] = [
  { src: "docs/reference/char-01_the-heel.png", out: "art/char-heel.jpg", width: 360 },
  { src: "docs/reference/char-02_the-butcher.png", out: "art/char-butcher.jpg", width: 360 },
  { src: "docs/reference/char-03_the-knife.png", out: "art/char-knife.jpg", width: 360 },
  { src: "docs/reference/char-04_the-preacher.png", out: "art/char-preacher.jpg", width: 360 },
  { src: "docs/reference/char-05_the-sack.png", out: "art/char-sack.jpg", width: 360 },
  { src: "docs/reference/char-06_the-gravedigger.png", out: "art/char-gravedigger.jpg", width: 360 },
  { src: "docs/reference/boss-01_the-butcher.png", out: "art/boss-butcher.jpg", width: 420 },
  { src: "docs/reference/boss-02_the-glutton.png", out: "art/boss-glutton.jpg", width: 420 },
  { src: "docs/reference/boss-03_the-crowned.png", out: "art/boss-crowned.jpg", width: 420 },
  { src: "docs/reference/arena-01_bone-yard.png", out: "art/act-1.jpg", width: 640 },
  { src: "docs/reference/arena-02_gilded-maw.png", out: "art/act-2.jpg", width: 640 },
  { src: "docs/reference/arena-03_throne-of-cubes.png", out: "art/act-3.jpg", width: 640 },
  { src: "docs/reference/story-03_hooded-merchant_alt.jpg", out: "art/merchant.jpg", width: 640 },
  { src: "docs/reference/story-02_aftermath_alt.jpg", out: "art/end-death.jpg", width: 1280 },
  { src: "docs/reference/story-01_the-descent_alt.jpg", out: "art/end-victory.jpg", width: 1280 },
  { src: "docs/reference/key-01_arena-diorama.png", out: "art/title.jpg", width: 1280 },
];

export interface GeneratedArt {
  count: number;
  bytes: number;
  files: string[];
}

export async function generateArt(outDir: string, root = join(import.meta.dir, "..")): Promise<GeneratedArt> {
  const artDir = join(outDir, "assets", "art");
  mkdirSync(artDir, { recursive: true });
  const result: GeneratedArt = { count: 0, bytes: 0, files: [] };
  for (const job of JOBS) {
    const src = join(root, job.src);
    const out = join(outDir, "assets", job.out);
    if (!existsSync(src)) continue;
    try {
      const res = Bun.spawnSync([
        "ffmpeg",
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        src,
        "-vf",
        `scale=${job.width}:-2:flags=lanczos`,
        "-q:v",
        "3",
        out,
      ]);
      if (res.exitCode === 0 && existsSync(out)) {
        result.count++;
        result.bytes += Bun.file(out).size;
        result.files.push(job.out);
      }
    } catch {
      // ffmpeg missing: skip this thumbnail, the UI falls back to voxel icons / gradients.
    }
  }
  return result;
}

if (import.meta.main) {
  const outDir = process.argv[2] ?? join(import.meta.dir, "..", "dist");
  const res = await generateArt(outDir);
  console.log(`[art] ${res.count} thumbnails, ${(res.bytes / 1024).toFixed(0)} KB -> ${join(outDir, "assets", "art")}`);
}
