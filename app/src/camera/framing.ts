import { regions } from "../bumper/finder";

export const framingLimits = {
  edge: 0.02,
  maxSpan: 0.92,
  room: 6,
  minArea: 0.004,
  band: 2.2,
  blueSat: 0.45,
  blueHi: 245,
  stack: 1,
};

export type FramingLimits = typeof framingLimits;

export type FrameWhy =
  | ""
  | "no bumper"
  | "no bumper number in view"
  | "bumper cut off at the side"
  | "bumper fills the width"
  | "bumper cut off at the bottom"
  | "no room above the bumper";

export interface FrameBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  span: number;
  digits: number;
}

export interface FrameResult {
  fabric: number;
  bumper: boolean;
  number: boolean;
  box: FrameBox | null;
  fits: boolean | null;
  why: FrameWhy;
}

interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  w: number;
  h: number;
  n: number;
}

interface Line {
  cx: number;
  cy: number;
  h: number;
}

interface Part extends Rect {
  text: boolean;
  band: boolean;
}

function bbox(px: number[], width: number): Rect {
  let x0 = Number.POSITIVE_INFINITY;
  let x1 = -1;
  let y0 = Number.POSITIVE_INFINITY;
  let y1 = -1;
  for (const v of px) {
    const x = v % width;
    const y = Math.floor(v / width);
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0, x1, y0, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, n: px.length };
}

function group(chars: Rect[]): Line[] {
  const parent = chars.map((_, i) => i);
  const find = (i: number): number => {
    const p = parent[i] ?? i;
    if (p === i) return i;
    const root = find(p);
    parent[i] = root;
    return root;
  };
  for (let i = 0; i < chars.length; i++) {
    for (let j = i + 1; j < chars.length; j++) {
      const a = chars[i];
      const b = chars[j];
      if (!a || !b) continue;
      const hm = Math.max(a.h, b.h);
      if (hm > 1.6 * Math.min(a.h, b.h)) continue;
      const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
      const dy = Math.abs(a.y0 + a.y1 - (b.y0 + b.y1)) / 2;
      if (gap < 1.5 * hm && dy < 0.6 * hm) parent[find(i)] = find(j);
    }
  }
  const groups = new Map<number, Rect[]>();
  chars.forEach((c, i) => {
    const root = find(i);
    const g = groups.get(root);
    if (g) g.push(c);
    else groups.set(root, [c]);
  });
  const lines: Line[] = [];
  for (const g of groups.values()) {
    if (g.length < 2 || g.length > 6) continue;
    let cx = 0;
    let cy = 0;
    let h = 0;
    for (const c of g) {
      cx += (c.x0 + c.x1) / 2;
      cy += (c.y0 + c.y1) / 2;
      h += c.h;
    }
    lines.push({ cx: cx / g.length, cy: cy / g.length, h: h / g.length });
  }
  return lines;
}

const holds = (l: Line, b: Rect) =>
  l.cx >= b.x0 && l.cx <= b.x1 && l.cy >= b.y0 && l.cy <= b.y1;

export function analyseFrame(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
  limits = framingLimits,
): FrameResult {
  const N = width * height;
  const bump = new Uint8Array(N);
  const white = new Uint8Array(N);
  let nb = 0;
  for (let i = 0; i < N; i++) {
    const r = rgba[i * 4] ?? 0;
    const g = rgba[i * 4 + 1] ?? 0;
    const b = rgba[i * 4 + 2] ?? 0;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const s = mx ? (mx - mn) / mx : 0;
    if (s > limits.blueSat && mx > 51) {
      let hue =
        mx === r
          ? ((g - b) / (mx - mn)) % 6
          : mx === g
            ? (b - r) / (mx - mn) + 2
            : (r - g) / (mx - mn) + 4;
      hue = (hue * 60 + 360) % 360;
      if (
        (s > 0.45 && (hue < 15 || hue > 335)) ||
        (hue > 205 && hue < limits.blueHi)
      ) {
        bump[i] = 1;
        nb++;
      }
    }
    if (s < 0.3 && mx > 166) white[i] = 1;
  }

  const R = Math.max(2, Math.round(width / 80));
  const stride = width + 1;
  const fab = new Uint8Array(N);
  const ii = new Int32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      ii[(y + 1) * stride + x + 1] =
        (bump[y * width + x] ?? 0) +
        (ii[y * stride + x + 1] ?? 0) +
        (ii[(y + 1) * stride + x] ?? 0) -
        (ii[y * stride + x] ?? 0);
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - R);
      const x1 = Math.min(width, x + R + 1);
      const y0 = Math.max(0, y - R);
      const y1 = Math.min(height, y + R + 1);
      const sum =
        (ii[y1 * stride + x1] ?? 0) -
        (ii[y0 * stride + x1] ?? 0) -
        (ii[y1 * stride + x0] ?? 0) +
        (ii[y0 * stride + x0] ?? 0);
      fab[y * width + x] = sum / ((x1 - x0) * (y1 - y0)) > 0.35 ? 1 : 0;
    }
  }

  const chars = regions(
    (s) => white[s] === 1 && fab[s] === 1,
    width,
    height,
    (px) => px.length >= 6,
  )
    .map((px) => bbox(px, width))
    .filter(
      (b) =>
        b.h >= 4 &&
        b.h <= height * 0.5 &&
        b.w <= 6 * b.h &&
        b.n / (b.w * b.h) <= 0.9,
    );
  const lines = group(chars);

  const parts: Part[] = regions(
    (s) => fab[s] === 1,
    width,
    height,
    (px) => px.length >= limits.minArea * N,
  )
    .map((px) => bbox(px, width))
    .map((b) => ({
      ...b,
      text: lines.some((l) => holds(l, b)),
      band: b.w >= limits.band * b.h,
    }));

  let bumpers = parts.filter((b) => b.text);
  if (limits.stack) {
    const all = bumpers;
    bumpers = all.filter(
      (b) =>
        !all.some(
          (o) =>
            o !== b &&
            o.y1 <= b.y0 + 0.5 * b.h &&
            b.y0 - o.y1 <= limits.stack * o.h &&
            Math.min(o.x1, b.x1) - Math.max(o.x0, b.x0) >=
              0.5 * Math.min(o.w, b.w),
        ),
    );
  }

  const out: FrameResult = {
    fabric: nb / N,
    bumper: bumpers.length > 0,
    number: lines.length > 0,
    box: null,
    fits: null,
    why: "",
  };
  const first = bumpers[0];
  if (!first) {
    out.why = parts.length ? "no bumper number in view" : "no bumper";
    return out;
  }

  const main = bumpers.reduce((a, b) => (b.n > a.n ? b : a), first);
  const mine = parts.filter(
    (b) =>
      b === main ||
      ((b.band || b.text) &&
        Math.min(b.y1, main.y1) - Math.max(b.y0, main.y0) >=
          0.3 * Math.min(b.h, main.h) &&
        Math.max(b.x0, main.x0) - Math.min(b.x1, main.x1) <= 2 * main.h),
  );
  const x0 = Math.min(...mine.map((b) => b.x0));
  const x1 = Math.max(...mine.map((b) => b.x1));
  const y0 = Math.min(...mine.map((b) => b.y0));
  const y1 = Math.max(...mine.map((b) => b.y1));
  const digitH = Math.max(
    ...lines.filter((l) => holds(l, main)).map((l) => l.h),
  );
  const box: FrameBox = {
    digits: y0 / digitH,
    left: x0 / width,
    right: (width - 1 - x1) / width,
    top: y0 / height,
    bottom: (height - 1 - y1) / height,
    span: (x1 - x0 + 1) / width,
  };
  out.box = box;
  out.why =
    box.left < limits.edge || box.right < limits.edge
      ? "bumper cut off at the side"
      : box.span > limits.maxSpan
        ? "bumper fills the width"
        : box.bottom < limits.edge
          ? "bumper cut off at the bottom"
          : box.digits < limits.room
            ? "no room above the bumper"
            : "";
  out.fits = out.why === "";
  return out;
}
