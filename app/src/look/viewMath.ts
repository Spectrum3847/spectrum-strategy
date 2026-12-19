export const TAU = 2 * Math.PI;

export const maxZoom = 4;

export const wrapAngle = (d: number) => d - TAU * Math.round(d / TAU);

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

export interface TurnRange {
  full: boolean;
  lo: number;
  hi: number;
}

export function turnRange(azs: readonly number[]): TurnRange {
  const sorted = [...azs].sort((a, b) => a - b);
  if (sorted.length === 0) return { full: true, lo: -Math.PI, hi: Math.PI };
  let gap = 0;
  let at = 0;
  sorted.forEach((a, i) => {
    const next = sorted[i + 1] ?? (sorted[0] as number) + TAU;
    if (next - a > gap) {
      gap = next - a;
      at = i;
    }
  });
  if (gap < 0.35) return { full: true, lo: -Math.PI, hi: Math.PI };
  const lo = sorted[(at + 1) % sorted.length] as number;
  const end = sorted[at] as number;
  return { full: false, lo, hi: end < lo ? end + TAU : end };
}

export const turnDegrees = (range: TurnRange) =>
  range.full ? 360 : Math.round(((range.hi - range.lo) * 180) / Math.PI);

export function clampTurn(az: number, range: TurnRange): number {
  if (range.full) return wrapAngle(az);
  const mid = (range.lo + range.hi) / 2;
  return clamp(mid + wrapAngle(az - mid), range.lo, range.hi);
}

interface Poses {
  azs: readonly number[];
  els: readonly number[];
}

const heightWeight = 1.5;

export function distance(p: Poses, i: number, az: number, el: number) {
  const a = wrapAngle((p.azs[i] ?? 0) - az);
  const e = heightWeight * ((p.els[i] ?? 0) - el);
  return a * a + e * e;
}

export function nearest(p: Poses, az: number, el: number) {
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  let second = -1;
  let secondDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < p.azs.length; i++) {
    const d = distance(p, i, az, el);
    if (d < bestDistance) {
      second = best;
      secondDistance = bestDistance;
      best = i;
      bestDistance = d;
    } else if (d < secondDistance) {
      second = i;
      secondDistance = d;
    }
  }
  return { best, second };
}

const aheadStep = 0.02;
const aheadCount = 12;
const behindCount = 3;

export function wanted(
  p: Poses,
  range: TurnRange,
  az: number,
  el: number,
  direction: 1 | -1,
): number[] {
  const { best, second } = nearest(p, az, el);
  const list = [best, second];
  for (let k = 1; k <= aheadCount; k++) {
    list.push(
      nearest(p, clampTurn(az + direction * k * aheadStep, range), el).best,
    );
  }
  for (let k = 1; k <= behindCount; k++) {
    list.push(
      nearest(p, clampTurn(az - direction * k * aheadStep, range), el).best,
    );
  }
  return [...new Set(list)].filter((i) => i >= 0);
}

export function dragTurn(
  dx: number,
  dy: number,
  width: number,
  height: number,
  heightSpan: number,
) {
  const k = TAU / Math.max(600, width * 1.6);
  const kHeight =
    heightSpan > 0.01 ? heightSpan / Math.max(200, height * 0.5) : k;
  return { az: -dx * k, el: dy * kHeight };
}

export interface View {
  az: number;
  el: number;
  zoom: number;
  px: number;
  py: number;
}

export function clampView(v: View, w: number, h: number): View {
  const zoom = clamp(v.zoom, 1, maxZoom);
  const mx = (w / 2) * (1 - 1 / zoom);
  const my = (h / 2) * (1 - 1 / zoom);
  return { ...v, zoom, px: clamp(v.px, -mx, mx), py: clamp(v.py, -my, my) };
}

export function zoomView(
  v: View,
  factor: number,
  ox: number,
  oy: number,
  w: number,
  h: number,
): View {
  const zoom = clamp(v.zoom * factor, 1, maxZoom);
  return clampView(
    {
      ...v,
      zoom,
      px: v.px + ox / v.zoom - ox / zoom,
      py: v.py + oy / v.zoom - oy / zoom,
    },
    w,
    h,
  );
}

export type Direction = "front" | "left" | "back" | "right" | "high" | "low";

export function jumpView(
  name: Direction,
  v: View,
  start: number,
  heights: { min: number; max: number },
  range: TurnRange,
): View {
  const turns = {
    front: 0,
    left: Math.PI / 2,
    back: Math.PI,
    right: -Math.PI / 2,
  };
  if (name === "high") return { ...v, el: heights.max };
  if (name === "low") return { ...v, el: heights.min };
  return { ...v, az: clampTurn(start + turns[name], range) };
}

export interface Drag {
  x: number;
  y: number;
  axis: "x" | "y" | null;
}

export const startDrag = (): Drag => ({ x: 0, y: 0, axis: null });

export function lockDrag(drag: Drag, dx: number, dy: number) {
  const x = drag.x + dx;
  const y = drag.y + dy;
  const axis =
    drag.axis ??
    (Math.hypot(x, y) > 8 ? (Math.abs(x) >= Math.abs(y) ? "x" : "y") : null);
  return {
    drag: { x, y, axis },
    dx: axis === "y" ? dx * 0.25 : dx,
    dy: axis === "x" ? dy * 0.25 : dy,
  };
}

export interface Velocity {
  x: number;
  y: number;
}

export const trackVelocity = (
  v: Velocity,
  dx: number,
  dy: number,
  dt: number,
): Velocity => {
  const t = Math.max(1, dt);
  return { x: v.x * 0.8 + (dx / t) * 0.2, y: v.y * 0.8 + (dy / t) * 0.2 };
};

const flingFrom = 0.05;
const flingTo = 0.02;

export const flings = (v: Velocity) => Math.hypot(v.x, v.y) >= flingFrom;

export function flingStep(v: Velocity, dt: number) {
  const t = Math.min(48, Math.max(0, dt));
  const decay = Math.exp(-t / 325);
  const next = { x: v.x * decay, y: v.y * decay };
  return {
    v: next,
    dx: next.x * t,
    dy: next.y * t,
    done: Math.hypot(next.x, next.y) < flingTo,
  };
}

export function isWheelNotch(e: {
  deltaMode: number;
  deltaX: number;
  deltaY: number;
  wheelDeltaY?: number;
}) {
  if (e.deltaMode === 1) return true;
  if (e.deltaX !== 0 || Math.abs(e.deltaY) < 50) return false;
  if (typeof e.wheelDeltaY !== "number") return true;
  return e.wheelDeltaY !== 0 && Number.isInteger(e.wheelDeltaY / 120);
}
