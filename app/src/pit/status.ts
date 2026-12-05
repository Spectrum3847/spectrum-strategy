import type { PitEntry } from "../data/parse";
import { hasAnswers, pitEntriesFor } from "../forms/entries";
import {
  hasFlaggedShot,
  missingText,
  photoViews,
  shotCount,
  teamShots,
  viewsDone,
} from "../photos/views";

export type PitKind = "both" | "questions" | "photos" | "none";

export const kindLabel: Record<PitKind, string> = {
  both: "Both done",
  questions: "Questions only",
  photos: "Photos only",
  none: "Not started",
};

export interface PitStatus {
  team: number;
  kind: PitKind;
  questions: boolean;
  shots: number;
  flagged: boolean;
  away: boolean;
  scouts: string[];
}

export const shotsOf = photoViews.length;

export function pitStatus(
  team: number,
  entries: readonly PitEntry[],
  eventKey: string,
  awayAt: Readonly<Record<number, number>> = {},
): PitStatus {
  const found = pitEntriesFor([...entries], team, eventKey);
  const shots = teamShots(found);
  const questions = found.some(hasAnswers);
  const photos = viewsDone(shots);
  const kind: PitKind =
    questions && photos
      ? "both"
      : questions
        ? "questions"
        : photos
          ? "photos"
          : "none";
  return {
    team,
    kind,
    questions,
    shots: shotCount(shots),
    flagged: hasFlaggedShot(shots),
    away: kind !== "both" && awayAt[team] !== undefined,
    scouts: [...new Set(found.map((e) => e.scoutName).filter((n) => n !== ""))],
  };
}

export const isDone = (s: PitStatus) => s.kind === "both";

export function leftText(s: PitStatus): string {
  const parts: string[] = [];
  if (!s.questions) parts.push("questions");
  if (s.shots < shotsOf) {
    parts.push(s.shots > 0 ? `photos (${s.shots}/${shotsOf})` : "photos");
  }
  return parts.join(" + ");
}

export function missingViewsText(
  entries: readonly PitEntry[],
  team: number,
  eventKey: string,
): string {
  return missingText(
    teamShots(pitEntriesFor([...entries], team, eventKey)).missing,
  );
}

export interface Counts {
  both: number;
  questions: number;
  photos: number;
  none: number;
  away: number;
  total: number;
}

export function countKinds(list: readonly PitStatus[]): Counts {
  const c: Counts = {
    both: 0,
    questions: 0,
    photos: 0,
    none: 0,
    away: 0,
    total: list.length,
  };
  for (const s of list) {
    c[s.kind]++;
    if (s.away) c.away++;
  }
  return c;
}
