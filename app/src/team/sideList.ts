import { type FilterResults, filterDefs } from "../teams/filters";
import type { TeamRow } from "../teams/rows";
import { defaultSort, sortRows } from "../teams/sort";
import { formatStat } from "./format";

export interface SideItem {
  team: number;
  place: number;
  flags: string[];
  headline: string;
}

export const maxFlags = 2;

const flagDefs = filterDefs.filter((d) => d.group !== "trust");

export const flagsOf = (results: FilterResults, team: number): string[] =>
  flagDefs.filter((d) => results.passing[d.id].has(team)).map((d) => d.label);

export const headlineOf = (r: TeamRow): string =>
  r.total !== null
    ? formatStat(r.total)
    : r.epa !== null
      ? formatStat(r.epa)
      : r.rank !== null
        ? `Rank ${r.rank}`
        : "";

export function sideItems(rows: TeamRow[], results: FilterResults): SideItem[] {
  return sortRows(rows, defaultSort).map((r, i) => ({
    team: r.team,
    place: i + 1,
    flags: flagsOf(results, r.team),
    headline: headlineOf(r),
  }));
}
