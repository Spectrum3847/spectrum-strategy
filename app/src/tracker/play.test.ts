import { describe, expect, it } from "vitest";
import { rankOf, zoneRows } from "./play";
import { makeData } from "./tracker.fixture";

const move = (cycles: number) => ({ move: { cycles_per_match: cycles } });
const data = makeData(
  { 1: [], 2: [], 3: [] },
  {},
  {
    1: {
      ...move(4),
      zones: {
        endgame: [0.5, 0.4, 0.1],
        auto: [0.6, 0.4, 0],
        "hub inactive": [0.2, 0.3, 0.5],
      },
    },
    2: move(6),
    3: move(2),
  },
);

describe("zoneRows", () => {
  it("lists the phases the team has, in game order", () => {
    const rows = zoneRows(data.teams.get(1) as never);
    expect(rows.map((r) => r.label)).toEqual([
      "Auto",
      "Own hub off",
      "Endgame",
    ]);
    expect(rows[1]).toMatchObject({ own: 0.2, neutral: 0.3, opp: 0.5 });
  });

  it("is empty without zone time", () => {
    expect(zoneRows(data.teams.get(2) as never)).toEqual([]);
  });
});

describe("rankOf", () => {
  const cycles = (t: { move: { cyclesPerMatch: number | null } | null }) =>
    t.move?.cyclesPerMatch ?? null;

  it("puts the highest figure first", () => {
    expect(rankOf(data, 2, cycles)).toEqual({ rank: 1, of: 3 });
    expect(rankOf(data, 1, cycles)).toEqual({ rank: 2, of: 3 });
    expect(rankOf(data, 3, cycles)).toEqual({ rank: 3, of: 3 });
  });

  it("is null for a team without the figure", () => {
    expect(rankOf(data, 9, cycles)).toBeNull();
  });
});
