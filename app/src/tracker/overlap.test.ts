import { describe, expect, it } from "vitest";
import {
  alliancePairs,
  allPairs,
  crowdedShare,
  pairOverlap,
  rankAmong,
  sharedPlace,
} from "./overlap";
import { gridField, makeData, spot } from "./tracker.fixture";

const heat = (cells: [number, number][]) => ({ heat: { teleop: cells } });
const neutral = [spot(7, 2, 3), spot(8, 4, 3), spot(9, 6, 3), spot(1, 1)];
const data = makeData(
  { 1: [], 2: [], 3: [], 4: [], 5: [] },
  { field: gridField() },
  {
    1: heat(neutral),
    2: heat(neutral),
    3: heat([spot(1, 1), spot(2, 2), spot(1, 3)]),
    4: heat([spot(14, 2), spot(15, 4)]),
  },
);

describe("pairOverlap", () => {
  it("is 1 for identical maps and 0 for maps that never meet", () => {
    expect(pairOverlap(data, 1, 2, "teleop")).toBeCloseTo(1, 5);
    expect(pairOverlap(data, 3, 4, "teleop")).toBe(0);
  });

  it("is null for a team without that map", () => {
    expect(pairOverlap(data, 1, 5, "teleop")).toBeNull();
    expect(pairOverlap(data, 1, 2, "auto")).toBeNull();
  });
});

describe("allPairs and rankAmong", () => {
  it("lists every pair with data, smallest first", () => {
    const pairs = allPairs(data, "teleop");
    expect(pairs).toHaveLength(6);
    expect(pairs).toEqual([...pairs].sort((a, b) => a - b));
    expect(pairs.at(-1)).toBeCloseTo(1, 5);
  });

  it("gives the share of pairs that overlap less", () => {
    expect(rankAmong([0, 0, 0.5, 1], 0.5)).toBe(0.5);
    expect(rankAmong([0, 0, 0.5, 1], 1)).toBe(0.75);
    expect(rankAmong([0, 0, 0.5, 1], 0)).toBe(0);
    expect(rankAmong([], 0.3)).toBe(0);
  });
});

describe("sharedPlace", () => {
  it("names the zone holding most of the shared time", () => {
    expect(sharedPlace(data, 1, 2, "teleop")).toBe("neutral zone");
    const own = makeData(
      { 1: [], 2: [] },
      { field: gridField() },
      { 1: heat([spot(1, 1), spot(2, 2)]), 2: heat([spot(1, 1), spot(2, 2)]) },
    );
    expect(sharedPlace(own, 1, 2, "teleop")).toBe("own zone");
  });
});

describe("alliancePairs", () => {
  it("ranks pairs against the event and flags the crowded ones", () => {
    const pairs = alliancePairs(data, [1, 2, 4, 5], "teleop");
    expect(pairs.map((p) => [p.a, p.b])).toEqual([
      [1, 2],
      [1, 4],
      [2, 4],
    ]);
    expect(pairs[0]?.crowded).toBe(true);
    expect(pairs[0]?.rank).toBeGreaterThanOrEqual(crowdedShare);
    expect(pairs[1]?.crowded).toBe(false);
    expect(pairs[1]?.place).toBeNull();
  });
});
