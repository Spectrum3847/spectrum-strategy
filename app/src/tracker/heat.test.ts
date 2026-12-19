import { describe, expect, it } from "vitest";
import type { Grid } from "./data";
import {
  against,
  cellRect,
  dense,
  heatLevels,
  levelsOf,
  overlapOf,
  sharedMap,
  squaresPath,
} from "./heat";
import { gridField, makeData, spot } from "./tracker.fixture";

const grid: Grid = { rows: 17, cols: 34, cell: 0.5, avg: [] };
const field = makeData({}, { field: gridField() }).field;

describe("dense", () => {
  it("scales a map to sum to 1", () => {
    const map = dense([spot(1, 1, 3), spot(5, 2, 1)], grid);
    expect(map?.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    expect(map?.[spot(1, 1)[0]]).toBeCloseTo(0.75, 5);
  });

  it("is null without time in it", () => {
    expect(dense(undefined, grid)).toBeNull();
    expect(dense([], grid)).toBeNull();
  });

  it("ignores a cell outside the grid", () => {
    const map = dense([[17 * 34 + 5, 9], spot(1, 1)], grid);
    expect(map?.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  });
});

describe("levelsOf", () => {
  it("gives the busiest cell the top level and drops the faintest", () => {
    const levels = levelsOf([1, 0.5, 0.02, 0]);
    expect(levels.get(heatLevels)).toEqual([0]);
    expect([...levels.values()].flat().sort()).toEqual([0, 1]);
  });

  it("keeps a quiet cell visible beside a busy one", () => {
    expect(levelsOf([1, 0.1]).get(1)).toEqual([1]);
  });

  it("uses a shared max so two maps share a scale", () => {
    const own = levelsOf([0.5, 0.25], 1);
    expect(own.get(heatLevels)).toBeUndefined();
  });

  it("is empty for an empty map", () => {
    expect(levelsOf([0, 0]).size).toBe(0);
  });
});

describe("cellRect", () => {
  const cell = spot(2, 1)[0];
  it("keeps a red view's x and flips y", () => {
    const r = cellRect(cell, grid, field, "red");
    expect(r.x).toBeCloseTo(2, 5);
    expect(r.y).toBeCloseTo(field.W - 1 - 0.5, 5);
  });

  it("mirrors x for a blue view", () => {
    const r = cellRect(cell, grid, field, "blue");
    expect(r.x).toBeCloseTo(field.L - 2 - 0.5, 5);
    expect(r.y).toBeCloseTo(1, 5);
  });
});

describe("squaresPath", () => {
  it("draws one square per cell", () => {
    const d = squaresPath([spot(0, 0)[0], spot(1, 0)[0]], grid, field, "blue");
    expect(d.match(/M/g)).toHaveLength(2);
    expect(d).toContain("h0.5v0.5h-0.5z");
  });
});

describe("against", () => {
  it("splits the difference into more and less on one scale", () => {
    const a = new Float32Array([0.6, 0.2, 0.2]);
    const b = new Float32Array([0.2, 0.4, 0.4]);
    const d = against(a, b);
    expect(d.more[0]).toBeCloseTo(0.4, 5);
    expect(d.less[1]).toBeCloseTo(0.2, 5);
    expect(d.max).toBeCloseTo(0.4, 5);
  });
});

describe("overlapOf and sharedMap", () => {
  const a = new Float32Array([0.5, 0.5, 0]);
  const b = new Float32Array([0.5, 0, 0.5]);

  it("sums the smaller share of each cell", () => {
    expect(overlapOf(a, b)).toBeCloseTo(0.5, 5);
    expect(overlapOf(a, a)).toBeCloseTo(1, 5);
  });

  it("is 0 for robots that never share a cell", () => {
    expect(overlapOf(new Float32Array([1, 0]), new Float32Array([0, 1]))).toBe(
      0,
    );
  });

  it("marks cells two robots share", () => {
    const shared = sharedMap([a, b, new Float32Array([0, 0, 1])]);
    expect(Array.from(shared)).toEqual([0.5, 0, 0.5]);
  });
});
