import { describe, expect, it } from "vitest";
import { parseCorrection } from "../data/corrections";
import type { ReviewEntry } from "../scout/review";
import { reviewedCorrection } from "./save";

const author = { uid: "u1", displayName: "Lead A" };
const entry: ReviewEntry = {
  id: "e1",
  tbaMatchKey: "2027test_qm4",
  teamNumber: 971,
  fieldValues: {},
  updatedAt: "",
  scoutName: "Ann",
};

describe("reviewedCorrection", () => {
  it("keeps the fields, note and earlier review of the stored correction", () => {
    const prev = parseCorrection("e1", {
      fields: { fuel: 9 },
      note: "video",
      setAside: true,
      updatedAtTs: undefined,
      updatedAt: new Date(5000).toISOString(),
    });
    const next = reviewedCorrection(
      entry,
      prev,
      "2027test",
      author,
      { teamNumber: 254 },
      4000,
    );
    expect(next).toMatchObject({
      fields: { fuel: 9 },
      note: "video",
      setAside: true,
      teamNumber: 254,
    });
    expect(next.updatedMs).toBe(5000);
    expect(next.history.at(-1)).toMatchObject({
      how: "review",
      field: "team",
      from: 971,
      to: 254,
    });
  });

  it("clears a confirmed team and records it going back to the scout's", () => {
    const prev = parseCorrection("e1", { teamNumber: 254, setAside: false });
    const next = reviewedCorrection(
      entry,
      prev,
      "2027test",
      author,
      { teamNumber: null },
      1,
    );
    expect(next.teamNumber).toBeUndefined();
    expect(next.setAside).toBe(false);
    expect(next.history.at(-1)).toMatchObject({
      field: "team",
      from: 254,
      to: 971,
    });
  });

  it("records no row when nothing changed", () => {
    const prev = parseCorrection("e1", { setAside: true });
    const next = reviewedCorrection(
      entry,
      prev,
      "2027test",
      author,
      { setAside: true },
      1,
    );
    expect(next.history).toEqual([]);
  });
});

describe("a move", () => {
  const scouted: ReviewEntry = { ...entry, fieldValues: { robot: "R1" } };

  it("records the station and match, and records them going back", () => {
    const moved = reviewedCorrection(
      scouted,
      null,
      "2027test",
      author,
      { station: "B1", matchKey: "2027test_qm5", teamNumber: 118 },
      1,
    );
    expect(moved).toMatchObject({ station: "B1", matchKey: "2027test_qm5" });
    expect(moved.history).toMatchObject([
      { field: "match", from: "Q4", to: "Q5" },
      { field: "station", from: "R1", to: "B1" },
      { field: "team", from: 971, to: 118 },
    ]);
    const back = reviewedCorrection(
      scouted,
      moved,
      "2027test",
      author,
      { station: null, matchKey: null, teamNumber: null },
      2,
    );
    expect(back.station).toBeUndefined();
    expect(back.matchKey).toBeUndefined();
    expect(back.history.slice(3)).toMatchObject([
      { field: "match", from: "Q5", to: "Q4" },
      { field: "station", from: "B1", to: "R1" },
      { field: "team", from: 118, to: 971 },
    ]);
  });
});
