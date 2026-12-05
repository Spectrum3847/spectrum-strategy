import { describe, expect, it } from "vitest";
import { bestTeam, digitLogProbs } from "./candidates";

function spell(text: string, sharp = 0.9) {
  const classes = 12;
  const steps: number[][] = [];
  const row = (hot: number) =>
    Array.from({ length: classes }, (_, c) =>
      c === hot ? sharp : (1 - sharp) / (classes - 1),
    );
  for (const ch of text) {
    steps.push(row(Number(ch) + 1), row(0));
  }
  return steps;
}

const keep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const lp = (steps: number[][]) =>
  digitLogProbs(steps.flat(), steps.length, 12, keep);

describe("digitLogProbs", () => {
  it("renormalises over the kept columns and ignores the rest", () => {
    const rows = lp([
      [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 5],
    ]);
    const sum = (rows[0] ?? []).reduce((a, v) => a + Math.exp(v), 0);
    expect(sum).toBeCloseTo(1, 6);
    expect(Math.exp(rows[0]?.[3] ?? 0)).toBeCloseTo(1 / 11, 6);
  });
});

describe("bestTeam", () => {
  const teams = [1111, 4611, 461, 3847];

  it("picks the team the crop spells, with high legibility", () => {
    const r = bestTeam(lp(spell("4611")), teams);
    expect(r.team).toBe(4611);
    expect(r.legibility).toBeGreaterThan(0.5);
  });

  it("is not fooled by a team that is a prefix of the number", () => {
    expect(bestTeam(lp(spell("461")), teams).team).toBe(461);
  });

  it("reads a flat, unreadable crop as low legibility", () => {
    const flat = Array.from({ length: 8 }, () =>
      Array.from({ length: 12 }, () => 1 / 12),
    );
    expect(bestTeam(lp(flat), teams).legibility).toBeLessThan(0.3);
  });

  it("returns no team for an empty list", () => {
    expect(bestTeam(lp(spell("4611")), [])).toEqual({
      team: null,
      legibility: 0,
    });
  });
});
