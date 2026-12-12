import { Timestamp } from "firebase/firestore";
import { briefId } from "../match/brief";
import type { Author } from "../reports/postMatch";

export type { Author };

export const answers = ["Yes", "Partly", "No"] as const;
export type Answer = (typeof answers)[number];

export const noBlocker = "Nothing";
export const blockers = [
  noBlocker,
  "Our robot",
  "Partner robot",
  "Defense on us",
  "Fouls",
  "Field or game piece",
  "The plan itself",
] as const;
export type Blocker = (typeof blockers)[number];

export const qboxAnswers = ["No", "Yes"] as const;
export type QboxWent = (typeof qboxAnswers)[number];
export const qboxReasons = [
  "Foul or penalty",
  "Card",
  "Score not counted",
  "Bonus RP",
  "Field fault or replay",
  "Other",
] as const;
export type QboxReason = (typeof qboxReasons)[number];
export const qboxOutcomes = ["Changed", "Not changed", "Waiting"] as const;
export type QboxOutcome = (typeof qboxOutcomes)[number];
export const maxQboxWhat = 200;

export const maxLessons = 3;
export const maxLesson = 280;
export const maxPlanLine = 280;

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const share = (v: unknown) =>
  typeof v === "number" && v >= 0 && v <= 1 ? v : null;
const teamOf = (key: string) => {
  const n = Number.parseInt(key, 10);
  return Number.isInteger(n) && String(n) === key.trim() ? n : null;
};
const answerOf = (v: unknown): Answer | null =>
  answers.find((a) => a === v) ?? null;

export function stampMs(data: Raw): number {
  if (data.updatedAtTs instanceof Timestamp) return data.updatedAtTs.toMillis();
  const parsed = Date.parse(str(data.updatedAt));
  return Number.isNaN(parsed) ? 0 : parsed;
}

export const stamped = (author: Author, ms: number) => ({
  authorUid: author.uid,
  authorDisplayName: author.displayName.slice(0, 128),
  updatedAt: new Date(ms).toISOString(),
  updatedAtTs: Timestamp.fromMillis(ms),
});

export const nextMs = (prevMs: number, nowMs: number) =>
  Math.max(nowMs, prevMs);

export interface Qbox {
  went: QboxWent;
  about: QboxReason[];
  what: string;
  outcome: QboxOutcome | "";
}

export interface Debrief {
  id: string;
  eventKey: string;
  matchId: string;
  plan: Answer | "";
  blockers: Blocker[];
  partners: Record<number, Answer>;
  qbox: Qbox | null;
  authorUid: string;
  authorDisplayName: string;
  updatedMs: number;
}

export function emptyDebrief(eventKey: string, matchId: string): Debrief {
  return {
    id: briefId(eventKey, matchId),
    eventKey,
    matchId,
    plan: "",
    blockers: [],
    partners: {},
    qbox: null,
    authorUid: "",
    authorDisplayName: "",
    updatedMs: 0,
  };
}

function parseQbox(raw: unknown): Qbox | null {
  if (!isRecord(raw)) return null;
  const went = qboxAnswers.find((a) => a === raw.went);
  if (!went) return null;
  const yes = went === "Yes";
  return {
    went,
    about:
      yes && Array.isArray(raw.about)
        ? qboxReasons.filter((r) => (raw.about as unknown[]).includes(r))
        : [],
    what: yes ? str(raw.what).slice(0, maxQboxWhat) : "",
    outcome: yes ? (qboxOutcomes.find((o) => o === raw.outcome) ?? "") : "",
  };
}

export function parseDebrief(id: string, data: Raw): Debrief {
  const eventKey = str(data.eventKey);
  const matchId = str(data.matchId);
  const partners: Record<number, Answer> = {};
  if (isRecord(data.partners)) {
    for (const [key, value] of Object.entries(data.partners)) {
      const team = teamOf(key);
      const answer = answerOf(value);
      if (team !== null && answer !== null) partners[team] = answer;
    }
  }
  return {
    id: id !== "" ? id : briefId(eventKey, matchId),
    eventKey,
    matchId,
    plan: answerOf(data.plan) ?? "",
    blockers: Array.isArray(data.blockers)
      ? blockers.filter((b) => (data.blockers as unknown[]).includes(b))
      : [],
    partners,
    qbox: parseQbox(data.qbox),
    authorUid: str(data.authorUid),
    authorDisplayName: str(data.authorDisplayName),
    updatedMs: stampMs(data),
  };
}

export const isAnswered = (d: Debrief) => d.plan !== "" || d.qbox !== null;

export interface DebriefPatch {
  plan?: Answer;
  blockers?: Blocker[];
  partners?: Record<number, Answer>;
  qbox?: Partial<Qbox>;
}

const noQbox: Qbox = { went: "No", about: [], what: "", outcome: "" };

function mergeQbox(prev: Qbox | null, patch: Partial<Qbox> | undefined) {
  if (!patch) return prev;
  const next = { ...(prev ?? noQbox), ...patch };
  return next.went === "Yes"
    ? { ...next, what: next.what.slice(0, maxQboxWhat) }
    : noQbox;
}

export function applyDebrief(
  prev: Debrief,
  patch: DebriefPatch,
  author: Author,
  nowMs: number,
): Debrief {
  return {
    ...prev,
    plan: patch.plan ?? prev.plan,
    blockers: patch.blockers ?? prev.blockers,
    partners: patch.partners ?? prev.partners,
    qbox: mergeQbox(prev.qbox, patch.qbox),
    authorUid: author.uid,
    authorDisplayName: author.displayName.slice(0, 128),
    updatedMs: nextMs(prev.updatedMs, nowMs),
  };
}

export function debriefDoc(d: Debrief): Raw {
  return {
    id: d.id,
    eventKey: d.eventKey,
    matchId: d.matchId,
    plan: d.plan,
    blockers: d.blockers,
    partners: d.partners,
    ...(d.qbox !== null && { qbox: d.qbox }),
    ...stamped(
      { uid: d.authorUid, displayName: d.authorDisplayName },
      d.updatedMs,
    ),
  };
}

export function toggleBlocker(list: Blocker[], blocker: Blocker): Blocker[] {
  if (list.includes(blocker)) return list.filter((b) => b !== blocker);
  return blocker === noBlocker
    ? [noBlocker]
    : [...list.filter((b) => b !== noBlocker), blocker];
}

export interface SnapshotRobot {
  job: string;
  start: string;
  climb: string;
  changed: boolean;
}

export interface BriefSnapshot {
  id: string;
  eventKey: string;
  matchId: string;
  alliance: "red" | "blue";
  winChance: number | null;
  robots: Record<number, SnapshotRobot>;
  plan: string[];
  top8Win: number | null;
  top8Loss: number | null;
  authorUid: string;
  authorDisplayName: string;
  updatedMs: number;
}

function parseRobots(raw: unknown): Record<number, SnapshotRobot> {
  const out: Record<number, SnapshotRobot> = {};
  if (!isRecord(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    const team = teamOf(key);
    if (team === null || !isRecord(value)) continue;
    out[team] = {
      job: str(value.job),
      start: str(value.start),
      climb: str(value.climb),
      changed: value.changed === true,
    };
  }
  return out;
}

export function parseSnapshot(id: string, data: Raw): BriefSnapshot {
  const eventKey = str(data.eventKey);
  const matchId = str(data.matchId);
  return {
    id: id !== "" ? id : briefId(eventKey, matchId),
    eventKey,
    matchId,
    alliance: data.alliance === "blue" ? "blue" : "red",
    winChance: share(data.winChance),
    robots: parseRobots(data.robots),
    plan: Array.isArray(data.plan)
      ? data.plan.filter((l): l is string => typeof l === "string")
      : [],
    top8Win: share(data.top8Win),
    top8Loss: share(data.top8Loss),
    authorUid: str(data.authorUid),
    authorDisplayName: str(data.authorDisplayName),
    updatedMs: stampMs(data),
  };
}

export function snapshotDoc(s: BriefSnapshot): Raw {
  return {
    id: s.id,
    eventKey: s.eventKey,
    matchId: s.matchId,
    alliance: s.alliance,
    ...(s.winChance !== null && { winChance: s.winChance }),
    robots: s.robots,
    plan: s.plan.map((l) => l.slice(0, maxPlanLine)).slice(0, 2),
    ...(s.top8Win !== null && { top8Win: s.top8Win }),
    ...(s.top8Loss !== null && { top8Loss: s.top8Loss }),
    ...stamped(
      { uid: s.authorUid, displayName: s.authorDisplayName },
      s.updatedMs,
    ),
  };
}

export function newSnapshot(
  prev: BriefSnapshot | null,
  fields: Omit<
    BriefSnapshot,
    "id" | "authorUid" | "authorDisplayName" | "updatedMs"
  >,
  author: Author,
  nowMs: number,
): BriefSnapshot {
  return {
    ...fields,
    id: briefId(fields.eventKey, fields.matchId),
    authorUid: author.uid,
    authorDisplayName: author.displayName.slice(0, 128),
    updatedMs: nextMs(prev?.updatedMs ?? 0, nowMs),
  };
}

export interface Lessons {
  id: string;
  eventKey: string;
  eventName: string;
  items: string[];
  authorUid: string;
  authorDisplayName: string;
  updatedMs: number;
}

export function emptyLessons(eventKey: string, eventName: string): Lessons {
  return {
    id: eventKey,
    eventKey,
    eventName,
    items: [],
    authorUid: "",
    authorDisplayName: "",
    updatedMs: 0,
  };
}

export function parseLessons(id: string, data: Raw): Lessons {
  const eventKey = str(data.eventKey);
  return {
    id: id !== "" ? id : eventKey,
    eventKey,
    eventName: str(data.eventName),
    items: Array.isArray(data.items)
      ? data.items
          .filter((l): l is string => typeof l === "string")
          .slice(0, maxLessons)
      : [],
    authorUid: str(data.authorUid),
    authorDisplayName: str(data.authorDisplayName),
    updatedMs: stampMs(data),
  };
}

export function applyLessons(
  prev: Lessons,
  items: string[],
  author: Author,
  nowMs: number,
): Lessons {
  return {
    ...prev,
    items: items.slice(0, maxLessons).map((l) => l.trim().slice(0, maxLesson)),
    authorUid: author.uid,
    authorDisplayName: author.displayName.slice(0, 128),
    updatedMs: nextMs(prev.updatedMs, nowMs),
  };
}

export function lessonsDoc(l: Lessons): Raw {
  return {
    id: l.id,
    eventKey: l.eventKey,
    eventName: l.eventName.slice(0, 128),
    items: l.items,
    ...stamped(
      { uid: l.authorUid, displayName: l.authorDisplayName },
      l.updatedMs,
    ),
  };
}

export const hasLessons = (l: Lessons) => l.items.some((i) => i.trim() !== "");

export function lastLessons(all: Lessons[], eventKey: string): Lessons | null {
  return (
    all
      .filter((l) => l.eventKey !== eventKey && hasLessons(l))
      .sort((a, b) => b.updatedMs - a.updatedMs)[0] ?? null
  );
}

const qualOf = (matchId: string) => {
  const m = /^qm(\d+)$/i.exec(matchId);
  return m ? Number(m[1]) : null;
};

export interface PartnerRecord {
  yes: number;
  partly: number;
  no: number;
  list: { matchId: string; answer: Answer }[];
}

export function partnerRecord(
  debriefs: Debrief[],
  eventKey: string,
  team: number,
  before = Number.POSITIVE_INFINITY,
): PartnerRecord {
  const out: PartnerRecord = { yes: 0, partly: 0, no: 0, list: [] };
  const rows = debriefs
    .filter((d) => d.eventKey === eventKey)
    .map((d) => ({ d, n: qualOf(d.matchId) }))
    .filter((x): x is { d: Debrief; n: number } => x.n !== null && x.n < before)
    .sort((a, b) => a.n - b.n);
  for (const { d } of rows) {
    const answer = d.partners[team];
    if (!answer) continue;
    if (answer === "Yes") out.yes++;
    else {
      if (answer === "Partly") out.partly++;
      else out.no++;
      out.list.push({ matchId: d.matchId, answer });
    }
  }
  return out;
}

export const followedOf = (r: PartnerRecord) => r.yes + r.partly + r.no;
