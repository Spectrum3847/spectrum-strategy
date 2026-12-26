import type { Correction } from "../data/corrections";
import type { TrexReport } from "../data/parse";
import type { Values } from "../scout/config";
import { limits } from "../trex/document";
import { applyCorrections } from "./apply";

export const trexFieldNames: Record<string, string> = {
  rating: "Rating",
  report: "Report",
};

export type CorrectedReport = TrexReport & {
  rawRating: number | null;
  rawReport: string;
  corrected: string[];
  correction: Correction | null;
};

const asRating = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isInteger(n) && n >= limits.ratingMin && n <= limits.ratingMax
    ? n
    : null;
};

export function applyTrexCorrections(
  reports: TrexReport[],
  corrections: Correction[],
): CorrectedReport[] {
  const applied = applyCorrections(
    reports.map((r) => ({
      ...r,
      fieldValues: { rating: r.rating ?? "", report: r.report },
    })),
    corrections,
    "trex",
  );
  return applied.map(({ fieldValues, rawValues: _raw, ...report }) => ({
    ...report,
    rating: asRating(fieldValues.rating),
    report: String(fieldValues.report ?? ""),
    rawRating: report.rating,
    rawReport: report.report,
  }));
}

export const trexValues = (r: { rating: number | null; report: string }) => ({
  rating: r.rating ?? "",
  report: r.report,
});

export const trexRawValues = (r: CorrectedReport) =>
  trexValues({ rating: r.rawRating, report: r.rawReport });

export function reportProblem(report: string, raw: string) {
  if (report.trim() === raw.trim()) return null;
  if (report.trim() === "") return "Write the report.";
  if (report.length > limits.report) {
    return `Keep the report under ${limits.report} characters.`;
  }
  return null;
}

export function trexChanges(
  raw: { rating: number | null; report: string },
  draft: { rating: number | null; report: string },
): Values {
  const out: Values = {};
  if (draft.rating !== null && draft.rating !== raw.rating) {
    out.rating = draft.rating;
  }
  if (draft.report.trim() !== raw.report.trim())
    out.report = draft.report.trim();
  return out;
}
