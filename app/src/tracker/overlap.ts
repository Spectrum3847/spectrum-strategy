import type { Phase, TrackerData } from "./data";
import { type Dense, dense, overlapOf } from "./heat";

export type OverlapPhase = Exclude<Phase, "match">;
export const overlapPhases: readonly OverlapPhase[] = [
  "auto",
  "teleop",
  "endgame",
];

export const crowdedShare = 0.75;

export function mapOf(
  data: TrackerData,
  team: number,
  phase: Phase,
): Dense | null {
  const grid = data.field.grid;
  return grid ? dense(data.teams.get(team)?.heat[phase], grid) : null;
}

export function pairOverlap(
  data: TrackerData,
  a: number,
  b: number,
  phase: Phase,
): number | null {
  const x = mapOf(data, a, phase);
  const y = mapOf(data, b, phase);
  return x && y ? overlapOf(x, y) : null;
}

const eventPairs = new WeakMap<TrackerData, Map<Phase, number[]>>();

export function allPairs(data: TrackerData, phase: Phase): number[] {
  let byPhase = eventPairs.get(data);
  if (!byPhase) {
    byPhase = new Map();
    eventPairs.set(data, byPhase);
  }
  const known = byPhase.get(phase);
  if (known) return known;
  const maps = [...data.teams.keys()].flatMap(
    (t) => mapOf(data, t, phase) ?? [],
  );
  const out: number[] = [];
  for (let i = 0; i < maps.length; i++) {
    for (let j = i + 1; j < maps.length; j++) {
      out.push(overlapOf(maps[i] as Dense, maps[j] as Dense));
    }
  }
  out.sort((a, b) => a - b);
  byPhase.set(phase, out);
  return out;
}

export function rankAmong(sorted: number[], value: number): number {
  if (sorted.length === 0) return 0;
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((sorted[mid] as number) < value) lo = mid + 1;
    else hi = mid;
  }
  return lo / sorted.length;
}

export type Place = "own zone" | "neutral zone" | "opponent zone";

export function sharedPlace(
  data: TrackerData,
  a: number,
  b: number,
  phase: Phase,
): Place | null {
  const grid = data.field.grid;
  const x = mapOf(data, a, phase);
  const y = mapOf(data, b, phase);
  if (!grid || !x || !y) return null;
  const sums = { own: 0, neutral: 0, opp: 0 };
  for (let i = 0; i < x.length; i++) {
    const shared = Math.min(x[i] ?? 0, y[i] ?? 0);
    const at = ((i % grid.cols) + 0.5) * grid.cell;
    const zone =
      at < data.field.lineX
        ? "own"
        : at > data.field.L - data.field.lineX
          ? "opp"
          : "neutral";
    sums[zone] += shared;
  }
  const [top, most] = (
    Object.entries(sums) as [keyof typeof sums, number][]
  ).sort((p, q) => q[1] - p[1])[0] ?? ["neutral", 0];
  if (most === 0) return null;
  return top === "own"
    ? "own zone"
    : top === "opp"
      ? "opponent zone"
      : "neutral zone";
}

export interface PairOverlap {
  a: number;
  b: number;
  overlap: number;
  rank: number;
  crowded: boolean;
  place: Place | null;
}

export function alliancePairs(
  data: TrackerData,
  teams: number[],
  phase: Phase,
): PairOverlap[] {
  const sorted = allPairs(data, phase);
  const out: PairOverlap[] = [];
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      const a = teams[i] as number;
      const b = teams[j] as number;
      const overlap = pairOverlap(data, a, b, phase);
      if (overlap === null) continue;
      const rank = rankAmong(sorted, overlap);
      out.push({
        a,
        b,
        overlap,
        rank,
        crowded: rank >= crowdedShare,
        place: sharedPlace(data, a, b, phase),
      });
    }
  }
  return out.sort((p, q) => q.overlap - p.overlap);
}
