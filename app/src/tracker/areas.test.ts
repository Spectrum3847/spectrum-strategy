import { describe, expect, it } from "vitest";
import { areaFacts, oftenNear } from "./areas";
import { gridField, makeData, spot } from "./tracker.fixture";

const cells = [spot(7, 2, 3), spot(8, 4, 3), spot(9, 6, 3), spot(1, 1)];
const near = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    match: `qm${i + 1}`,
    target: "1",
    near2m: 0.4,
    oppZone: 0.5,
  }));
const data = makeData(
  { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] },
  { field: gridField() },
  {
    1: { heat: { teleop: cells } },
    2: { heat: { teleop: cells } },
    3: { heat: { teleop: [spot(14, 2)] } },
    4: {
      defending: near(oftenNear),
      row: { matches: 9 },
      heat: { teleop: [spot(3, 5)] },
    },
    5: { defending: near(1), heat: { teleop: [spot(4, 6)] } },
    6: { heat: { teleop: [spot(14, 7)] } },
  },
);

describe("areaFacts", () => {
  it("finds the busiest pair of our robots", () => {
    const facts = areaFacts(data, [1, 2, 3], [4, 5, 6]);
    expect([facts.pair?.a, facts.pair?.b]).toEqual([1, 2]);
    expect(facts.pair?.crowded).toBe(true);
  });

  it("names opponents near opponents often enough, and no others", () => {
    const facts = areaFacts(data, [1, 2, 3], [4, 5, 6]);
    expect(facts.often).toEqual([{ team: 4, matches: oftenNear, of: 9 }]);
  });

  it("has no pair when fewer than two of ours have a map", () => {
    expect(areaFacts(data, [1, 9, 10], [6]).pair).toBeNull();
  });
});
