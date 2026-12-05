import { describe, expect, it } from "vitest";
import type { Correction } from "../data/corrections";
import type { TrexReport } from "../data/parse";
import {
  applyTrexCorrections,
  reportProblem,
  trexChanges,
  trexRawValues,
  trexValues,
} from "./trex";

const report = (over: Partial<TrexReport> = {}): TrexReport => ({
  id: "r1",
  trait: "defense",
  teamNumber: 1111,
  matchNumber: 4,
  eventName: "Test Regional",
  eventKey: "2027test",
  report: "Pins robots",
  rating: 3,
  scoutName: "Scout A",
  updatedAt: "2027-03-01T10:00:00.000Z",
  ...over,
});

const fix = (fields: Record<string, unknown>): Correction => ({
  id: "trex_r1",
  kind: "trex",
  eventKey: "2027test",
  fields,
  note: "",
  authorUid: "u1",
  authorDisplayName: "Lead A",
  history: [],
  updatedMs: 10,
});

describe("applyTrexCorrections", () => {
  it("shows the fixed rating and text and keeps the scout's own", () => {
    const [out] = applyTrexCorrections(
      [report()],
      [fix({ rating: 5, report: "Pins and blocks" })],
    );
    expect(out?.rating).toBe(5);
    expect(out?.report).toBe("Pins and blocks");
    expect(out?.rawRating).toBe(3);
    expect(out?.rawReport).toBe("Pins robots");
    expect(out?.corrected).toEqual(["rating", "report"]);
  });

  it("leaves a report with no correction as it was", () => {
    const [out] = applyTrexCorrections([report()], [fix({})]);
    expect(out?.rating).toBe(3);
    expect(out?.corrected).toEqual([]);
    expect(out?.correction?.id).toBe("trex_r1");
  });

  it("does not match another kind's correction with the same record id", () => {
    const pit = { ...fix({ rating: 5 }), id: "pit_r1", kind: "pit" as const };
    const [out] = applyTrexCorrections([report()], [pit]);
    expect(out?.rating).toBe(3);
  });

  it("reads a report with no rating and an out of range fix as no rating", () => {
    const [none] = applyTrexCorrections([report({ rating: null })], []);
    expect(none?.rating).toBeNull();
    const [bad] = applyTrexCorrections([report()], [fix({ rating: 9 })]);
    expect(bad?.rating).toBeNull();
  });

  it("keeps the report's other properties", () => {
    const [out] = applyTrexCorrections([report()], []);
    expect(out).toMatchObject({ id: "r1", trait: "defense", teamNumber: 1111 });
    expect("fieldValues" in (out ?? {})).toBe(false);
  });
});

describe("trexChanges", () => {
  const raw = { rating: 3 as number | null, report: "Pins robots" };

  it("holds only what differs from the scout's own", () => {
    expect(trexChanges(raw, { rating: 3, report: "Pins robots" })).toEqual({});
    expect(trexChanges(raw, { rating: 4, report: "Pins robots" })).toEqual({
      rating: 4,
    });
    expect(trexChanges(raw, { rating: 3, report: " Pins hard " })).toEqual({
      report: "Pins hard",
    });
  });

  it("gives a report with no rating one only when the lead picks it", () => {
    const none = { rating: null, report: "Pins robots" };
    expect(trexChanges(none, { rating: null, report: "Pins robots" })).toEqual(
      {},
    );
    expect(trexChanges(none, { rating: 2, report: "Pins robots" })).toEqual({
      rating: 2,
    });
  });

  it("compares the stored values the history reads", () => {
    const r = applyTrexCorrections([report()], [fix({ rating: 4 })])[0];
    expect(r && trexValues(r)).toEqual({ rating: 4, report: "Pins robots" });
    expect(r && trexRawValues(r)).toEqual({
      rating: 3,
      report: "Pins robots",
    });
  });
});

describe("reportProblem", () => {
  it("refuses a blank or over long report", () => {
    expect(reportProblem("  ", "Pins")).not.toBeNull();
    expect(reportProblem("x".repeat(4097), "Pins")).not.toBeNull();
    expect(reportProblem("Fine", "Pins")).toBeNull();
  });

  it("does not check text left as the scout wrote it", () => {
    expect(reportProblem("", "")).toBeNull();
    expect(reportProblem("  ", "")).toBeNull();
    expect(reportProblem("Pins", "Pins")).toBeNull();
  });
});
