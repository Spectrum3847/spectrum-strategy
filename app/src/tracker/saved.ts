import { type Author, nextMs, stamped, stampMs } from "../debrief/model";
import { briefId } from "../match/brief";
import { type Side, sides } from "./data";
import type { Picks } from "./plan";

export type { Author };

export const maxRoutine = 64;
export const maxPicks = 6;

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const teamOf = (key: string) => {
  const n = Number.parseInt(key, 10);
  return Number.isInteger(n) && String(n) === key.trim() ? n : null;
};
const sideOf = (v: unknown): Side | null => sides.find((s) => s === v) ?? null;

export interface AutoPlan {
  id: string;
  eventKey: string;
  matchId: string;
  picks: Picks;
  authorUid: string;
  authorDisplayName: string;
  updatedMs: number;
}

export function emptyAutoPlan(eventKey: string, matchId: string): AutoPlan {
  return {
    id: briefId(eventKey, matchId),
    eventKey,
    matchId,
    picks: {},
    authorUid: "",
    authorDisplayName: "",
    updatedMs: 0,
  };
}

export function parseAutoPlan(id: string, data: Raw): AutoPlan {
  const eventKey = str(data.eventKey);
  const matchId = str(data.matchId);
  const picks: Picks = {};
  if (isRecord(data.autos)) {
    for (const [key, value] of Object.entries(data.autos)) {
      const team = teamOf(key);
      if (team === null || !isRecord(value)) continue;
      const routine = str(value.routine);
      const side = sideOf(value.side);
      if (routine !== "" && routine.length <= maxRoutine && side !== null) {
        picks[team] = { routine, side };
      }
    }
  }
  return {
    id: id !== "" ? id : briefId(eventKey, matchId),
    eventKey,
    matchId,
    picks,
    authorUid: str(data.authorUid),
    authorDisplayName: str(data.authorDisplayName),
    updatedMs: stampMs(data),
  };
}

export function applyPicks(
  prev: AutoPlan,
  picks: Picks,
  author: Author,
  nowMs: number,
): AutoPlan {
  return {
    ...prev,
    picks,
    authorUid: author.uid,
    authorDisplayName: author.displayName.slice(0, 128),
    updatedMs: nextMs(prev.updatedMs, nowMs),
  };
}

export function autoPlanDoc(plan: AutoPlan): Raw {
  const autos: Record<string, { routine: string; side: Side }> = {};
  for (const [team, c] of Object.entries(plan.picks).slice(0, maxPicks)) {
    autos[team] = { routine: c.routine.slice(0, maxRoutine), side: c.side };
  }
  return {
    id: plan.id,
    eventKey: plan.eventKey,
    matchId: plan.matchId,
    autos,
    ...stamped(
      { uid: plan.authorUid, displayName: plan.authorDisplayName },
      plan.updatedMs,
    ),
  };
}

export const planFor = (
  plans: AutoPlan[],
  eventKey: string,
  matchId: string,
): AutoPlan | null =>
  plans.find((p) => p.eventKey === eventKey && p.matchId === matchId) ?? null;
