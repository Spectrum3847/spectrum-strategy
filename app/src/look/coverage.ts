import { TAU } from "./viewMath";

export const slices = 24;

export const laps = [
  { name: "low", label: "low", max: 24 },
  { name: "middle", label: "middle", max: 38 },
  { name: "high", label: "high", max: 91 },
] as const;

const sides = [
  "front",
  "front left",
  "left",
  "back left",
  "back",
  "back right",
  "right",
  "front right",
] as const;

export const gapWarnDeg = 45;

export interface Gap {
  deg: number;
  side: (typeof sides)[number] | "all round";
}

export interface Coverage {
  rings: boolean[][];
  seenDeg: number;
  gaps: Gap[];
}

const sliceOf = (az: number, front: number) =>
  Math.floor((((((az - front) % TAU) + TAU) % TAU) / TAU) * slices + 1e-9) %
  slices;

export function lookCoverage(
  photos: readonly { az: number; el: number }[],
): Coverage | null {
  const first = photos[0];
  if (!first) return null;
  const rings = laps.map(() => new Array<boolean>(slices).fill(false));
  const turn = new Array<boolean>(slices).fill(false);
  for (const p of photos) {
    const k = sliceOf(p.az, first.az);
    const deg = (p.el * 180) / Math.PI;
    const lap = laps.findIndex((l) => deg < l.max);
    const ring = rings[lap < 0 ? laps.length - 1 : lap];
    if (ring) ring[k] = true;
    turn[k] = true;
  }
  const gaps = gapsOf(turn);
  return { rings, seenDeg: 360 - (gaps[0]?.deg ?? 0), gaps };
}

function gapsOf(turn: boolean[]): Gap[] {
  const start = turn.indexOf(true);
  if (start < 0) return [{ deg: 360, side: "all round" }];
  const out: Gap[] = [];
  let run = 0;
  let from = 0;
  for (let j = 1; j <= slices; j++) {
    const k = (start + j) % slices;
    if (!turn[k]) {
      if (run === 0) from = k;
      run++;
    } else if (run > 0) {
      const mid = (((from + run / 2) * 360) / slices) % 360;
      out.push({
        deg: (run * 360) / slices,
        side: sides[Math.round(mid / 45) % sides.length] ?? "front",
      });
      run = 0;
    }
  }
  return out.sort((a, b) => b.deg - a.deg);
}

export const turnText = (deg: number) =>
  deg >= 350 ? "all the way round" : `${Math.round(deg)} degrees round`;

export function gapText(c: Coverage | null): string | null {
  const g = c?.gaps[0];
  if (!g || g.deg < gapWarnDeg) return null;
  return g.side === "all round"
    ? "No photos round the robot"
    : `No photos from the ${g.side} (a ${Math.round(g.deg)} degree gap)`;
}

export function thinLaps(c: Coverage | null): string[] {
  if (!c) return [];
  return laps
    .filter((_, i) => (c.rings[i] ?? []).filter(Boolean).length < slices / 4)
    .map((l) => l.label);
}

export function thinText(c: Coverage | null): string | null {
  const thin = thinLaps(c);
  if (thin.length === 0) return null;
  const words = thin.map((l) =>
    l === "high" ? "from above" : `at ${l} height`,
  );
  return `Few photos ${words.join(" or ")}`;
}
