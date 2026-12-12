import type { Field, Path, Point, Zone } from "./data";

export type Alliance = "red" | "blue";

export const maxGapSeconds = 1;

export function toView(p: Point, alliance: Alliance, field: Field): Point {
  return alliance === "red" ? [p[0], field.W - p[1]] : [field.L - p[0], p[1]];
}

export const fieldToView = (p: Point, field: Field): Point => [
  field.L - p[0],
  p[1],
];

export function posAt(path: Path, s: number, dt: number): Point | null {
  if (path.length === 0) return null;
  const i = Math.max(0, Math.min(path.length - 1, s / dt));
  let a = Math.floor(i);
  let b = Math.ceil(i);
  while (a >= 0 && !path[a]) a--;
  while (b < path.length && !path[b]) b++;
  const from = path[a];
  const to = path[b];
  if (!from || !to) return null;
  if (a === b) return from;
  if ((b - a) * dt > maxGapSeconds + 1e-9) return null;
  const f = (i - a) / (b - a);
  return [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f];
}

export function lastSeen(path: Path, s: number, dt: number): Point | null {
  for (let i = Math.min(path.length - 1, Math.floor(s / dt)); i >= 0; i--) {
    const p = path[i];
    if (p) return p;
  }
  return path.find((p) => p !== null) ?? null;
}

export function pathLines(
  path: Path,
  alliance: Alliance,
  field: Field,
  dt: number,
  upto = Number.POSITIVE_INFINITY,
): Point[][] {
  const lines: Point[][] = [];
  let line: Point[] = [];
  let gap = 0;
  path.forEach((p, i) => {
    if (i * dt > upto + 1e-9) return;
    if (!p) {
      gap++;
      return;
    }
    if ((gap + 1) * dt > maxGapSeconds + 1e-9 && line.length > 0) {
      lines.push(line);
      line = [];
    }
    gap = 0;
    line.push(toView(p, alliance, field));
  });
  if (line.length > 0) lines.push(line);
  return lines;
}

export function unseenShare(path: Path): number {
  return path.length === 0
    ? 1
    : path.filter((p) => p === null).length / path.length;
}

export const poorShare = 0.4;

export function zoneAt(p: Point, field: Field): string {
  const y = p[0] < field.L / 2 ? field.W - p[1] : p[1];
  const hit = field.zones.find(
    (z: Zone) => (z.lo === null || y >= z.lo) && (z.hi === null || y < z.hi),
  );
  return hit?.name ?? "";
}
