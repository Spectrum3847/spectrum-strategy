import { describe, expect, it } from "vitest";
import { gridField, makeData, run, spot } from "./tracker.fixture";
import { autoFit, withUs } from "./withUs";

const heat = (cells: [number, number][]) => ({ heat: { teleop: cells } });
const here = [spot(7, 2, 3), spot(8, 4, 3)];
const data = makeData(
  { 1: [], 2: [], 3: [], 4: [], 5: [] },
  { field: gridField() },
  {
    1: heat(here),
    2: heat(here),
    3: heat([spot(1, 1), spot(2, 2)]),
    4: heat([spot(7, 2, 3), spot(1, 1, 3)]),
  },
);

describe("withUs", () => {
  it("ranks a team's overlap against the event's other teams", () => {
    const found = withUs(data, 3, 1);
    expect(found?.overlap).toBe(0);
    expect(found?.of).toBe(2);
    expect(found?.lowerThan).toBe(1);
    expect(withUs(data, 2, 1)?.lowerThan).toBe(0);
  });

  it("says a team has no teleop map without ranking it", () => {
    expect(withUs(data, 5, 1)).toEqual({
      overlap: null,
      lowerThan: null,
      of: 3,
      autos: null,
    });
  });

  it("has nothing for our own team, no team number or no map of ours", () => {
    expect(withUs(data, 1, 1)).toBeNull();
    expect(withUs(data, 2, null)).toBeNull();
    expect(withUs(data, 2, 5)).toBeNull();
    expect(withUs(data, 999, 1)).toBeNull();
  });
});

describe("autoFit", () => {
  const autos = makeData({
    1: [
      {
        name: "A",
        runs: [run("qm1", "depot", "Depot Trench", [2, 7], [8, 7])],
      },
    ],
    2: [
      {
        name: "A",
        runs: [run("qm2", "depot", "Depot Trench", [2, 1], [8, 1])],
      },
    ],
    3: [
      {
        name: "A",
        runs: [run("qm3", "outpost", "Outpost Trench", [2, 1], [8, 1])],
      },
    ],
  });

  it("counts a team's autos that run beside one of ours with no clash", () => {
    expect(autoFit(autos, 3, 1)).toEqual({ ok: 1, of: 1 });
  });

  it("does not count an auto from our start spot", () => {
    expect(autoFit(autos, 2, 1)).toEqual({ ok: 0, of: 1 });
  });

  it("has nothing for our own team or a team without autos", () => {
    expect(autoFit(autos, 1, 1)).toBeNull();
    expect(autoFit(autos, 9, 1)).toBeNull();
  });
});
