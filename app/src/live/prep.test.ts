import { describe, expect, it } from "vitest";
import { briefHref, pillHidden, pillOf, prepLinkLabel } from "./prep";
import { checkpoints, type Phase } from "./timing";

const key = "2027test_qm30";

describe("pillHidden", () => {
  it("hides on Now", () => {
    expect(pillHidden("/", key)).toBe(true);
  });

  it("hides on the match's own page only", () => {
    expect(pillHidden(`/matches/${key}`, key)).toBe(true);
    expect(pillHidden(`/matches/${key.toUpperCase()}/`, key)).toBe(true);
    expect(pillHidden("/matches/2027test_qm31", key)).toBe(false);
    expect(pillHidden("/matches", key)).toBe(false);
    expect(pillHidden("/teams/3847", key)).toBe(false);
  });

  it("shows on a path that cannot be decoded", () => {
    expect(pillHidden("/matches/%E0%A4%A", key)).toBe(false);
  });
});

describe("pillOf", () => {
  const phase = (step: number, until: number | null): Phase => ({
    step,
    next: checkpoints[step + 1]?.key ?? null,
    until,
  });

  it("counts down to prep and opens the match page", () => {
    expect(pillOf(key, phase(-1, 125_000), "due")).toEqual({
      label: "Q30",
      line: "Start prep in 2:05",
      brief: "unknown",
      href: "/matches/2027test_qm30",
    });
  });

  it("says the brief is due in the prep window and opens it", () => {
    expect(pillOf(key, phase(0, 60_000), "due")).toEqual({
      label: "Q30",
      line: "Queue in 1:00",
      brief: "due",
      href: briefHref(key),
    });
  });

  it("says the brief is ready", () => {
    expect(pillOf(key, phase(2, 60_000), "ready").brief).toBe("ready");
  });

  it("keeps the brief state out of the pill outside the prep window", () => {
    expect(pillOf(key, phase(4, null), "due").brief).toBe("unknown");
  });

  it("says when a checkpoint is due or unknown", () => {
    expect(pillOf(key, phase(3, -5), "ready").line).toBe("Start due");
    expect(pillOf(key, phase(-1, null), "due").line).toBe("Start prep next");
  });

  it("says the match started", () => {
    expect(pillOf(key, phase(4, null), "ready").line).toBe("Match started");
  });
});

describe("links", () => {
  it("names the prep link after the match", () => {
    expect(prepLinkLabel(key)).toBe("Prep Q30");
    expect(briefHref(key)).toBe("/matches/2027test_qm30?tab=brief");
  });
});
