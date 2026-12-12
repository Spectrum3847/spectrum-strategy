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
  return qualMatches(schedule)
    .map((m) => m.matchNumber)
    .filter((n) => n >= next)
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
}): MissedList {
  const { station, schedule, saved } = input;
  if (normalizeStation(station) === null) return { rows: [], total: 0 };
  const have = savedNumbers(station, schedule, saved);
  const numbers = [
    ...new Set(
      qualMatches(schedule)
        .filter((m) => isPlayed(m) && !have.has(m.matchNumber))
        .map((m) => m.matchNumber),
    ),
  ].sort((a, b) => a - b);
  return {
    total: numbers.length,
    rows: numbers.slice(-missedShown).map((n) => ({
      matchNumber: n,
      team: teamForStation(schedule, n, station),
    })),
  };
}
