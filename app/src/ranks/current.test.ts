import { describe, expect, it } from "vitest";
import type { AllianceFuel } from "../data/tbaBreakdown";
import { currentRp, playedCounts, type QualMatch } from "./current";
import { effectiveRules } from "./limits";

const rules = effectiveRules([]);

const match = (
  n: number,
  red: number[],
  blue: number[],
  redScore: number | null,
  blueScore: number | null,
): QualMatch => ({
  key: `2027test_qm${n}`,
  number: n,
  red,
  blue,
  redScore,
  blueScore,
});

const teams = [1, 2, 3, 4, 5, 6];

describe("currentRp counted from results", () => {
  it("gives 3 for a win, 1 for a tie and the bonuses TBA flagged", () => {
    const matches = [
      match(1, [1, 2, 3], [4, 5, 6], 50, 40),
      match(2, [1, 2, 3], [4, 5, 6], 30, 30),
      match(3, [1, 2, 3], [4, 5, 6], null, null),
    ];
    const official: AllianceFuel[] = [
      {
        matchKey: "2027test_qm1",
        alliance: "red",
        teams: [1, 2, 3],
        count: 120,
        flags: { energizedAchieved: true },
      },
      {
        matchKey: "2027test_qm1",
        alliance: "blue",
        teams: [4, 5, 6],
        count: 20,
        flags: { energizedAchieved: false },
      },
    ];
    const out = currentRp(teams, matches, [], official, rules);
    expect(out.source).toBe("counted");
    expect(out.rp.get(1)).toBe(3 + 1 + 1);
    expect(out.rp.get(4)).toBe(0 + 1);
    expect(out.games.get(1)).toBe(2);
  });

  it("gives a surrogate nothing and a disqualified team a match with no RP", () => {
    const out = currentRp(
      teams,
      [
        {
          ...match(1, [1, 2, 3], [4, 5, 6], 50, 40),
          surrogates: [1],
          dq: [2],
        },
      ],
      [],
      [],
      rules,
    );
    expect([1, 2, 3].map((t) => out.rp.get(t))).toEqual([0, 0, 3]);
    expect([1, 2, 3].map((t) => out.games.get(t) ?? 0)).toEqual([0, 1, 1]);
  });

  it("names the bonuses a played match gave nothing for", () => {
    const out = currentRp(
      teams,
      [match(1, [1, 2, 3], [4, 5, 6], 50, 40)],
      [],
      [],
      rules,
    );
    expect(out.unknownBonus.sort()).toEqual([
      "energized",
      "supercharged",
      "traversal",
    ]);
    expect(out.rp.get(1)).toBe(3);
  });

  it("reads a bonus from the fuel count when TBA sends no flag", () => {
    const official: AllianceFuel = {
      matchKey: "2027test_qm1",
      alliance: "red",
      teams: [1, 2, 3],
      count: 150,
    };
    const out = currentRp(
      teams,
      [match(1, [1, 2, 3], [4, 5, 6], 50, 40)],
      [],
      [official],
      rules,
    );
    expect(out.rp.get(1)).toBe(4);
  });
});

describe("currentRp from TBA's ranking", () => {
  it("multiplies the ranking score by matches played", () => {
    const rankings = [
      {
        team: 1,
        rank: 1,
        wins: 1,
        losses: 0,
        ties: 0,
        rankScore: 2.5,
        played: 2,
      },
      {
        team: 4,
        rank: 2,
        wins: 0,
        losses: 1,
        ties: 0,
        rankScore: 1,
        played: 2,
      },
    ];
    const out = currentRp(
      teams,
      [match(1, [1, 2, 3], [4, 5, 6], 50, 40)],
      rankings,
      [],
      rules,
    );
    expect(out.source).toBe("tba");
    expect(out.rp.get(1)).toBe(5);
    expect(out.rp.get(4)).toBe(2);
    expect(out.rp.get(2)).toBe(0);
  });

  it("does not expect TBA to count a surrogate's match", () => {
    const rankings = [
      {
        team: 1,
        rank: 1,
        wins: 0,
        losses: 0,
        ties: 0,
        rankScore: 0,
        played: 0,
      },
    ];
    const out = currentRp(
      teams,
      [{ ...match(1, [1, 2, 3], [4, 5, 6], 50, 40), surrogates: [1] }],
      rankings,
      [],
      rules,
    );
    expect(out.source).toBe("tba");
  });

  it("counts from results while TBA's ranking lags a posted result", () => {
    const rankings = [
      {
        team: 1,
        rank: 1,
        wins: 0,
        losses: 0,
        ties: 0,
        rankScore: 0,
        played: 0,
      },
    ];
    const out = currentRp(
      teams,
      [match(1, [1, 2, 3], [4, 5, 6], 50, 40)],
      rankings,
      [],
      rules,
    );
    expect(out.source).toBe("counted");
    expect(out.rp.get(1)).toBe(3);
  });

  it("counts from results while no ranking has a score", () => {
    const rankings = [{ team: 1, rank: 1, wins: 1, losses: 0, ties: 0 }];
    const out = currentRp(
      teams,
      [match(1, [1, 2, 3], [4, 5, 6], 50, 40)],
      rankings,
      [],
      rules,
    );
    expect(out.source).toBe("counted");
  });
});

describe("playedCounts", () => {
  it("counts only played matches", () => {
    const games = playedCounts([
      match(1, [1, 2, 3], [4, 5, 6], 1, 0),
      match(2, [1, 2, 3], [4, 5, 6], null, null),
    ]);
    expect(games.get(1)).toBe(1);
    expect(games.get(9)).toBeUndefined();
  });
});
