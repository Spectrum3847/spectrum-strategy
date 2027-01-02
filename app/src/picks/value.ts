import type { TeamFacts } from "./facts";

export type Slot = "first" | "second";

interface Weights {
  auto: number;
  teleop: number;
  endgame: number;
}

interface SeasonWeights {
  first: Weights;
  second: Weights;
  note: string;
}

export const minMatches = 3;

const allSeasons: SeasonWeights = {
  first: { auto: 1, teleop: 1, endgame: 0.5 },
  second: { auto: 0.5, teleop: 1, endgame: 0.25 },
  note: "These weights come from every past season together.",
};

const bySeason: Record<number, SeasonWeights> = {
  2026: {
    first: { auto: 0.9, teleop: 1, endgame: 0.6 },
    second: { auto: 0, teleop: 1, endgame: 0 },
    note: "In 2026 a second pick's auto and endgame did not show in playoff results, so only its teleop counts.",
  },
};

export const weightsFor = (season: number | null): SeasonWeights =>
  (season === null ? undefined : bySeason[season]) ?? allSeasons;

export function slotValue(
  f: TeamFacts | undefined,
  slot: Slot,
  season: number | null,
): number | null {
  const points = f?.points;
  if (!f || !points || (f.played ?? f.matches ?? 0) < minMatches) return null;
  const w = weightsFor(season)[slot];
  return (
    w.auto * points.auto + w.teleop * points.teleop + w.endgame * points.endgame
  );
}

export function stepOf(
  facts: Map<number, TeamFacts>,
  slot: Slot,
  season: number | null,
): number {
  const values = [...facts.values()]
    .map((f) => slotValue(f, slot, season))
    .filter((v): v is number => v !== null);
  if (values.length < 4) return 1;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance) || 1;
}
