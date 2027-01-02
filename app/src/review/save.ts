import { appendHistory, stamp } from "../corrections/history";
import {
  type Correction,
  type CorrectionAuthor,
  nextCorrection,
  type Review,
} from "../data/corrections";
import { matchLabel } from "../data/matchKey";
import { saveCorrection } from "../data/useCorrections";
import { normalizeStation } from "../scout/config";
import type { ReviewEntry } from "../scout/review";
import { stationOf } from "../scout/schedule";

const copyText = (setAside: boolean) => (setAside ? "set aside" : "counted");

export function reviewedCorrection(
  entry: ReviewEntry,
  prev: Correction | null,
  eventKey: string,
  author: CorrectionAuthor,
  change: Review,
  nowMs: number,
): Correction {
  const changes = [];
  const places = [
    [
      "match",
      change.matchKey,
      prev?.matchKey,
      entry.rawMatchKey ?? entry.tbaMatchKey,
    ],
    [
      "station",
      change.station,
      prev?.station,
      entry.rawStation ?? normalizeStation(stationOf(entry.fieldValues)),
    ],
  ] as const;
  for (const [field, next, stored, saved] of places) {
    if (next === undefined) continue;
    const text = (v: string | null | undefined) =>
      !v ? "" : field === "match" ? matchLabel(v) : v;
    const from = text(stored ?? saved);
    const to = text(next ?? saved);
    if (from !== to) changes.push({ field, from, to });
  }
  if (change.setAside !== undefined) {
    const was = prev?.setAside ?? false;
    if (was !== change.setAside) {
      changes.push({
        field: "copy",
        from: copyText(was),
        to: copyText(change.setAside),
      });
    }
  }
  if (change.teamNumber !== undefined) {
    const to = change.teamNumber ?? undefined;
    if (prev?.teamNumber !== to) {
      changes.push({
        field: "team",
        from: prev?.teamNumber ?? entry.teamNumber,
        to: to ?? entry.teamNumber,
      });
    }
  }
  return nextCorrection(
    prev,
    entry.id,
    eventKey,
    prev?.fields ?? {},
    prev?.note ?? "",
    author,
    nowMs,
    appendHistory(prev?.history ?? [], stamp(changes, "review", author, nowMs)),
    "match",
    change,
  );
}

export async function saveReview(
  entry: ReviewEntry,
  prev: Correction | null,
  eventKey: string,
  author: CorrectionAuthor,
  change: Review,
): Promise<Correction> {
  const next = reviewedCorrection(
    entry,
    prev,
    eventKey,
    author,
    change,
    Date.now(),
  );
  await saveCorrection(next, `Review of team ${entry.teamNumber}`);
  return next;
}
