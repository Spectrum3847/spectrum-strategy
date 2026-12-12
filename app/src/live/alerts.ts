import type { Notice } from "../announce/notify";
import { matchLabel, matchPath } from "../data/matchKey";
import { type NexusMatch, type NexusSnapshot, shortLabel } from "./nexus";
import { type BriefState, briefHref } from "./prep";
import { inPrepWindow } from "./timing";

type Alerting = "Now queuing" | "On deck";

const wording: Record<Alerting, string> = {
  "Now queuing": "is queuing now",
  "On deck": "is on deck",
};

const alerting = (status: NexusMatch["status"]): status is Alerting =>
  status === "Now queuing" || status === "On deck";

export function queueChanges(
  previous: NexusSnapshot | null,
  next: NexusSnapshot,
  team: number,
  told: Set<string>,
): NexusMatch[] {
  if (!previous) return [];
  const out: NexusMatch[] = [];
  for (const m of next.matches) {
    if (m.qual === null || !alerting(m.status)) continue;
    if (!m.red.includes(team) && !m.blue.includes(team)) continue;
    if (
      previous.matches.find((p) => p.label === m.label)?.status === m.status
    ) {
      continue;
    }
    const id = `${m.label}:${m.status}`;
    if (told.has(id)) continue;
    told.add(id);
    out.push(m);
  }
  return out;
}

export function queueNotice(
  m: NexusMatch,
  team: number,
  eventKey: string,
  pit: string | undefined,
): Notice {
  const side = m.red.includes(team) ? "Red" : "Blue";
  const status = m.status as Alerting;
  return {
    title: `${shortLabel(m.label)} ${wording[status]}`,
    body: `We play ${side}.${pit ? ` Our pit is ${pit}.` : ""}`,
    tag: `queue-${m.label}`,
    url: matchPath(`${eventKey}_qm${m.qual}`.toLowerCase()),
  };
}

export interface PrepSight {
  key: string;
  step: number;
  brief: BriefState;
}

export function prepStarts(
  before: ReadonlyMap<string, number>,
  now: PrepSight[],
  told: Set<string>,
): string[] {
  const out: string[] = [];
  for (const m of now) {
    const was = before.get(m.key);
    if (was === undefined || was >= 0 || !inPrepWindow(m.step)) continue;
    if (m.brief !== "due" || told.has(m.key)) continue;
    told.add(m.key);
    out.push(m.key);
  }
  return out;
}

export const prepNotice = (matchKey: string): Notice => ({
  title: `${matchLabel(matchKey)}: time to prep`,
  body: "Fill in the brief and mark it ready for the mentors.",
  tag: `prep-${matchKey}`,
  url: briefHref(matchKey),
});
