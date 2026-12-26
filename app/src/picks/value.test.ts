import { describe, expect, it } from "vitest";
import { noFacts, type TeamFacts } from "./facts";
import { minMatches, slotValue, stepOf, weightsFor } from "./value";

const facts = (
  auto: number,
  teleop: number,
  endgame: number,
  over: Partial<TeamFacts> = {},
): TeamFacts => ({
  ...noFacts,
  matches: 5,
  points: { auto, teleop, endgame },
  ...over,
});

describe("slotValue", () => {
  const f = facts(10, 20, 30);

  it("weights auto, teleop and endgame by slot for every season together", () => {
    expect(slotValue(f, "first", null)).toBe(10 + 20 + 15);
    expect(slotValue(f, "second", null)).toBe(5 + 20 + 7.5);
    expect(slotValue(f, "first", 2025)).toBe(slotValue(f, "first", null));
  });

  it("counts only teleop for a second pick in 2026", () => {
    expect(slotValue(f, "first", 2026)).toBeCloseTo(9 + 20 + 18, 5);
    expect(slotValue(f, "second", 2026)).toBe(20);
  });

  it("is null before enough matches or with no figures", () => {
    expect(
      slotValue(facts(1, 1, 1, { matches: minMatches - 1 }), "first", null),
    ).toBeNull();
    expect(slotValue({ ...noFacts, matches: 9 }, "first", null)).toBeNull();
    const noShows = facts(1, 1, 1, { played: minMatches - 1 });
    expect(slotValue(noShows, "first", null)).toBeNull();
    expect(slotValue(undefined, "second", null)).toBeNull();
  });

  it("names why the weights are what they are", () => {
    expect(weightsFor(2026).note).toMatch(/2026/);
    expect(weightsFor(null).note).toMatch(/every past season/);
  });
});

describe("stepOf", () => {
  it("is one standard deviation of the slot value over scouted teams", () => {
    const all = new Map(
      [10, 20, 30, 40].map((t, i) => [i + 1, facts(0, t, 0)]),
    );
    expect(stepOf(all, "second", null)).toBeCloseTo(Math.sqrt(125), 5);
  });

  it("is 1 with fewer than four valued teams", () => {
    const all = new Map([
      [1, facts(0, 10, 0)],
      [2, facts(0, 30, 0)],
      [3, noFacts],
    ]);
    expect(stepOf(all, "first", null)).toBe(1);
  });

  it("is 1 when every team has the same value", () => {
    const all = new Map([1, 2, 3, 4].map((t) => [t, facts(0, 10, 0)] as const));
    expect(stepOf(all, "first", null)).toBe(1);
  });
});
