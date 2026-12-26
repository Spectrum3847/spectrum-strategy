import type { Box } from "./finder";

const twists = [0, 0.2, -0.2];

export function readingBoxes(b: Box): Box[] {
  const tall = b.h > b.w * 1.3;
  const base = tall
    ? [
        { ...b, w: b.h, h: b.w, ang: b.ang + Math.PI / 2 },
        { ...b, w: b.h, h: b.w, ang: b.ang - Math.PI / 2 },
      ]
    : [b, { ...b, ang: b.ang + Math.PI }];
  return base.flatMap((r) =>
    twists.map((twist) => (twist === 0 ? r : { ...r, ang: r.ang + twist })),
  );
}

export function fabricShare(rgba: ArrayLike<number>): number {
  let colour = 0;
  let n = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const r = (rgba[i] ?? 0) / 255;
    const g = (rgba[i + 1] ?? 0) / 255;
    const b = (rgba[i + 2] ?? 0) / 255;
    const mx = Math.max(r, g, b);
    const d = mx - Math.min(r, g, b);
    const s = mx ? d / mx : 0;
    if (s < 0.3 && mx > 0.65) continue;
    n++;
    if (s <= 0.4 || mx <= 0.2) continue;
    const h6 =
      mx === r
        ? ((g - b) / d) % 6
        : mx === g
          ? (b - r) / d + 2
          : (r - g) / d + 4;
    const hue = (h6 * 60 + 360) % 360;
    if (hue < 20 || hue > 330 || (hue > 195 && hue < 255)) colour++;
  }
  return n ? colour / n : 0;
}

export const cropSize = (b: Box) => ({ w: b.w * 1.2, h: b.h * 1.5 });

const detMean = [0.485, 0.456, 0.406];
const detStd = [0.229, 0.224, 0.225];

export function detInput(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
): Float32Array {
  const n = width * height;
  const x = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    for (let ch = 0; ch < 3; ch++) {
      x[ch * n + i] =
        ((rgba[i * 4 + (2 - ch)] ?? 0) / 255 - (detMean[ch] ?? 0)) /
        (detStd[ch] ?? 1);
    }
  }
  return x;
}

export const recHeight = 48;

export const recWidth = (cropW: number, cropH: number) =>
  Math.min(320, Math.max(8, Math.ceil((recHeight * cropW) / cropH)));

export function recInput(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
): Float32Array {
  const n = width * height;
  const x = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    for (let ch = 0; ch < 3; ch++) {
      x[ch * n + i] = (rgba[i * 4 + (2 - ch)] ?? 0) / 127.5 - 1;
    }
  }
  return x;
}
