import type { EventEntry } from "../data/parse";
import type { ScoutConfig } from "../scout/config";
import { formatStat } from "../team/format";
import {
  computeStats,
  entryMatchKey,
  matchScores,
  type PhaseMatch,
  type Reliability,
} from "../team/stats";
import type { TeamRow } from "../teams/rows";

export interface OurSoFar {
  matches: number;
  typical: number | null;
  best: number | null;
  reliability: Reliability | null;
  bars: PhaseMatch[];
}

export function ourSoFar(
  config: ScoutConfig,
  entries: EventEntry[],
  team: number,
): OurSoFar {
  const inputs = entries
    .filter((e) => e.teamNumber === team)
    .map((e) => ({
      id: e.id,
      matchKey: entryMatchKey(e),
      fieldValues: e.fieldValues,
    }));
  const stats = computeStats(config, inputs);
  return {
    matches: stats.matches,
    typical: stats.total?.typical ?? null,
    best: stats.total?.max ?? null,
    reliability: stats.reliability.of > 0 ? stats.reliability : null,
    bars: matchScores(config, inputs),
  };
}

export const snapshotSize = 5;

export function topScouted(rows: TeamRow[], size = snapshotSize): TeamRow[] {
  return rows
    .filter((r) => r.total !== null)
    .sort((a, b) => (b.total ?? 0) - (a.total ?? 0) || a.team - b.team)
    .slice(0, size);
}

export const points = (n: number | null) => (n === null ? "--" : formatStat(n));
