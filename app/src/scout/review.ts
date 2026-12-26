import type { Correction } from "../data/corrections";
import { matchLabel, parseMatchKey } from "../data/matchKey";
import { allianceFromStation, normalizeStation, type Values } from "./config";
import { type RemoteEntry, type ScheduledMatch, stationOf } from "./schedule";

export interface ReviewEntry {
  id: string;
  tbaMatchKey: string | null;
  teamNumber: number;
  fieldValues: Values;
  updatedAt: string;
  scoutName: string;
  authorUid?: string;
  meantStation?: string;
  replacesEntryId?: string;
  createdAt?: string;
  scouterUid?: string;
  rawStation?: string;
  rawMatchKey?: string | null;
}

export interface Copy {
  entry: ReviewEntry;
  checked: boolean;
  wrongTeam: boolean;
}

export interface ReviewProblem {
  slot: string;
  matchKey: string;
  matchLabel: string;
  station: string;
  expectedTeam: number | null;
  copies: Copy[];
  twoCopies: boolean;
  newestMs: number;
}

export interface ReviewState {
  problems: ReviewProblem[];
  setAside: ReviewEntry[];
  checked: Array<{ entry: ReviewEntry; team: number }>;
  moved: ReviewEntry[];
}

const savedMs = (entry: ReviewEntry) => {
  const ms = Date.parse(entry.updatedAt);
  return Number.isNaN(ms) ? 0 : ms;
};

const newestFirst = (a: ReviewEntry, b: ReviewEntry) => savedMs(b) - savedMs(a);

function atStation(values: Values, station: string): Values {
  if (String(values.robot ?? "").trim() === "") {
    for (const [code, value] of Object.entries(values)) {
      if (
        typeof value === "object" &&
        value !== null &&
        "robotPosition" in value
      ) {
        return { ...values, [code]: { ...value, robotPosition: station } };
      }
    }
  }
  return { ...values, robot: station };
}

function inMatch(values: Values, matchKey: string): Values {
  const ref = parseMatchKey(matchKey);
  const typed = values.matchNumber;
  if (ref?.level !== "qm" || typed === undefined) return values;
  return {
    ...values,
    matchNumber: typeof typed === "string" ? String(ref.number) : ref.number,
  };
}

export interface Move {
  station?: string;
  matchKey?: string;
}

export function movedEntry<
  T extends {
    tbaMatchKey?: string | null;
    fieldValues?: Values;
    rawValues?: Values;
    alliance?: string;
  },
>(
  entry: T,
  move: Move | null | undefined,
): T & { rawStation?: string; rawMatchKey?: string | null } {
  const station = move?.station;
  const matchKey = move?.matchKey;
  if (station === undefined && matchKey === undefined) return entry;
  const place = (values: Values) => {
    const at = station === undefined ? values : atStation(values, station);
    return matchKey === undefined ? at : inMatch(at, matchKey);
  };
  const alliance = station && allianceFromStation(station);
  return {
    ...entry,
    rawStation: normalizeStation(stationOf(entry.fieldValues ?? {})) ?? "",
    rawMatchKey: entry.tbaMatchKey ?? null,
    ...(matchKey !== undefined && { tbaMatchKey: matchKey }),
    fieldValues: place(entry.fieldValues ?? {}),
    ...(entry.rawValues && { rawValues: place(entry.rawValues) }),
    ...(alliance && entry.alliance !== undefined && { alliance }),
  };
}

export function slotOf(entry: {
  tbaMatchKey: string | null;
  teamNumber: number;
  fieldValues: Values;
}): string | null {
  if (entry.tbaMatchKey === null) return null;
  const station = normalizeStation(stationOf(entry.fieldValues));
  return `${entry.tbaMatchKey.toLowerCase()}|${station ?? `team${entry.teamNumber}`}`;
}

export function scheduledTeam(
  schedule: ScheduledMatch[],
  matchKey: string,
  station: string,
): number | null {
  const wanted = normalizeStation(station);
  if (wanted === null) return null;
  const match = schedule.find(
    (m) => m.key.toLowerCase() === matchKey.toLowerCase(),
  );
  if (!match) return null;
  const teams = wanted.startsWith("R") ? match.red : match.blue;
  return teams[Number(wanted[1]) - 1] ?? null;
}

type Placed = {
  id?: string;
  tbaMatchKey?: string | null;
  teamNumber: number;
  fieldValues?: Values;
  meantStation?: string;
  replacesEntryId?: string;
};

const placedSlot = (e: Placed) =>
  slotOf({
    tbaMatchKey: e.tbaMatchKey ?? null,
    teamNumber: e.teamNumber,
    fieldValues: e.fieldValues ?? {},
  });

export function replaced(entries: Placed[]): Set<string> {
  const byId = new Map(entries.flatMap((e) => (e.id ? [[e.id, e]] : [])));
  const out = new Set<string>();
  for (const e of entries) {
    const old = e.replacesEntryId ? byId.get(e.replacesEntryId) : undefined;
    if (old?.id && old.id !== e.id && placedSlot(old) === placedSlot(e)) {
      out.add(old.id);
    }
  }
  return out;
}

export function superseded(entries: Placed[]): Set<string> {
  const out = replaced(entries);
  const slotted = entries.flatMap((e) => {
    if (e.id === undefined || out.has(e.id)) return [];
    const slot = placedSlot(e);
    return slot === null
      ? []
      : [{ id: e.id, slot, switched: !!e.meantStation }];
  });
  const own = new Set(slotted.filter((e) => !e.switched).map((e) => e.slot));
  for (const e of slotted) {
    if (e.switched && own.has(e.slot)) out.add(e.id);
  }
  return out;
}

export function reviewState(
  entries: ReviewEntry[],
  corrections: Correction[],
  schedule: ScheduledMatch[],
): ReviewState {
  const byId = new Map(corrections.map((c) => [c.id, c]));
  const setAside: ReviewEntry[] = [];
  const moved: ReviewEntry[] = [];
  const placed = entries.map((e) => movedEntry(e, byId.get(e.id)));
  const slots = new Map<string, ReviewEntry[]>();
  const skipped = superseded(
    placed.filter((e) => byId.get(e.id)?.setAside !== true),
  );
  for (const entry of placed) {
    if (byId.get(entry.id)?.setAside === true) {
      setAside.push(entry);
      continue;
    }
    const correction = byId.get(entry.id);
    if (correction?.station ?? correction?.matchKey) moved.push(entry);
    if (skipped.has(entry.id)) continue;
    const slot = slotOf(entry);
    if (slot === null) continue;
    slots.set(slot, [...(slots.get(slot) ?? []), entry]);
  }
  const checked = [...slots.values()]
    .flat()
    .sort(newestFirst)
    .flatMap((entry) => {
      const team = byId.get(entry.id)?.teamNumber;
      return team === undefined || entry.rawStation !== undefined
        ? []
        : [{ entry, team }];
    });
  const problems: ReviewProblem[] = [];
  for (const [slot, group] of slots) {
    const sorted = [...group].sort(newestFirst);
    const first = sorted[0];
    if (!first || first.tbaMatchKey === null) continue;
    const station = normalizeStation(stationOf(first.fieldValues)) ?? "";
    const expectedTeam = scheduledTeam(schedule, first.tbaMatchKey, station);
    const copies = sorted.map((entry): Copy => {
      const checked = byId.get(entry.id)?.teamNumber !== undefined;
      return {
        entry,
        checked,
        wrongTeam:
          !checked &&
          expectedTeam !== null &&
          entry.teamNumber !== expectedTeam,
      };
    });
    const twoCopies = copies.length > 1;
    if (!twoCopies && !copies.some((c) => c.wrongTeam)) continue;
    problems.push({
      slot,
      matchKey: first.tbaMatchKey,
      matchLabel: matchLabel(first.tbaMatchKey),
      station,
      expectedTeam,
      copies,
      twoCopies,
      newestMs: savedMs(first),
    });
  }
  problems.sort((a, b) => b.newestMs - a.newestMs);
  return {
    problems,
    setAside: setAside.sort(newestFirst),
    checked,
    moved: moved.sort(newestFirst),
  };
}

export function flaggedCount(problems: ReviewProblem[]): number {
  const ids = new Set<string>();
  for (const p of problems) {
    for (const c of p.copies) {
      if (p.twoCopies || c.wrongTeam) ids.add(c.entry.id);
    }
  }
  return ids.size;
}

export function otherScoutsCopy(
  remote: RemoteEntry[],
  matchKey: string | null,
  station: string,
  self: { uid: string | null; entryId: string | null },
): { scoutName: string } | null {
  const wanted = normalizeStation(station);
  if (matchKey === null || wanted === null) return null;
  const found = remote.find(
    (e) =>
      e.tbaMatchKey?.toLowerCase() === matchKey.toLowerCase() &&
      normalizeStation(stationOf(e.fieldValues)) === wanted &&
      e.id !== self.entryId &&
      !(self.uid !== null && e.authorUid === self.uid),
  );
  return found ? { scoutName: found.scoutName ?? "" } : null;
}
