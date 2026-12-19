import { nextMs, stamped, stampMs } from "../debrief/model";
import { briefId } from "../match/brief";
import type { Author } from "../reports/postMatch";

export type { Author };

export const issues = [
  "Beached or stuck",
  "Intake stopped",
  "Died or brownout",
  "Slow or low power",
  "Missed shots",
  "Heavily defended",
  "Pinned or fouls",
  "Blocking partners",
] as const;
export type Issue = (typeof issues)[number];

export const goods = [
  "Accurate",
  "Consistent",
  "Good driving",
  "Good defense",
  "Good passing",
] as const;
export type Good = (typeof goods)[number];

export const autoDones = ["Full", "Partly", "No"] as const;
export type AutoDone = (typeof autoDones)[number];

export const climbs = ["None", "Failed", "L1", "L2", "L3"] as const;
export type Climb = (typeof climbs)[number];

export const maxLine = 280;
export const maxNotes = 2000;
export const maxFuel = 9999;

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const pick = <T extends string>(list: readonly T[], v: unknown): T | "" =>
  list.find((x) => x === v) ?? "";
const only = <T extends string>(list: readonly T[], v: unknown): T[] =>
  Array.isArray(v) ? list.filter((x) => v.includes(x)) : [];
const fuel = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= maxFuel
    ? Math.round(v)
    : null;
const sentOf = (v: unknown) => {
  const ms = typeof v === "string" ? Date.parse(v) : Number.NaN;
  return Number.isNaN(ms) ? null : ms;
};
const teamOf = (key: string) => {
  const n = Number.parseInt(key, 10);
  return Number.isInteger(n) && String(n) === key.trim() ? n : null;
};

export interface RobotReport {
  id: string;
  eventKey: string;
  matchId: string;
  autoPath: string;
  autoDone: AutoDone | "";
  autoFuel: number | null;
  teleFuel: number | null;
  climb: Climb | "";
  issues: Issue[];
  when: string;
  good: Good[];
  notes: string;
  partnerNotes: Record<number, string>;
  authorUid: string;
  authorDisplayName: string;
  updatedMs: number;
  sentMs: number | null;
}

export function emptyReport(eventKey: string, matchId: string): RobotReport {
  return {
    id: briefId(eventKey, matchId),
    eventKey,
    matchId,
    autoPath: "",
    autoDone: "",
    autoFuel: null,
    teleFuel: null,
    climb: "",
    issues: [],
    when: "",
    good: [],
    notes: "",
    partnerNotes: {},
    authorUid: "",
    authorDisplayName: "",
    updatedMs: 0,
    sentMs: null,
  };
}

export function parseReport(id: string, data: Raw): RobotReport {
  const eventKey = str(data.eventKey);
  const matchId = str(data.matchId);
  const partnerNotes: Record<number, string> = {};
  if (isRecord(data.partnerNotes)) {
    for (const [key, value] of Object.entries(data.partnerNotes)) {
      const team = teamOf(key);
      if (team !== null && str(value) !== "") partnerNotes[team] = str(value);
    }
  }
  return {
    id: id !== "" ? id : briefId(eventKey, matchId),
    eventKey,
    matchId,
    autoPath: str(data.autoPath),
    autoDone: pick(autoDones, data.autoDone),
    autoFuel: fuel(data.autoFuel),
    teleFuel: fuel(data.teleFuel),
    climb: pick(climbs, data.climb),
    issues: only(issues, data.issues),
    when: str(data.when),
    good: only(goods, data.good),
    notes: str(data.notes),
    partnerNotes,
    authorUid: str(data.authorUid),
    authorDisplayName: str(data.authorDisplayName),
    updatedMs: stampMs(data),
    sentMs: sentOf(data.sentAt),
  };
}

export type ReportPatch = Partial<
  Omit<
    RobotReport,
    | "id"
    | "eventKey"
    | "matchId"
    | "authorUid"
    | "authorDisplayName"
    | "updatedMs"
    | "sentMs"
  >
>;

export function applyReport(
  prev: RobotReport,
  patch: ReportPatch,
  author: Author,
  nowMs: number,
): RobotReport {
  return {
    ...prev,
    ...patch,
    authorUid: author.uid,
    authorDisplayName: author.displayName.slice(0, 128),
    updatedMs: nextMs(prev.updatedMs, nowMs),
  };
}

export function markSent(
  prev: RobotReport,
  author: Author,
  nowMs: number,
): RobotReport {
  const next = applyReport(prev, {}, author, nowMs);
  return { ...next, sentMs: next.updatedMs };
}

export const isOwed = (r: RobotReport | null) =>
  r === null || r.sentMs === null;

export const changedSinceSent = (r: RobotReport) =>
  r.sentMs !== null && r.updatedMs > r.sentMs;

export function reportDoc(r: RobotReport): Raw {
  const partnerNotes: Record<number, string> = {};
  for (const [team, note] of Object.entries(r.partnerNotes)) {
    if (note.trim() !== "") partnerNotes[Number(team)] = note.slice(0, maxLine);
  }
  return {
    id: r.id,
    eventKey: r.eventKey,
    matchId: r.matchId,
    autoPath: r.autoPath.slice(0, maxLine),
    autoDone: r.autoDone,
    ...(r.autoFuel !== null && { autoFuel: r.autoFuel }),
    ...(r.teleFuel !== null && { teleFuel: r.teleFuel }),
    climb: r.climb,
    issues: r.issues,
    when: r.issues.length > 0 ? r.when.slice(0, maxLine) : "",
    good: r.good,
    notes: r.notes.slice(0, maxNotes),
    partnerNotes,
    ...(r.sentMs !== null && { sentAt: new Date(r.sentMs).toISOString() }),
    ...stamped(
      { uid: r.authorUid, displayName: r.authorDisplayName },
      r.updatedMs,
    ),
  };
}

export const toggle = <T extends string>(list: T[], v: T): T[] =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

export const reportFor = (
  reports: RobotReport[],
  eventKey: string,
  matchId: string,
): RobotReport | null =>
  reports.find((r) => r.eventKey === eventKey && r.matchId === matchId) ?? null;

export function lastPath(
  reports: RobotReport[],
  eventKey: string,
  matchId: string,
): string {
  const number = (id: string) => /^qm(\d+)$/i.exec(id)?.[1];
  const here = Number(number(matchId));
  const before = reports
    .filter((r) => r.eventKey === eventKey && r.autoPath.trim() !== "")
    .map((r) => ({ r, n: Number(number(r.matchId)) }))
    .filter((x) => Number.isInteger(x.n) && x.n < here)
    .sort((a, b) => b.n - a.n);
  return before[0]?.r.autoPath ?? "";
}
