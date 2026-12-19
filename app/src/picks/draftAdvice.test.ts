import { describe, expect, it } from "vitest";
import {
  depthOf,
  passed,
  pickNumber,
  slotNote,
  standIns,
  valueSlot,
} from "./draftAdvice";
import { noFacts, type TeamFacts } from "./facts";

const team = (teleop: number, over: Partial<TeamFacts> = {}): TeamFacts => ({
  ...noFacts,
  matches: 6,
  points: { auto: 0, teleop, endgame: 0 },
  ...over,
});

describe("pick number", () => {
  it("follows the robots an alliance has", () => {
    expect([1, 2, 3, 4].map(pickNumber)).toEqual([1, 2, 3, 3]);
    expect([1, 2, 3].map((n) => valueSlot(pickNumber(n)))).toEqual([
      "first",
      "second",
      "second",
    ]);
  });

  it("has a note for each pick", () => {
    expect(slotNote(1, 2026, null)).toMatch(/^First pick/);
    expect(slotNote(2, 2026, null)).toContain("only its teleop counts");
    expect(slotNote(3, 2026, 254)).toContain("team 254");
  });
});

describe("depth", () => {
  it("is deep from 65 teams or in a three round draft, small to 40", () => {
    expect(depthOf(65, 2).level).toBe("deep");
    expect(depthOf(50, 3).level).toBe("deep");
    expect(depthOf(40, 2).level).toBe("shallow");
    expect(depthOf(41, 2).level).toBe("middle");
  });
});

describe("passed", () => {
  const all = new Map(
    [10, 20, 30, 40].map((v, i) => [i + 1, team(v)] as const),
  );

  it("names the best value left when it is a quarter step above the next listed team", () => {
    const found = passed([1, 4, 2], all, 2, null);
    expect(found?.team).toBe(4);
    expect(found?.steps).toBeCloseTo(30 / Math.sqrt(125), 5);
  });

  it("is null when the next listed team is the best, or the gap is small", () => {
    expect(passed([4, 1], all, 2, null)).toBeNull();
    const close = new Map([...all, [5, team(40.2)] as const]);
    expect(passed([4, 5], close, 2, null)).toBeNull();
  });

  it("is null when the next listed team has no value", () => {
    expect(passed([9, 4], all, 2, null)).toBeNull();
    expect(passed([], all, 2, null)).toBeNull();
  });
});

describe("stand-ins", () => {
  const all = new Map<number, TeamFacts>([
    [1, team(30)],
    [2, team(50)],
    [3, team(20)],
    [4, team(32, { defenseShare: 0.5 })],
    [5, team(31)],
    [6, noFacts],
  ]);

  it("puts the same job first, the closest value at or above, then lower ones", () => {
    expect(standIns(1, [2, 3, 4, 5, 6], all, null)).toEqual([5, 2, 3, 4, 6]);
  });

  it("keeps the order when the second pick has no value", () => {
    expect(standIns(6, [3, 2], all, null)).toEqual([3, 2]);
    expect(standIns(99, [3, 2], all, null)).toEqual([3, 2]);
  });
});
