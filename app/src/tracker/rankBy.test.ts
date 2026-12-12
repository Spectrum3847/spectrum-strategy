import { describe, expect, it } from "vitest";
import {
  availableKeys,
  orderTeams,
  trackerFigure,
  trackerKeys,
} from "./rankBy";
import { gridField, makeData, spot } from "./tracker.fixture";

const heat = (cells: [number, number][]) => ({ heat: { teleop: cells } });
const shared = [spot(7, 2, 3), spot(8, 4, 3)];
const data = makeData(
  { 1: [], 2: [], 3: [], 4: [] },
  { field: gridField() },
  {
    1: {
      ...heat(shared),
      move: { cycles_per_match: 4.2 },
      lanes: { trench: 3, bump: 1, unseen: 0 },
      row: { matches: 10, neutral: 0.3 },
      defending: [
        { match: "qm1", target: 2 },
        { match: "qm2", target: 3 },
      ],
      dead: ["qm4"],
    },
    2: {
      ...heat(shared),
      move: { cycles_per_match: 6 },
      lanes: { trench: 0, bump: 0, unseen: 2 },
      row: { matches: 4, neutral: 0.5 },
    },
    3: { ...heat([spot(1, 1), spot(2, 2)]), dead: [] },
  },
);

describe("trackerFigure", () => {
  it("reads cycles, neutral time and trench use", () => {
    expect(trackerFigure(data, "cycles", null)(1)).toBe(4.2);
    expect(trackerFigure(data, "neutral", null)(2)).toBe(0.5);
    expect(trackerFigure(data, "trench", null)(1)).toBe(0.75);
  });

  it("has no trench figure without a single crossing", () => {
    expect(trackerFigure(data, "trench", null)(2)).toBeNull();
  });

  it("gives near opponents as a share of tracked matches", () => {
    expect(trackerFigure(data, "near", null)(1)).toBe(0.2);
    expect(trackerFigure(data, "near", null)(3)).toBeNull();
  });

  it("counts stuck matches, none being a figure of 0", () => {
    expect(trackerFigure(data, "dead", null)(1)).toBe(1);
    expect(trackerFigure(data, "dead", null)(3)).toBe(0);
  });

  it("gives null for a team the tracker lacks", () => {
    for (const key of trackerKeys) {
      expect(trackerFigure(data, key, 1)(999)).toBeNull();
    }
  });

  it("shares the auto completed over every routine", () => {
    const routines = makeData({
      1: [
        {
          name: "A",
          runs: [
            {
              match: "qm1",
              side: "depot",
              zone: "z",
              path: [],
              outcome: "completed",
            },
            {
              match: "qm2",
              side: "depot",
              zone: "z",
              path: [],
              outcome: "failed",
            },
          ],
        },
      ],
    });
    expect(trackerFigure(routines, "autoDone", null)(1)).toBe(0.5);
    expect(trackerFigure(data, "autoDone", null)(3)).toBeNull();
  });

  it("measures teleop overlap with our team, none for us or without a map", () => {
    const figure = trackerFigure(data, "overlap", 1);
    expect(figure(2)).toBeCloseTo(1, 5);
    expect(figure(3)).toBe(0);
    expect(figure(1)).toBeNull();
    expect(figure(4)).toBeNull();
    expect(trackerFigure(data, "overlap", null)(2)).toBeNull();
  });
});

describe("availableKeys", () => {
  it("offers overlap only with our team's teleop map", () => {
    expect(availableKeys(data, 1)).toContain("overlap");
    expect(availableKeys(data, 4)).not.toContain("overlap");
    expect(availableKeys(data, null)).not.toContain("overlap");
    expect(availableKeys(data, null)).toHaveLength(trackerKeys.length - 1);
  });
});

describe("orderTeams", () => {
  const figure = (t: number) => ({ 1: 5, 2: 9, 3: 5, 4: null })[t] ?? null;

  it("puts the highest first for a higher-is-better key, ties kept in order", () => {
    expect(orderTeams([1, 2, 3, 4], "cycles", figure, false)).toEqual([
      2, 1, 3, 4,
    ]);
  });

  it("puts the lowest first for overlap and stuck matches", () => {
    expect(orderTeams([1, 2, 3, 4], "overlap", figure, false)).toEqual([
      1, 3, 2, 4,
    ]);
  });

  it("reverses the order but keeps teams without data last", () => {
    expect(orderTeams([4, 1, 2, 3], "cycles", figure, true)).toEqual([
      1, 3, 2, 4,
    ]);
    expect(orderTeams([4, 1, 2, 3], "dead", figure, true)).toEqual([
      2, 1, 3, 4,
    ]);
  });
});
