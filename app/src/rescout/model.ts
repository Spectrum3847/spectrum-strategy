import { Timestamp } from "firebase/firestore";
import type { Correction, CorrectionAuthor } from "../data/corrections";
import { parseMatchKey } from "../data/matchKey";
import { str } from "../data/raw";
import { stampMs } from "../data/stamp";
import { normalizeStation } from "../scout/config";
import type { ScoutShifts } from "../scout/credit";
import { movedEntry, scheduledTeam } from "../scout/review";
import {
  type RemoteEntry,
  type ScheduledMatch,
  stationOf,
} from "../scout/schedule";

export type RescoutReason = "missed" | "wrong-robot" | "redo";
export type RescoutStatus = "open" | "cancelled";

const reasons: readonly string[] = ["missed", "wrong-robot", "redo"];

export interface RescoutRequest {
  id: string;
  eventKey: string;
  matchKey: string;
  station: string;
  teamNumber: number;
  reason: RescoutReason;
  scoutUid?: string;
  scoutName?: string;
  replaceEntryId?: string;
  status: RescoutStatus;
  authorUid: string;
  authorDisplayName: string;
  createdAt: string;
  updatedMs: number;
}

export const rescoutPath = (id: string) => `rescoutRequests/${id}`;

export const rescoutId = (matchKey: string, station: string) =>
  `${matchKey.toLowerCase()}_${station}`;

export interface Ask {
  eventKey: string;
  matchKey: string;
  station: string;
  teamNumber: number;
  reason: RescoutReason;
  scoutUid?: string | undefined;
  scoutName?: string | undefined;
  replaceEntryId?: string | undefined;
}

export function newRequest(
  ask: Ask,
  prev: RescoutRequest | null,
  author: CorrectionAuthor,
  nowMs: number,
): RescoutRequest {
  const matchKey = ask.matchKey.toLowerCase();
  const station = normalizeStation(ask.station) ?? ask.station;
  const scoutUid = ask.scoutUid?.slice(0, 128);
  const scoutName = ask.scoutName?.trim().slice(0, 128);
  return {
    id: rescoutId(matchKey, station),
    eventKey: ask.eventKey,
    matchKey,
    station,
    teamNumber: ask.teamNumber,
    reason: ask.reason,
    ...(scoutUid ? { scoutUid } : {}),
    ...(scoutName ? { scoutName } : {}),
    ...(ask.reason === "redo" && ask.replaceEntryId
      ? { replaceEntryId: ask.replaceEntryId }
      : {}),
    status: "open",
    authorUid: prev?.authorUid ?? author.uid,
    authorDisplayName:
      prev?.authorDisplayName ?? author.displayName.slice(0, 128),
    createdAt: prev?.createdAt || new Date(nowMs).toISOString(),
    updatedMs: Math.max(nowMs, prev?.updatedMs ?? 0),
  };
}

export const cancelled = (
  r: RescoutRequest,
  nowMs: number,
): RescoutRequest => ({
  ...r,
  status: "cancelled",
  updatedMs: Math.max(nowMs, r.updatedMs),
});

export function requestDoc(r: RescoutRequest): Record<string, unknown> {
  const { updatedMs, ...rest } = r;
  return {
    ...rest,
    updatedAt: new Date(updatedMs).toISOString(),
    updatedAtTs: Timestamp.fromMillis(updatedMs),
  };
}

export function parseRequest(
  id: string,
  data: Record<string, unknown>,
): RescoutRequest | null {
  const station = normalizeStation(str(data.station));
  const matchKey = str(data.matchKey);
  const reason = str(data.reason);
  const team = data.teamNumber;
  if (!station || !matchKey || !reasons.includes(reason)) return null;
  if (typeof team !== "number") return null;
  return {
    id,
    eventKey: str(data.eventKey),
    matchKey,
    station,
    teamNumber: team,
    reason: reason as RescoutReason,
    ...(str(data.scoutUid) && { scoutUid: str(data.scoutUid) }),
    ...(str(data.scoutName) && { scoutName: str(data.scoutName) }),
    ...(str(data.replaceEntryId) && {
      replaceEntryId: str(data.replaceEntryId),
    }),
    status: data.status === "cancelled" ? "cancelled" : "open",
    authorUid: str(data.authorUid),
    authorDisplayName: str(data.authorDisplayName),
    createdAt: str(data.createdAt),
    updatedMs: stampMs(data),
  };
}

const isAt = (e: RemoteEntry, matchKey: string, station: string) =>
  e.tbaMatchKey?.toLowerCase() === matchKey &&
  normalizeStation(stationOf(e.fieldValues)) === station;

export function isDone(
  request: RescoutRequest,
  entries: RemoteEntry[],
  corrections: Correction[] = [],
): boolean {
  const byId = new Map(corrections.map((c) => [c.id, c]));
  const asked = Date.parse(request.createdAt);
  return entries.some((raw) => {
    const correction = byId.get(raw.id);
    if (raw.id === request.replaceEntryId || correction?.setAside === true) {
      return false;
    }
    const e = movedEntry(raw, correction);
    if (!isAt(e, request.matchKey, request.station)) return false;
    if (request.reason !== "redo") return true;
    return (
      e.rescoutOf === request.id ||
      (request.replaceEntryId !== undefined &&
        e.replacesEntryId === request.replaceEntryId) ||
      Date.parse(e.createdAt || e.updatedAt || "") > asked
    );
  });
}

export const isOpen = (
  request: RescoutRequest,
  entries: RemoteEntry[],
  corrections: Correction[] = [],
) => request.status === "open" && !isDone(request, entries, corrections);

export interface WrongRobotEntry extends RemoteEntry {
  scoutName: string;
  scouterUid?: string;
  scoutedByName?: string;
}

export function askedScout(entry: {
  id: string;
  scoutName: string;
  scouterUid?: string;
  scoutedByName?: string;
}): { scoutUid?: string; scoutName?: string } {
  if (entry.id.startsWith("scan-") && !entry.scoutedByName?.trim()) return {};
  return {
    ...(entry.scouterUid && { scoutUid: entry.scouterUid }),
    ...(entry.scoutName && { scoutName: entry.scoutName }),
  };
}

export function wrongRobotRequests(input: {
  eventKey: string;
  entries: WrongRobotEntry[];
  corrections: Correction[];
  requests: RescoutRequest[];
  schedule: ScheduledMatch[];
  author: CorrectionAuthor;
  nowMs: number;
}): RescoutRequest[] {
  const aside = new Set(
    input.corrections.filter((c) => c.setAside === true).map((c) => c.id),
  );
  const byId = new Map(input.corrections.map((c) => [c.id, c]));
  const counting = input.entries
    .filter((e) => !aside.has(e.id))
    .map((e) => movedEntry(e, byId.get(e.id)));
  const asked = new Set(input.requests.map((r) => r.id));
  const out: RescoutRequest[] = [];
  for (const entry of counting) {
    const station = normalizeStation(entry.meantStation ?? "");
    const matchKey = entry.tbaMatchKey?.toLowerCase();
    if (!station || !matchKey) continue;
    const id = rescoutId(matchKey, station);
    if (asked.has(id)) continue;
    if (counting.some((e) => isAt(e, matchKey, station))) continue;
    const teamNumber = scheduledTeam(input.schedule, matchKey, station);
    if (teamNumber === null) continue;
    asked.add(id);
    out.push(
      newRequest(
        {
          eventKey: input.eventKey,
          matchKey,
          station,
          teamNumber,
          reason: "wrong-robot",
          ...askedScout(entry),
        },
        null,
        input.author,
        input.nowMs,
      ),
    );
  }
  return out;
}

export function qualNumber(matchKey: string): number | null {
  const ref = parseMatchKey(matchKey);
  return ref?.level === "qm" ? ref.number : null;
}

export function freeText(
  shifts: ScoutShifts | null,
  uid: string,
  match: number | null,
): string | null {
  if (!shifts || uid === "" || match === null) return null;
  const blocks = shifts.rotations
    .filter((r) => r.uid === uid)
    .flatMap((r) => r.blocks);
  let end: number | null = null;
  for (const b of [...blocks].sort((a, c) => a.startMatch - c.startMatch)) {
    const from: number = end === null ? match : end + 1;
    if (b.startMatch <= from && b.endMatch >= from) end = b.endMatch;
  }
  if (end !== null) return `You are free after your shift ends at Q${end}.`;
  const next = Math.min(
    ...blocks.map((b) => b.startMatch).filter((n) => n > match),
  );
  return Number.isFinite(next)
    ? `You are free before your next shift at Q${next}.`
    : null;
}
