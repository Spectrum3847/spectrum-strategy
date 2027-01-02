import { describe, expect, it } from "vitest";
import { chartNames, quantile } from "./AnalysisPage";

describe("analysis quantiles", () => {
  it("interpolates quartiles and handles a single match", () => {
    expect(quantile([10, 20, 30, 40], 0.25)).toBe(17.5);
    expect(quantile([10, 20, 30, 40], 0.5)).toBe(25);
    expect(quantile([12], 0.75)).toBe(12);
  });
});

describe("chart names", () => {
  const ranked = [9, 8, 7, 6, 5, 4, 3].map((team) => ({ team }));
  it("names the top five and our team", () => {
    expect([...chartNames(ranked, 3)]).toEqual([9, 8, 7, 6, 5, 3]);
    expect([...chartNames(ranked, 8)]).toEqual([9, 8, 7, 6, 5]);
    expect([...chartNames(ranked, null)]).toEqual([9, 8, 7, 6, 5]);
  });
});
