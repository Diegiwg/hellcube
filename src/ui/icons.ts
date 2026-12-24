/**
 * Isometric voxel icons drawn on tiny 2D canvases for item cards, the roster and the HUD.
 * Everything is made of cubes, matching the in-game WebGL models.
 */

type Box = [number, number, number, number, number, number, number]; // x0,x1,y0,y1,z0,z1,hex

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

const STEEL = 0x5a6270;
const STEEL_D = 0x343a44;
const DARK = 0x24232a;
const WOOD = 0x6a4a2c;
const GOLD = 0xd9a441;
const BONE = 0xd9cdb4;
const BRASS = 0xb08a3a;

const MODELS: Record<string, Box[]> = {
  nailgun: [
    [-1.4, 0.8, 1.0, 1.6, -0.3, 0.3, STEEL],
    [-0.45, 0.05, 0.15, 1.0, -0.3, 0.3, WOOD],
    [0.8, 1.75, 1.14, 1.46, -0.2, 0.2, STEEL_D],
    [1.75, 2.0, 1.08, 1.52, -0.25, 0.25, 0xffd76a],
    [-0.7, 0.45, 1.6, 1.86, -0.2, 0.2, GOLD],
    [-0.1, 0.35, 1.0, 1.6, -0.38, 0.38, STEEL_D],
  ],
  scattergun: [
    [-1.6, -0.6, 0.5, 1.3, -0.38, 0.38, WOOD],
    [-0.6, 0.55, 0.88, 1.52, -0.38, 0.38, 0x4a3a2c],
    [0.55, 1.85, 1.06, 1.36, -0.34, -0.04, STEEL_D],
    [0.55, 1.85, 1.06, 1.36, 0.04, 0.34, STEEL_D],
    [1.85, 2.02, 1.0, 1.42, -0.38, 0.38, 0xff9a4a],
    [-0.2, 0.3, 1.52, 1.72, -0.22, 0.22, GOLD],
  ],
  repeater: [
    [-1.5, -0.8, 0.8, 1.45, -0.3, 0.3, 0x2c3a40],
    [-0.8, 0.45, 1.0, 1.52, -0.32, 0.32, 0x35505a],
    [0.45, 1.85, 1.14, 1.4, -0.18, 0.18, STEEL_D],
    [1.85, 2.02, 1.08, 1.46, -0.22, 0.22, 0x7ff5ee],
    [-0.1, 0.65, 0.52, 1.06, -0.48, 0.48, GOLD],
    [-0.45, 0.3, 1.52, 1.76, -0.2, 0.2, 0x7ff5ee],
  ],
  handcannon: [
    [-1.3, 0.65, 0.9, 1.8, -0.48, 0.48, 0x4a352e],
    [-0.65, -0.05, 0.1, 0.9, -0.38, 0.38, DARK],
    [0.65, 1.85, 1.1, 1.64, -0.36, 0.36, STEEL],
    [1.85, 2.08, 1.0, 1.74, -0.48, 0.48, GOLD],
    [2.08, 2.2, 1.2, 1.54, -0.26, 0.26, 0xff5a3a],
    [-0.9, 0.2, 1.8, 2.02, -0.24, 0.24, 0x241e1c],
  ],
  hexorb: [
    [-0.6, 0.6, 1.1, 2.3, -0.6, 0.6, 0x8a4ae0],
    [-0.22, 0.22, 0.95, 2.45, -0.22, 0.22, 0xf2e6ff],
    [-1.35, -0.95, 0.55, 0.95, -0.2, 0.2, 0xc77bff],
    [0.95, 1.35, 0.75, 1.15, -0.2, 0.2, 0xc77bff],
    [-0.2, 0.2, 2.6, 3.0, -0.2, 0.2, 0xc77bff],
  ],
  plate: [
    [-0.9, 0.9, 1.0, 2.6, -0.5, 0.5, 0x5f6b7a],
    [-1.35, -0.9, 2.0, 2.65, -0.56, 0.56, 0x6f7d8e],
    [0.9, 1.35, 2.0, 2.65, -0.56, 0.56, 0x6f7d8e],
    [-0.95, 0.95, 0.72, 1.0, -0.56, 0.56, GOLD],
    [-0.28, 0.28, 1.55, 2.1, 0.5, 0.6, GOLD],
    [-0.6, -0.3, 1.15, 1.45, 0.5, 0.58, STEEL_D],
  ],
  leather: [
    [-0.85, 0.85, 1.0, 2.5, -0.42, 0.42, 0x7a5236],
    [-1.25, -0.85, 2.0, 2.55, -0.5, 0.5, 0x8a5f3f],
    [0.85, 1.25, 2.0, 2.55, -0.5, 0.5, 0x8a5f3f],
    [-0.9, 0.9, 0.72, 1.0, -0.48, 0.48, 0x3a2a1c],
    [-0.35, 0.3, 1.1, 1.45, 0.42, 0.52, 0xc9a23a],
    [0.2, 0.55, 1.9, 2.25, 0.42, 0.52, 0xc9a23a],
    [-0.55, -0.2, 1.9, 2.25, 0.42, 0.52, 0xc9a23a],
  ],
  harness: [
    [-0.85, 0.85, 1.0, 2.45, -0.4, 0.4, 0x35323c],
    [-1.3, -0.85, 2.05, 2.6, -0.5, 0.5, 0x4a4654],
    [0.85, 1.3, 2.05, 2.6, -0.5, 0.5, 0x4a4654],
    [-0.95, -0.55, 2.6, 3.0, -0.25, 0.25, STEEL],
    [0.55, 0.95, 2.6, 3.0, -0.25, 0.25, STEEL],
    [-0.3, 0.3, 1.4, 2.0, 0.4, 0.5, 0xff7a3a],
    [-0.9, 0.9, 0.75, 1.0, -0.46, 0.46, 0x24222a],
  ],
  rags: [
    [-0.8, 0.8, 1.15, 2.45, -0.38, 0.38, 0x7a1f2a],
    [-0.95, -0.55, 0.85, 1.5, -0.36, 0.36, 0x5e1620],
    [-0.1, 0.35, 0.7, 1.4, -0.38, 0.38, 0x6a1b26],
    [0.5, 0.9, 0.95, 1.55, -0.36, 0.36, 0x5e1620],
    [-1.2, -0.8, 2.0, 2.55, -0.48, 0.48, 0x8a2632],
    [0.8, 1.2, 2.0, 2.55, -0.48, 0.48, 0x8a2632],
    [-0.22, 0.22, 1.6, 2.15, 0.38, 0.48, BONE],
  ],
  sigil: [
    [-0.9, 0.9, 0.35, 1.15, -0.55, 0.55, BRASS],
    [-0.6, 0.6, 1.15, 1.95, -0.4, 0.4, GOLD],
    [-0.25, 0.25, 1.35, 1.75, 0.4, 0.5, 0x5a2a10],
    [-0.25, 0.25, 1.35, 1.75, -0.5, -0.4, 0x5a2a10],
    [-0.55, 0.55, 0.2, 0.35, -0.7, 0.7, 0x6a5020],
    [0.55, 0.85, 0.55, 1.25, -0.2, 0.2, GOLD],
    [-0.85, -0.55, 0.55, 1.25, -0.2, 0.2, GOLD],
  ],
  fang: [
    [-0.35, 0.35, 0.2, 0.75, -0.3, 0.3, 0x4a3a2c],
    [-0.55, 0.5, 0.75, 1.45, -0.42, 0.42, BONE],
    [-0.3, 0.35, 1.45, 2.15, -0.3, 0.3, 0xece4cf],
    [-0.05, 0.3, 2.15, 2.75, -0.2, 0.2, 0xfff8e8],
    [0.3, 0.6, 0.8, 1.1, -0.2, 0.2, 0xff5c5c],
  ],
  coin: [
    [-0.95, 0.95, 0.25, 0.65, -0.85, 0.85, 0x9a7a2a],
    [-0.85, 0.85, 0.65, 1.15, -0.85, 0.85, GOLD],
    [-0.75, 0.75, 1.15, 1.75, -0.75, 0.75, 0xffd24a],
    [-0.75, 0.75, 1.75, 2.2, -0.75, 0.75, GOLD],
    [-0.28, 0.28, 1.2, 1.7, 0.75, 0.84, 0x9a7a2a],
    [-0.28, 0.28, 1.2, 1.7, -0.84, -0.75, 0x9a7a2a],
  ],
  heart: [
    [-0.7, 0.7, 0.75, 2.05, -0.55, 0.55, 0xb01a2a],
    [-0.85, -0.25, 1.75, 2.35, -0.5, 0.5, 0xc22434],
    [0.25, 0.85, 1.75, 2.35, -0.5, 0.5, 0xc22434],
    [-0.15, 0.15, 1.3, 1.9, 0.55, 0.65, 0xffd0d6],
    [-0.42, -0.12, 1.45, 1.75, 0.55, 0.65, 0xffd0d6],
    [-0.95, 0.95, 0.55, 0.8, -0.6, 0.6, 0x6a7a3a],
    [-0.5, 0.5, 0.25, 0.55, -0.45, 0.45, 0x8a9a4a],
    [0.7, 1.0, 1.2, 1.5, -0.2, 0.2, GOLD],
  ],
  feather: [
    [-0.25, 0.25, 0.2, 0.9, -0.2, 0.2, 0x4a4a52],
    [-0.4, 0.45, 0.9, 1.5, -0.35, 0.35, 0x6a7a86],
    [-0.55, 0.6, 1.5, 2.1, -0.42, 0.42, 0x8fa3b0],
    [-0.7, 0.55, 2.1, 2.7, -0.45, 0.45, 0xb8ccd8],
    [-0.45, 0.85, 2.7, 3.15, -0.38, 0.38, 0xe8f2f6],
    [-0.85, -0.45, 1.75, 2.15, -0.3, 0.3, 0x6a7a86],
    [0.55, 0.95, 1.15, 1.55, -0.3, 0.3, 0x6a7a86],
  ],
  die: [
    [-0.85, 0.85, 0.35, 2.05, -0.85, 0.85, 0xe8dfd0],
    [-0.45, -0.15, 1.2, 1.5, 0.85, 0.94, 0x1a1a1f],
    [0.15, 0.45, 1.2, 1.5, 0.85, 0.94, 0x1a1a1f],
    [-0.3, 0.3, 1.55, 1.85, 0.85, 0.94, 0x1a1a1f],
    [-0.45, -0.15, 1.2, 1.5, -0.94, -0.85, 0x1a1a1f],
    [0.15, 0.45, 0.9, 1.2, -0.94, -0.85, 0x1a1a1f],
    [0.15, 0.45, 1.5, 1.8, -0.94, -0.85, 0x1a1a1f],
    [-0.3, 0.3, 2.05, 2.16, -0.3, 0.3, 0xff4d4d],
  ],
  blood_flask: [
    [-0.7, 0.7, 0.35, 1.55, -0.6, 0.6, 0x3a4a52],
    [-0.55, 0.55, 0.55, 1.2, -0.48, 0.48, 0xe02a3a],
    [-0.6, 0.6, 0.95, 1.45, -0.5, 0.5, 0xff4d6a],
    [-0.28, 0.28, 1.55, 2.05, -0.25, 0.25, 0x3a4a52],
    [-0.34, 0.34, 2.05, 2.25, -0.3, 0.3, 0x8a6a4a],
    [-0.1, 0.1, 0.85, 1.25, 0.6, 0.66, 0xffd0d6],
  ],
  hellfire_flask: [
    [-0.7, 0.7, 0.35, 1.55, -0.6, 0.6, 0x3a2a22],
    [-0.55, 0.55, 0.55, 1.2, -0.48, 0.48, 0xff6a1a],
    [-0.6, 0.6, 0.95, 1.45, -0.5, 0.5, 0xff9a2a],
    [-0.28, 0.28, 1.55, 2.05, -0.25, 0.25, 0x3a2a22],
    [-0.34, 0.34, 2.05, 2.25, -0.3, 0.3, 0x8a6a4a],
    [-0.12, 0.12, 0.85, 1.3, 0.6, 0.68, 0xfff0a0],
    [0.7, 0.9, 1.1, 1.5, -0.15, 0.15, 0xffd24a],
  ],
};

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
    const model = MODELS[kind] ?? MODELS.die;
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
