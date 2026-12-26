import { stampFields } from "../forms/document";
import type { OutboxItem } from "../outbox/outbox";
import { decodeData } from "../outbox/serialize";
import { normalizeStation } from "../scout/config";
import { matchNumberOf } from "../scout/credit";
import { matchIdFor } from "../scout/entry";
import type { SavedEntry } from "../scout/local";
import {
  type RemoteEntry,
  type SavedRef,
  type ScheduledMatch,
  stationOf,
} from "../scout/schedule";

export const skipReasons = {
  missed_start: "Missed the start",
  no_view: "Could not see the robot",
  device_problem: "Device or app problem",
  on_break: "On a break",
} as const;

export type SkipReason = keyof typeof skipReasons;

export interface Skip {
  id: string;
  eventKey: string;
  matchKey: string;
  station: string;
  reason: SkipReason;
  authorUid: string;
  authorDisplayName: string;
}

export const skipPath = (id: string) => `scoutSkips/${id}`;

export function newSkip(input: {
  eventKey: string;
  tbaMatchKey: string | null;
  matchNumber: number;
  station: string;
  reason: SkipReason;
  uid: string;
  name: string;
}): Skip {
  const matchKey = matchIdFor(
    input.tbaMatchKey,
    input.eventKey,
    String(input.matchNumber),
  );
  return {
    id: `${matchKey}_${input.station}`,
    eventKey: input.eventKey,
    matchKey,
    station: input.station,
    reason: input.reason,
    authorUid: input.uid,
    authorDisplayName: input.name.slice(0, 128),
  };
}

export function skipDocument(skip: Skip, now: Date): Record<string, unknown> {
  return { ...skip, ...stampFields(now) };
}

export function parseSkip(data: Record<string, unknown>): Skip | null {
  const { id, eventKey, matchKey, station, reason } = data;
  if (
    typeof id !== "string" ||
    typeof eventKey !== "string" ||
    typeof matchKey !== "string" ||
    typeof station !== "string" ||
    normalizeStation(station) !== station ||
    typeof reason !== "string" ||
    !Object.hasOwn(skipReasons, reason)
  ) {
    return null;
  }
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    id,
    eventKey,
    matchKey,
    station,
    reason: reason as SkipReason,
    authorUid: str(data.authorUid),
    authorDisplayName: str(data.authorDisplayName),
  };
}

export function withUnsent(
  stored: readonly Skip[],
  outbox: readonly OutboxItem[],
  eventKey: string,
): Skip[] {
  const byId = new Map(stored.map((s) => [s.id, s]));
  for (const item of outbox) {
    const [collection, id] = item.path.split("/");
    if (collection !== "scoutSkips" || !id) continue;
    if (item.status !== "on-device" && item.status !== "sending") continue;
    if (item.kind === "delete") {
      byId.delete(id);
      continue;
    }
    const skip = parseSkip(decodeData(item.data) as Record<string, unknown>);
    if (skip?.eventKey === eventKey) byId.set(id, skip);
  }
  return [...byId.values()];
}

export function skipFor(
  skips: readonly Skip[],
  match: ScheduledMatch,
  station: string,
): Skip | undefined {
  const wanted = normalizeStation(station);
  const key = match.key.toLowerCase();
  return skips.find(
    (s) =>
      s.station === wanted &&
      (s.matchKey.toLowerCase() === key ||
        (match.compLevel === "qm" &&
          s.matchKey === matchIdFor(null, s.eventKey, `${match.matchNumber}`))),
  );
}

export const isPlayoffKey = (matchKey: string) =>
  /_(ef|qf|sf|f)\d/i.test(matchKey);

export function skipRefs(
  skips: readonly Skip[],
  schedule: ScheduledMatch[],
): SavedRef[] {
  return skips.map((s) => ({
    tbaMatchKey:
      schedule.find((m) => skipFor([s], m, s.station))?.key ?? s.matchKey,
    station: s.station,
    skipped: true,
  }));
}

export function canSkip(input: {
  slot: Skip;
  matchNumber: number;
  skippedHere: Skip | undefined;
  saved: readonly SavedEntry[];
  remote: readonly RemoteEntry[];
}): boolean {
  const { slot, matchNumber, skippedHere, saved, remote } = input;
  if (skippedHere && skippedHere.authorUid !== slot.authorUid) return false;
  const qual = !isPlayoffKey(slot.matchKey);
  const keys = [slot.matchKey.toLowerCase()];
  if (qual) keys.push(`${slot.eventKey}_qm${matchNumber}`);
  const holds = (
    tbaMatchKey: string | null,
    typed: unknown,
    stations: (string | undefined)[],
  ) =>
    stations.some((s) => normalizeStation(s ?? "") === slot.station) &&
    (tbaMatchKey
      ? keys.includes(tbaMatchKey.toLowerCase())
      : qual && matchNumberOf(String(typed ?? "")) === matchNumber);
  return !(
    saved.some(
      (e) =>
        (e.tbaMatchKey !== null ||
          e.matchRef.startsWith(`typed:${slot.eventKey}:`)) &&
        holds(e.tbaMatchKey, e.matchNumber, [e.station, e.meantStation]),
    ) ||
    remote.some((e) =>
      holds(e.tbaMatchKey, e.fieldValues.matchNumber, [
        stationOf(e.fieldValues),
        e.meantStation,
      ]),
    )
  );
}
