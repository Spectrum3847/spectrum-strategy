import {
  type Correction,
  type CorrectionKind,
  correctionId,
} from "../data/corrections";
import type { Values } from "../scout/config";
import { movedEntry, superseded } from "../scout/review";

export type Corrected<T extends { fieldValues: Values }> = T & {
  rawValues: Values;
  corrected: string[];
  correction: Correction | null;
};

export const sameValue = (a: unknown, b: unknown) =>
  String(a ?? "") === String(b ?? "");

export function applyCorrections<T extends { id: string; fieldValues: Values }>(
  entries: T[],
  corrections: Correction[],
  kind: CorrectionKind = "match",
): Corrected<T>[] {
  const byId = new Map(corrections.map((c) => [c.id, c]));
  return entries.map((entry) => {
    const correction = byId.get(correctionId(kind, entry.id)) ?? null;
    const corrected: string[] = [];
    const fieldValues: Values = { ...entry.fieldValues };
    for (const [code, value] of Object.entries(correction?.fields ?? {})) {
      if (sameValue(entry.fieldValues[code], value)) continue;
      fieldValues[code] = value;
      corrected.push(code);
    }
    return {
      ...entry,
      fieldValues,
      rawValues: entry.fieldValues,
      corrected,
      correction,
    };
  });
}

export function applyReview<
  T extends {
    id?: string;
    tbaMatchKey?: string | null;
    fieldValues?: Values;
    meantStation?: string;
    replacesEntryId?: string;
    teamNumber: number;
    correction: Correction | null;
  },
>(
  entries: T[],
): Array<
  T & {
    rawTeamNumber: number;
    rawStation?: string;
    rawMatchKey?: string | null;
  }
> {
  const counted = entries
    .filter((entry) => entry.correction?.setAside !== true)
    .map((entry) => ({
      ...movedEntry(entry, entry.correction),
      rawTeamNumber: entry.teamNumber,
      teamNumber: entry.correction?.teamNumber ?? entry.teamNumber,
    }));
  const skipped = superseded(counted);
  return counted.filter((e) => e.id === undefined || !skipped.has(e.id));
}
