export const levelLimits = { tail: 0.01, gain: 4 };

export interface Levels {
  lo: [number, number, number];
  k: [number, number, number];
}

export function levels(
  rgba: ArrayLike<number>,
  step = 1,
  limits = levelLimits,
): Levels {
  const hist = [
    new Uint32Array(256),
    new Uint32Array(256),
    new Uint32Array(256),
  ];
  const n = Math.floor(rgba.length / 4);
  let seen = 0;
  for (let i = 0; i < n; i += step) {
    for (let c = 0; c < 3; c++) {
      const h = hist[c];
      const v = rgba[i * 4 + c] ?? 0;
      if (h) h[v] = (h[v] ?? 0) + 1;
    }
    seen++;
  }
  const lo: [number, number, number] = [0, 0, 0];
  const k: [number, number, number] = [1, 1, 1];
  for (let c = 0; c < 3; c++) {
    const h = hist[c] ?? new Uint32Array(256);
    let hi = 255;
    for (let a = 0; hi > 0; hi--) {
      a += h[hi] ?? 0;
      if (a >= limits.tail * seen) break;
    }
    let low = 0;
    for (let b = 0; low < hi; low++) {
      b += h[low] ?? 0;
      if (b >= limits.tail * seen) break;
    }
    const floor = Math.min(low, hi / 3);
    lo[c] = floor;
    k[c] = Math.min(limits.gain, Math.max(1, 255 / Math.max(hi - floor, 1)));
  }
  return { lo, k };
}

export function levelTables(l: Levels): Uint8ClampedArray[] {
  return [0, 1, 2].map((c) => {
    const t = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) t[v] = (v - (l.lo[c] ?? 0)) * (l.k[c] ?? 1);
    return t;
  });
}

export function applyLevels(rgba: Uint8ClampedArray, l: Levels): void {
  const [r, g, b] = levelTables(l);
  if (!r || !g || !b) return;
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = r[rgba[i] ?? 0] ?? 0;
    rgba[i + 1] = g[rgba[i + 1] ?? 0] ?? 0;
    rgba[i + 2] = b[rgba[i + 2] ?? 0] ?? 0;
  }
}
