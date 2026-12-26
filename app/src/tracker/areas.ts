import type { TrackerData } from "./data";
import { alliancePairs, type PairOverlap } from "./overlap";

export const oftenNear = 3;

export interface OftenNear {
  team: number;
  matches: number;
  of: number | null;
}

export interface AreaFacts {
  pair: PairOverlap | null;
  missing: number[];
  often: OftenNear[];
}

export function areaFacts(
  data: TrackerData,
  ours: number[],
  theirs: number[],
): AreaFacts {
  return {
    pair: alliancePairs(data, ours, "teleop")[0] ?? null,
    missing: ours.filter((team) => !data.teams.has(team)),
    often: theirs.flatMap((team) => {
      const info = data.teams.get(team);
      return info && info.nearOpp.length >= oftenNear
        ? [{ team, matches: info.nearOpp.length, of: info.matches }]
        : [];
    }),
  };
}
