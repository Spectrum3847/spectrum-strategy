import type { Field, Grid, Sparse } from "./data";
import { type Alliance, toView } from "./frame";

export type Dense = Float32Array;

export function dense(cells: Sparse | undefined, grid: Grid): Dense | null {
  if (!cells) return null;
  const out = new Float32Array(grid.rows * grid.cols);
  let sum = 0;
  for (const [i, v] of cells) {
    if (i >= out.length) continue;
    out[i] = v;
    sum += v;
  }
  if (sum === 0) return null;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] ?? 0) / sum;
  return out;
}

export const heatLevels = 5;
const faintest = 0.04;
const curve = 0.7;

export function levelsOf(
  values: ArrayLike<number>,
  max = Math.max(0, ...Array.from(values)),
): Map<number, number[]> {
  const byLevel = new Map<number, number[]>();
  if (max <= 0) return byLevel;
  for (let i = 0; i < values.length; i++) {
    const share = (values[i] ?? 0) / max;
    if (share < faintest) continue;
    const level = Math.max(1, Math.ceil(share ** curve * heatLevels - 1e-9));
    const cells = byLevel.get(level);
    if (cells) cells.push(i);
    else byLevel.set(level, [i]);
  }
  return byLevel;
}

export function cellRect(
  index: number,
  grid: Grid,
  field: Field,
  view: Alliance,
): { x: number; y: number; size: number } {
  const x = (index % grid.cols) * grid.cell;
  const y = Math.floor(index / grid.cols) * grid.cell;
  const [x0, y0] = toView([x, y], view, field);
  const [x1, y1] = toView([x + grid.cell, y + grid.cell], view, field);
  return { x: Math.min(x0, x1), y: Math.min(y0, y1), size: grid.cell };
}

export function squaresPath(
  cells: number[],
  grid: Grid,
  field: Field,
  view: Alliance,
): string {
  return cells
    .map((i) => {
      const r = cellRect(i, grid, field, view);
      return `M${r.x.toFixed(2)} ${r.y.toFixed(2)}h${r.size}v${r.size}h${-r.size}z`;
    })
    .join("");
}

export function against(
  map: Dense,
  average: Dense,
): { more: Dense; less: Dense; max: number } {
  const more = new Float32Array(map.length);
  const less = new Float32Array(map.length);
  let max = 0;
  for (let i = 0; i < map.length; i++) {
    const d = (map[i] ?? 0) - (average[i] ?? 0);
    if (d > 0) more[i] = d;
    else less[i] = -d;
    max = Math.max(max, Math.abs(d));
  }
  return { more, less, max };
}

export function overlapOf(a: Dense, b: Dense): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.min(a[i] ?? 0, b[i] ?? 0);
  return sum;
}

export function sharedMap(maps: Dense[]): Dense {
  const out = new Float32Array(maps[0]?.length ?? 0);
  for (let i = 0; i < maps.length; i++) {
    for (let j = i + 1; j < maps.length; j++) {
      const a = maps[i] as Dense;
      const b = maps[j] as Dense;
      for (let k = 0; k < out.length; k++) {
        out[k] = (out[k] ?? 0) + Math.min(a[k] ?? 0, b[k] ?? 0);
      }
    }
  }
  return out;
}
