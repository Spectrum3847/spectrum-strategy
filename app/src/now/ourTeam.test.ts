import { describe, expect, it } from "vitest";
import bundled from "../../../assets/scout_config_default.json";
import type { EventEntry } from "../data/parse";
import { parseConfig } from "../scout/config";
import { emptyRow, type TeamRow } from "../teams/rows";
import { ourSoFar, points, topScouted } from "./ourTeam";

const config = parseConfig(bundled);

const entry = (
  team: number,
  n: number,
  values: Record<string, unknown>,
): EventEntry => ({
  id: `${team}-${n}`,
  teamNumber: team,
  alliance: "Red",
  tbaMatchKey: `2027test_qm${n}`,
  scoutName: "Scout A",
  updatedAt: "2027-03-01T10:00:00.000Z",
  fieldValues: values,
});

describe("ourSoFar", () => {
  const entries = [
    entry(1111, 1, { autoFuelScored: 4, teleopFuelScored: 10 }),
    entry(1111, 2, { autoFuelScored: 6, teleopFuelScored: 20 }),
    entry(2222, 1, { autoFuelScored: 100, teleopFuelScored: 100 }),
  ];

  it("reads only our team's matches, with the points of each by phase", () => {
    const out = ourSoFar(config, entries, 1111);
    expect(out.matches).toBe(2);
    expect(out.best).toBe(26);
    expect(out.bars.map((b) => [b.key, b.auto, b.teleop, b.total])).toEqual([
      ["2027test_qm1", 4, 10, 14],
      ["2027test_qm2", 6, 20, 26],
    ]);
    expect(out.reliability).toEqual({ ok: 2, of: 2 });
    expect(out.typical).not.toBeNull();
  });

  it("is empty for a team nobody scouted", () => {
    expect(ourSoFar(config, entries, 9999)).toEqual({
      matches: 0,
      typical: null,
      best: null,
      reliability: null,
      bars: [],
    });
  });
});

describe("topScouted", () => {
  const row = (team: number, total: number | null): TeamRow => ({
    ...emptyRow(team),
    total,
  });

  it("takes the five highest, ties to the lower number, and skips unscouted", () => {
    const rows = [
      row(7, 10),
      row(1, 30),
      row(2, null),
      row(3, 20),
      row(4, 20),
      row(5, 5),
      row(6, 40),
    ];
    expect(topScouted(rows).map((r) => r.team)).toEqual([6, 1, 3, 4, 7]);
  });
});

describe("points", () => {
  it("shows a dash for nothing", () => {
    expect(points(null)).toBe("--");
    expect(points(12.34)).toBe("12.3");
  });
});
