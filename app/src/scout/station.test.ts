import { describe, expect, it } from "vitest";
import { parseShifts } from "./credit";
import type { SavedRef, ScheduledMatch } from "./schedule";
import { comingUp, missedAt } from "./station";

const qm = (n: number, played: boolean): ScheduledMatch => ({
  key: `2027test_qm${n}`,
  compLevel: "qm",
  matchNumber: n,
  red: [10 * n + 1, 10 * n + 2, 10 * n + 3],
  blue: [10 * n + 4, 10 * n + 5, 10 * n + 6],
  redScore: played ? 20 : -1,
  blueScore: played ? 15 : -1,
});

const upTo = (last: number, total = 12) =>
  Array.from({ length: total }, (_, i) => qm(i + 1, i + 1 <= last));

const ref = (n: number, station: string): SavedRef => ({
  tbaMatchKey: `2027test_qm${n}`,
  station,
});

const shifts = parseShifts({
  roster: [{ uid: "a", name: "Ada" }],
  rotations: [
    { uid: "a", shifts: [{ startMatch: 1, endMatch: 6, station: "R1" }] },
  ],
});

describe("comingUp", () => {
  it("lists five matches from the next one, with team and scheduled scout", () => {
    const rows = comingUp({
      station: "R1",
      schedule: upTo(3),
      saved: [ref(1, "R1"), ref(2, "R1"), ref(3, "R1")],
      shifts,
    });
    expect(rows).toEqual([
      { matchNumber: 4, team: 41, scout: "Ada" },
      { matchNumber: 5, team: 51, scout: "Ada" },
      { matchNumber: 6, team: 61, scout: "Ada" },
      { matchNumber: 7, team: 71, scout: null },
      { matchNumber: 8, team: 81, scout: null },
    ]);
  });

  it("starts after the furthest match this station saved", () => {
    const rows = comingUp({
      station: "B2",
      schedule: upTo(3),
      saved: [ref(1, "B2"), ref(2, "B2"), ref(4, "B2")],
      shifts: null,
    });
    expect(rows.map((r) => r.matchNumber)).toEqual([5, 6, 7, 8, 9]);
    expect(rows[0]).toEqual({ matchNumber: 5, team: 55, scout: null });
  });

  it("starts at the first match with nothing saved, and ends at the schedule", () => {
    const rows = comingUp({
      station: "R3",
      schedule: upTo(0, 3),
      saved: [],
      shifts: null,
    });
    expect(rows.map((r) => r.matchNumber)).toEqual([1, 2, 3]);
  });

  it("is empty for an unknown station or no schedule", () => {
    expect(
      comingUp({ station: "?", schedule: upTo(2), saved: [], shifts: null }),
    ).toEqual([]);
    expect(
      comingUp({ station: "R1", schedule: [], saved: [], shifts: null }),
    ).toEqual([]);
  });
});

describe("missedAt", () => {
  it("lists played matches this station has no entry for", () => {
    const missed = missedAt({
      station: "R1",
      schedule: upTo(5),
      saved: [ref(1, "R1"), ref(3, "R1"), ref(4, "R2")],
    });
    expect(missed.total).toBe(3);
    expect(missed.rows).toEqual([
      { matchNumber: 2, team: 21 },
      { matchNumber: 4, team: 41 },
      { matchNumber: 5, team: 51 },
    ]);
  });

  it("counts another scout's entry at the same station", () => {
    const missed = missedAt({
      station: "R1",
      schedule: upTo(2),
      saved: [ref(1, "r1")],
    });
    expect(missed.rows.map((r) => r.matchNumber)).toEqual([2]);
  });

  it("shows the latest eight and keeps the full count", () => {
    const missed = missedAt({ station: "R1", schedule: upTo(12), saved: [] });
    expect(missed.total).toBe(12);
    expect(missed.rows.map((r) => r.matchNumber)).toEqual([
      5, 6, 7, 8, 9, 10, 11, 12,
    ]);
  });

  it("is empty before a match is played or for an unknown station", () => {
    expect(
      missedAt({ station: "R1", schedule: upTo(0), saved: [] }).total,
    ).toBe(0);
    expect(missedAt({ station: "?", schedule: upTo(3), saved: [] }).total).toBe(
      0,
    );
  });
});
