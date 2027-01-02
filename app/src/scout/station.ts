import { type Skip, type SkipReason, skipFor } from "../data/skips";
import { isPlayed } from "../now/matches";
import { normalizeStation } from "./config";
import { type ScoutShifts, scheduledScout } from "./credit";
import {
  nextMatchNumberFor,
  qualMatches,
  type SavedRef,
  type ScheduledMatch,
  teamForStation,
} from "./schedule";

export const upcomingCount = 5;
export const missedShown = 8;

export interface UpcomingRow {
  matchNumber: number;
  team: number | null;
  scout: string | null;
}

export interface MissedRow {
  matchNumber: number;
  team: number | null;
  skipped?: SkipReason;
}

export interface MissedList {
  rows: MissedRow[];
  total: number;
}

function savedNumbers(
  station: string,
  schedule: ScheduledMatch[],
  saved: SavedRef[],
): Set<number> {
  const wanted = normalizeStation(station);
  if (wanted === null) return new Set();
  const numberByKey = new Map(
    qualMatches(schedule).map((m) => [m.key.toLowerCase(), m.matchNumber]),
  );
  const numbers = new Set<number>();
  for (const entry of saved) {
    const n = numberByKey.get(entry.tbaMatchKey?.toLowerCase() ?? "");
    if (n !== undefined && normalizeStation(entry.station) === wanted) {
      numbers.add(n);
    }
  }
  return numbers;
}

export function comingUp(input: {
  station: string;
  schedule: ScheduledMatch[];
  saved: SavedRef[];
  shifts: ScoutShifts | null;
}): UpcomingRow[] {
  const { station, schedule, saved, shifts } = input;
  const next = nextMatchNumberFor(station, schedule, saved);
  if (next === null) return [];
  const skipped = savedNumbers(
    station,
    schedule,
    saved.filter((e) => e.skipped),
  );
  return qualMatches(schedule)
    .map((m) => m.matchNumber)
    .filter((n) => n >= next && !skipped.has(n))
    .sort((a, b) => a - b)
    .slice(0, upcomingCount)
    .map((n) => ({
      matchNumber: n,
      team: teamForStation(schedule, n, station),
      scout: shifts ? (scheduledScout(shifts, station, n)?.name ?? null) : null,
    }));
}

export function missedAt(input: {
  station: string;
  schedule: ScheduledMatch[];
  saved: SavedRef[];
  skips?: readonly Skip[];
}): MissedList {
  const { station, schedule, saved, skips = [] } = input;
  if (normalizeStation(station) === null) return { rows: [], total: 0 };
  const have = savedNumbers(station, schedule, saved);
  const reasons = new Map<number, SkipReason | undefined>();
  for (const m of qualMatches(schedule)) {
    if (have.has(m.matchNumber)) continue;
    const skip = skipFor(skips, m, station);
    if (skip || isPlayed(m)) reasons.set(m.matchNumber, skip?.reason);
  }
  const numbers = [...reasons.keys()].sort((a, b) => a - b);
  return {
    total: numbers.length,
    rows: numbers.slice(-missedShown).map((n) => {
      const skipped = reasons.get(n);
      return {
        matchNumber: n,
        team: teamForStation(schedule, n, station),
        ...(skipped && { skipped }),
      };
    }),
  };
}
