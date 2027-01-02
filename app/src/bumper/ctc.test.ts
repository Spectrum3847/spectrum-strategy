import { describe, expect, it } from "vitest";
import { ctcLogProb } from "./ctc";

const log = (rows: number[][]) => rows.map((r) => r.map(Math.log));

describe("ctcLogProb", () => {
  it("sums every alignment of one character over two steps", () => {
    const lp = log([
      [0.4, 0.6],
      [0.3, 0.7],
    ]);
    const expected = 0.6 * 0.7 + 0.6 * 0.3 + 0.4 * 0.7;
    expect(Math.exp(ctcLogProb(lp, [1]))).toBeCloseTo(expected, 10);
  });

  it("needs a blank between a repeated character", () => {
    const lp = log([
      [0.2, 0.8],
      [0.2, 0.8],
    ]);
    expect(ctcLogProb(lp, [1, 1])).toBe(Number.NEGATIVE_INFINITY);
    const three = log([
      [0.2, 0.8],
      [0.2, 0.8],
      [0.2, 0.8],
    ]);
    expect(Math.exp(ctcLogProb(three, [1, 1]))).toBeCloseTo(
      0.8 * 0.2 * 0.8,
      10,
    );
  });

  it("scores an empty label as all blanks", () => {
    const lp = log([
      [0.5, 0.5],
      [0.25, 0.75],
    ]);
    expect(Math.exp(ctcLogProb(lp, []))).toBeCloseTo(0.5 * 0.25, 10);
  });

  it("gives minus infinity when there are no steps", () => {
    expect(ctcLogProb([], [1])).toBe(Number.NEGATIVE_INFINITY);
  });
});
