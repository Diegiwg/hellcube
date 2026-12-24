/**
 * Isometric voxel icons drawn on tiny 2D canvases for item cards, the roster and the HUD.
 * Everything is made of cubes, matching the in-game WebGL models.
 */

import type { Box } from "../gamedata/icon-models";

function darken(hex: number, f: number): number {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | b;
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function css(hex: number): string {
  return `rgb(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255})`;
}


export interface HeroPalette {
  body: number;
  armor: number;
  accent: number;
  glow: number;
  skin: number;
}

function heroModel(pal: HeroPalette): Box[] {
  return [
    [-0.55, -0.15, 0.0, 0.72, -0.26, 0.26, darken(pal.body, 0.85)],
    [0.15, 0.55, 0.0, 0.72, -0.26, 0.26, darken(pal.body, 0.85)],
    [-0.65, 0.65, 0.72, 1.72, -0.36, 0.36, pal.armor],
    [-0.96, -0.65, 1.4, 1.82, -0.42, 0.42, darken(pal.armor, 0.8)],
    [0.65, 0.96, 1.4, 1.82, -0.42, 0.42, darken(pal.armor, 0.8)],
    [-0.5, 0.5, 1.72, 2.5, -0.4, 0.4, pal.skin],
    [-0.32, -0.12, 2.05, 2.2, 0.4, 0.48, pal.glow],
    [0.12, 0.32, 2.05, 2.2, 0.4, 0.48, pal.glow],
    [-0.64, -0.44, 2.5, 3.0, -0.16, 0.16, pal.accent],
    [0.44, 0.64, 2.5, 3.0, -0.16, 0.16, pal.accent],
    [-0.28, 0.28, 1.05, 1.48, 0.36, 0.46, pal.accent],
    [-0.72, -0.5, 0.95, 1.42, 0.1, 0.32, darken(pal.body, 0.95)],
    [0.5, 0.72, 0.95, 1.42, 0.1, 0.32, darken(pal.body, 0.95)],
  ];
}

function drawModel(canvas: HTMLCanvasElement, boxes: Box[]): void {
  const cssSize = 64;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(cssSize * dpr);
  canvas.height = Math.round(cssSize * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssSize, cssSize);

  const iso = (x: number, y: number, z: number): [number, number] => [(x - z) * 0.866, (x + z) * 0.5 - y];
  // Fit bounding box
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    for (const x of [b[0], b[1]]) {
      for (const y of [b[2], b[3]]) {
        for (const z of [b[4], b[5]]) {
          const [px, py] = iso(x, y, z);
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
    }
  }
  const pad = 5;
  const scale = Math.min((cssSize - pad * 2) / (maxX - minX), (cssSize - pad * 2) / (maxY - minY));
  const offX = cssSize / 2 - ((minX + maxX) / 2) * scale;
  const offY = cssSize / 2 - ((minY + maxY) / 2) * scale;
  const P = (x: number, y: number, z: number): [number, number] => {
    const [px, py] = iso(x, y, z);
    return [offX + px * scale, offY + py * scale];
  };

  const sorted = boxes
    .map((b, i) => ({ b, i, depth: (b[0] + b[1]) / 2 + (b[4] + b[5]) / 2 + (b[2] + b[3]) / 2 }))
    .sort((a, c) => a.depth - c.depth || a.i - c.i);

  const poly = (pts: [number, number][], fill: string, stroke: string): void => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.75;
    ctx.stroke();
  };

  for (const { b } of sorted) {
    const [x0, x1, y0, y1, z0, z1, hex] = b;
    const rgbv = hexToRgb(hex);
    const shade = (f: number): string => `rgb(${Math.round(rgbv[0] * f)},${Math.round(rgbv[1] * f)},${Math.round(rgbv[2] * f)})`;
    const edge = "rgba(0,0,0,0.38)";
    // +z face (front-left)
    poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], shade(0.56), edge);
    // +x face (front-right)
    poly([P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0)], shade(0.76), edge);
    // top face
    poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], shade(1.08), edge);
  }
  void css;
}

/** Renders every <canvas data-icon="..."> inside root. */

// ---------------------------------------------------------------------------
// Binary icon pack (assets/icons.hcvx), generated at build time by scripts/gen-assets.ts.
// Format: "HCVX" magic, u16 version=1, u16 modelCount, directory, then 16-byte boxes.
// ---------------------------------------------------------------------------
const FALLBACK_MODELS: Record<string, Box[]> = {
  cube: [
    [-0.6, 0.6, 0.3, 1.5, -0.6, 0.6, 0xd9a441],
    [-0.42, 0.42, 1.5, 2.1, -0.42, 0.42, 0xffd24a],
  ],
  die: [
    [-0.85, 0.85, 0.35, 2.05, -0.85, 0.85, 0xe8dfd0],
  ],
};
let binaryModels: Record<string, Box[]> | null = null;
let usingBinary = false;

/** True when the icon voxel models came from the baked binary pack (assets/icons.hcvx). */
export function iconsAreBinary(): boolean {
  return usingBinary;
}

export function decodeIconModels(buf: ArrayBuffer): Record<string, Box[]> | null {
  if (buf.byteLength < 8) return null;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== 0x48 || dv.getUint8(1) !== 0x43 || dv.getUint8(2) !== 0x56 || dv.getUint8(3) !== 0x58) return null; // "HCVX"
  if (dv.getUint16(4, true) !== 1) return null;
  const modelCount = dv.getUint16(6, true);
  let off = 8;
  const dec = new TextDecoder();
  const dir: { name: string; boxes: number; dataOffset: number }[] = [];
  for (let i = 0; i < modelCount; i++) {
    if (off + 1 > buf.byteLength) return null;
    const nameLen = dv.getUint8(off);
    off += 1;
    if (off + nameLen + 6 > buf.byteLength) return null;
    const name = dec.decode(new Uint8Array(buf, off, nameLen));
    off += nameLen;
    const boxes = dv.getUint16(off, true);
    off += 2;
    const dataOffset = dv.getUint32(off, true);
    off += 4;
    dir.push({ name, boxes, dataOffset });
  }
  const out: Record<string, Box[]> = {};
  for (const m of dir) {
    if (m.dataOffset + m.boxes * 16 > buf.byteLength) return null;
    const boxes: Box[] = [];
    let p = m.dataOffset;
    for (let i = 0; i < m.boxes; i++) {
      const x0 = dv.getInt16(p, true) / 64;
      const x1 = dv.getInt16(p + 2, true) / 64;
      const y0 = dv.getInt16(p + 4, true) / 64;
      const y1 = dv.getInt16(p + 6, true) / 64;
      const z0 = dv.getInt16(p + 8, true) / 64;
      const z1 = dv.getInt16(p + 10, true) / 64;
      const r = dv.getUint8(p + 12);
      const g = dv.getUint8(p + 13);
      const b = dv.getUint8(p + 14);
      boxes.push([x0, x1, y0, y1, z0, z1, (r << 16) | (g << 8) | b]);
      p += 16;
    }
    out[m.name] = boxes;
  }
  return out;
}

/** Fetches and installs the baked icon pack. Returns false when unavailable (fallback models are used). */
export async function loadIconModels(base = "./assets/"): Promise<boolean> {
  try {
    const res = await fetch(`${base}icons.hcvx`, { cache: "force-cache" });
    if (!res.ok) return false;
    const models = decodeIconModels(await res.arrayBuffer());
    if (!models || Object.keys(models).length === 0) return false;
    binaryModels = models;
    usingBinary = true;
    return true;
  } catch {
    return false;
  }
}

export function paintIcons(root: ParentNode): void {
  const canvases = root.querySelectorAll<HTMLCanvasElement>("canvas[data-icon]");
  canvases.forEach((canvas) => {
    const kind = canvas.dataset.icon ?? "cube";
    if (kind === "hero") {
      const pal: HeroPalette = {
        body: parseInt(canvas.dataset.body ?? "2a2228", 16),
        armor: parseInt(canvas.dataset.armor ?? "8e1f2f", 16),
        accent: parseInt(canvas.dataset.accent ?? "d9a441", 16),
        glow: parseInt(canvas.dataset.glow ?? "ffd24a", 16),
        skin: parseInt(canvas.dataset.skin ?? "cdbfa6", 16),
      };
      drawModel(canvas, heroModel(pal));
      return;
    }
    const models = binaryModels ?? FALLBACK_MODELS;
    const model = models[kind] ?? models.die ?? FALLBACK_MODELS.die;
    drawModel(canvas, model);
  });
}

/** Small helper that returns the HTML for an icon canvas. */
export function iconHtml(kind: string, cls = "icon"): string {
  return `<canvas class="${cls}" data-icon="${kind}" width="64" height="64"></canvas>`;
}

export function heroIconHtml(pal: { body: number; armor: number; accent: number; glow: number; skin: number }, cls = "icon"): string {
  const h = (n: number): string => n.toString(16).padStart(6, "0");
  return `<canvas class="${cls}" data-icon="hero" data-body="${h(pal.body)}" data-armor="${h(pal.armor)}" data-accent="${h(pal.accent)}" data-glow="${h(pal.glow)}" data-skin="${h(pal.skin)}" width="64" height="64"></canvas>`;
}

// ---------------------------------------------------------------------------
// Generated reference art (build-time optimized thumbnails in assets/art/).
// Each portrait keeps the voxel canvas as fallback: if the image is missing,
// onerror removes it and the cube icon underneath stays visible.
// ---------------------------------------------------------------------------
const CHAR_ART: Record<string, string> = {
  heel: "char-heel.jpg",
  butcher: "char-butcher.jpg",
  knife: "char-knife.jpg",
  preacher: "char-preacher.jpg",
  sack: "char-sack.jpg",
  gravedigger: "char-gravedigger.jpg",
};

/** URL of a Heel's portrait art (see scripts/gen-art.ts). */
export function charArtUrl(charId: string): string {
  return `./assets/art/${CHAR_ART[charId] ?? "char-heel.jpg"}`;
}

/** An absolutely positioned image that covers its wrapper and silently disappears if missing. */
export function artOverlay(url: string, alt = ""): string {
  return `<img class="art-overlay" src="${url}" alt="${alt}" loading="lazy" onerror="this.remove()" />`;
}

/** Character portrait: generated art on top of the voxel hero icon fallback. */
export function heroPortraitHtml(charId: string, pal: { body: number; armor: number; accent: number; glow: number; skin: number }, cls = "icon"): string {
  return `<span class="art-wrap">${heroIconHtml(pal, cls)}${artOverlay(charArtUrl(charId))}</span>`;
}
