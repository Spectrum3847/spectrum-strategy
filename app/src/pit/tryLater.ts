import { Timestamp } from "firebase/firestore";
import { stampFields } from "../forms/document";
import type { OutboxItem } from "../outbox/outbox";

export interface AwayMark {
  team: number;
  atMs: number;
  by: string;
}

type Raw = Record<string, unknown>;

export const awayId = (eventKey: string, team: number) => `${eventKey}_${team}`;

export const awayPath = (eventKey: string, team: number) =>
  `pitAway/${awayId(eventKey, team)}`;

export function parseAwayMark(data: Raw, eventKey: string): AwayMark | null {
  const { teamNumber, eventKey: key } = data;
  if (key !== eventKey) return null;
  if (typeof teamNumber !== "number" || !Number.isInteger(teamNumber)) {
    return null;
  }
  const parsed = Date.parse(String(data.updatedAt));
  return {
    team: teamNumber,
    atMs:
      data.updatedAtTs instanceof Timestamp
        ? data.updatedAtTs.toMillis()
        : Number.isNaN(parsed)
          ? 0
          : parsed,
    by:
      typeof data.authorDisplayName === "string" ? data.authorDisplayName : "",
  };
}

export function unsavedMarks(
  outbox: readonly OutboxItem[],
  eventKey: string,
): Set<number> {
  const prefix = `pitAway/${eventKey}_`;
  const teams = new Set<number>();
  for (const item of outbox) {
    if (!item.path.startsWith(prefix)) continue;
    if (item.status !== "on-device" && item.status !== "sending") continue;
    const team = Number(item.path.slice(prefix.length));
    if (Number.isInteger(team)) teams.add(team);
  }
  return teams;
}

export function awayAt(marks: readonly AwayMark[]): Record<number, number> {
  return Object.fromEntries(marks.map((m) => [m.team, m.atMs]));
}

export function awayDocument(input: {
  eventKey: string;
  team: number;
  uid: string;
  name: string;
  now: Date;
}): Record<string, unknown> {
  return {
    id: awayId(input.eventKey, input.team),
    eventKey: input.eventKey,
    teamNumber: input.team,
    authorUid: input.uid,
    authorDisplayName: input.name.slice(0, 128),
    ...stampFields(input.now),
  };
}

export function finishedMarks(
  marks: readonly AwayMark[],
  isDone: (team: number) => boolean,
): number[] {
  return marks.filter((m) => isDone(m.team)).map((m) => m.team);
}
