export type RGB = [number, number, number];

const cache = new Map<number, RGB>();

/** Cached sRGB tuple (0..1) from a 0xRRGGBB literal. Treat as read-only. */
export function rgb(hex: number): RGB {
  let c = cache.get(hex);
  if (!c) {
    c = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
    cache.set(hex, c);
  }
  return c;
}

export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function scaleRgb(c: RGB, f: number): RGB {
  return [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)];
}

export function cssRgb(c: RGB, alpha = 1): string {
  const r = Math.round(c[0] * 255);
  const g = Math.round(c[1] * 255);
  const b = Math.round(c[2] * 255);
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

export function hexCss(hex: number): string {
  return "#" + hex.toString(16).padStart(6, "0");
}

export const WHITE: RGB = [1, 1, 1];
export const BLOOD: RGB = [0.62, 0.04, 0.06];
export const BLOOD_DARK: RGB = [0.3, 0.02, 0.03];
export const BONE: RGB = [0.86, 0.82, 0.72];

const shadeCache = new Map<number, RGB>();
/** Cached darkened/brightened variant of a hex color. factor 0..2, quantized to 0.05. */
export function shadeHex(hex: number, factor: number): RGB {
  const q = Math.max(0, Math.min(40, Math.round(factor * 20)));
  const key = hex * 64 + q;
  let c = shadeCache.get(key);
  if (!c) {
    const b = rgb(hex);
    const k = q / 20;
    c = [Math.min(1, b[0] * k), Math.min(1, b[1] * k), Math.min(1, b[2] * k)];
    shadeCache.set(key, c);
  }
  return c;
}

const flashCache = new Map<number, RGB>();
/** Cached color mixed toward white for hit flashes. t in 0..1, quantized to 1/8. */
export function flashHex(hex: number, t: number): RGB {
  const q = Math.max(0, Math.min(8, Math.round(t * 8)));
  if (q === 0) return rgb(hex);
  const key = hex * 16 + q;
  let c = flashCache.get(key);
  if (!c) {
    const b = rgb(hex);
    const k = (q / 8) * 0.85;
    c = [b[0] + (1 - b[0]) * k, b[1] + (1 - b[1]) * k, b[2] + (1 - b[2]) * k];
    flashCache.set(key, c);
  }
  return c;
}

const mixCache = new Map<number, RGB>();
/** Cached mix of two hex colors, t quantized to 1/16. */
export function mixHex(a: number, b: number, t: number): RGB {
  const q = Math.max(0, Math.min(16, Math.round(t * 16)));
  const key = (a * 64 + (b & 63)) * 32 + q;
  let c = mixCache.get(key);
  if (!c) {
    const ca = rgb(a);
    const cb = rgb(b);
    const k = q / 16;
    c = [ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k];
    if (mixCache.size > 4000) mixCache.clear();
    mixCache.set(key, c);
  }
  return c;
}
