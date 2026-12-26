import { Timestamp } from "firebase/firestore";
import type { Values } from "../scout/config";
import { isRecord, str } from "./raw";
import { stampMs } from "./stamp";

export const maxCorrectedFields = 100;
export const maxCorrectionNote = 500;
export const maxCorrectedText = 4096;
export const maxHistory = 200;
export const maxTeamNumber = 99999;
export const maxHistoryText = 200;
export const maxMatchKey = 32;
const stationPattern = /^[RB][123]$/;

export type HistoryHow = "table" | "form" | "undo" | "review";
type Scalar = string | number | boolean;

export type RecordKind = "pit" | "prescout" | "trex";
export type CorrectionKind = "match" | RecordKind;

const recordKinds: readonly string[] = ["pit", "prescout", "trex"];

export const correctionId = (kind: CorrectionKind, id: string) =>
  kind === "match" ? id : `${kind}_${id}`;

export interface HistoryEntry {
  at: number;
  by: string;
  uid: string;
  how: HistoryHow;
  field: string;
  from: Scalar;
  to: Scalar;
}

export interface Correction {
  id: string;
  kind: CorrectionKind;
  eventKey: string;
  fields: Values;
  note: string;
  setAside?: boolean;
  teamNumber?: number;
  station?: string;
  matchKey?: string;
  authorUid: string;
  authorDisplayName: string;
  history: HistoryEntry[];
  updatedMs: number;
}

export interface Review {
  setAside?: boolean;
  teamNumber?: number | null;
  station?: string | null;
  matchKey?: string | null;
}

export interface CorrectionAuthor {
  uid: string;
  displayName: string;
}

type Raw = Record<string, unknown>;

const scalar = (v: unknown): v is string | number | boolean =>
  typeof v === "string" ||
  typeof v === "boolean" ||
  (typeof v === "number" && Number.isFinite(v));

const hows: readonly string[] = ["table", "form", "undo", "review"];

function parseHistory(raw: unknown): HistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: HistoryEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const { at, how, field, from, to } = item;
    if (typeof at !== "number" || !Number.isFinite(at)) continue;
    if (typeof how !== "string" || !hows.includes(how)) continue;
    if (typeof field !== "string" || !scalar(from) || !scalar(to)) continue;
    out.push({
      at,
      by: str(item.by),
      uid: str(item.uid),
      how: how as HistoryHow,
      field,
      from,
      to,
    });
  }
  return out;
}

export function parseCorrection(id: string, data: Raw): Correction {
  const fields: Values = {};
  if (isRecord(data.fields)) {
    for (const [code, value] of Object.entries(data.fields)) {
      if (scalar(value)) fields[code] = value;
    }
  }
  const kind = recordKinds.includes(str(data.kind))
    ? (str(data.kind) as RecordKind)
    : "match";
  const team = data.teamNumber;
  return {
    id,
    kind,
    eventKey: str(data.eventKey),
    fields,
    note: str(data.note),
    ...(kind === "match" &&
      typeof data.setAside === "boolean" && { setAside: data.setAside }),
    ...(kind === "match" &&
      typeof team === "number" &&
      Number.isInteger(team) &&
      team > 0 &&
      team <= maxTeamNumber && { teamNumber: team }),
    ...(kind === "match" &&
      stationPattern.test(str(data.station)) && { station: str(data.station) }),
    ...(kind === "match" &&
      str(data.matchKey) !== "" &&
      str(data.matchKey).length <= maxMatchKey && {
        matchKey: str(data.matchKey),
      }),
    authorUid: str(data.authorUid),
    authorDisplayName: str(data.authorDisplayName),
    history: parseHistory(data.history),
    updatedMs: stampMs(data),
  };
}

export function nextCorrection(
  prev: Correction | null,
  entryId: string,
  eventKey: string,
  fields: Values,
  note: string,
  author: CorrectionAuthor,
  nowMs: number,
  history: HistoryEntry[] = prev?.history ?? [],
  kind: CorrectionKind = "match",
  review: Review = {},
): Correction {
  const setAside = review.setAside ?? prev?.setAside;
  const teamNumber =
    review.teamNumber === null
      ? undefined
      : (review.teamNumber ?? prev?.teamNumber);
  const station =
    review.station === null ? undefined : (review.station ?? prev?.station);
  const matchKey =
    review.matchKey === null ? undefined : (review.matchKey ?? prev?.matchKey);
  const kept: Values = {};
  for (const [code, value] of Object.entries(fields)) {
    kept[code] =
      typeof value === "string" ? value.slice(0, maxCorrectedText) : value;
  }
  return {
    id: correctionId(kind, entryId),
    kind,
    eventKey,
    fields: kept,
    note: note.trim().slice(0, maxCorrectionNote),
    ...(kind === "match" && setAside !== undefined && { setAside }),
    ...(kind === "match" && teamNumber !== undefined && { teamNumber }),
    ...(kind === "match" && station !== undefined && { station }),
    ...(kind === "match" && matchKey !== undefined && { matchKey }),
    authorUid: author.uid,
    authorDisplayName: author.displayName.slice(0, 128),
    history: history.slice(-maxHistory),
    updatedMs: Math.max(nowMs, prev?.updatedMs ?? 0),
  };
}

export function correctionDoc(c: Correction): Raw {
  return {
    entryId: c.id,
    ...(c.kind !== "match" && { kind: c.kind }),
    eventKey: c.eventKey,
    fields: c.fields,
    note: c.note,
    ...(c.setAside !== undefined && { setAside: c.setAside }),
    ...(c.teamNumber !== undefined && { teamNumber: c.teamNumber }),
    ...(c.station !== undefined && { station: c.station }),
    ...(c.matchKey !== undefined && { matchKey: c.matchKey }),
    authorUid: c.authorUid,
    authorDisplayName: c.authorDisplayName,
    history: c.history,
    updatedAt: new Date(c.updatedMs).toISOString(),
    updatedAtTs: Timestamp.fromMillis(c.updatedMs),
  };
}
