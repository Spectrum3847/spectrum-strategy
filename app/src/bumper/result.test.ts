import { describe, expect, it } from "vitest";
import {
  type BumperResult,
  bumperLine,
  isCurrent,
  MODEL_VERSION,
} from "./result";

const result = (over: Partial<BumperResult> = {}): BumperResult => ({
  ok: true,
  team: 4611,
  legibility: 0.8,
  best: 4611,
  bestLegibility: 0.8,
  at: 1,
  v: MODEL_VERSION,
  ...over,
});

describe("bumperLine", () => {
  it("says the bumper reads the team when confirmed", () => {
    expect(bumperLine(result(), false, true)).toEqual({
      kind: "ok",
      text: "Bumper reads 4611",
    });
    expect(bumperLine(result(), false, false)?.kind).toBe("ok");
  });

  it("says checking while a check runs", () => {
    expect(bumperLine(null, true, true)).toEqual({
      kind: "busy",
      text: "Checking the bumper",
    });
  });

  it("says could not read, neutrally, only on a view that shows a bumper", () => {
    const miss = result({ ok: false, best: 2222, bestLegibility: 0.95 });
    expect(bumperLine(miss, false, true)).toEqual({
      kind: "none",
      text: "Couldn't read a bumper number",
    });
    expect(bumperLine(miss, false, false)).toBeNull();
  });

  it("says nothing without a current result", () => {
    expect(bumperLine(null, false, true)).toBeNull();
    expect(bumperLine(result({ v: "older" }), false, true)).toBeNull();
  });

  it("never mentions a wrong team", () => {
    const miss = result({ ok: false, best: 2222, bestLegibility: 0.95 });
    expect(bumperLine(miss, false, true)?.text).not.toMatch(/2222|wrong/i);
  });
});

describe("isCurrent", () => {
  it("is true only for this model version", () => {
    expect(isCurrent(result())).toBe(true);
    expect(isCurrent(result({ v: "older" }))).toBe(false);
    expect(isCurrent(null)).toBe(false);
  });
});
