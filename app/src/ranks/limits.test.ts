import { describe, expect, it } from "vitest";
import type { AllianceFuel } from "../data/tbaBreakdown";
import { achieved, effectiveRules, learnLimit, minEachWay } from "./limits";
import { rankRules } from "./rules";

const energized = rankRules.bonuses[0];
const traversal = rankRules.bonuses[2];
if (!energized || !traversal) throw new Error("rules changed");

const alliance = (
  count: number,
  extra: Partial<AllianceFuel> = {},
): AllianceFuel => ({
  matchKey: "2027test_qm1",
  alliance: "red",
  teams: [1, 2, 3],
  count,
  ...extra,
});

const withFlag = (count: number, got: boolean) =>
  alliance(count, { flags: { energizedAchieved: got } });

describe("achieved", () => {
  it("trusts TBA's flag over the value", () => {
    expect(achieved(withFlag(10, true), energized)).toBe(true);
    expect(achieved(withFlag(500, false), energized)).toBe(false);
  });

  it("falls back to the value against the limit", () => {
    expect(achieved(alliance(100), energized)).toBe(true);
    expect(achieved(alliance(99), energized)).toBe(false);
    expect(achieved(alliance(0, { climbPoints: 50 }), traversal)).toBe(true);
  });

  it("is unknown with no flag and no value", () => {
    expect(achieved(alliance(0), traversal)).toBeNull();
  });
});

describe("learnLimit", () => {
  const eachWay = (high: number[], low: number[]) => [
    ...high.map((c) => withFlag(c, true)),
    ...low.map((c) => withFlag(c, false)),
  ];

  it("takes the smallest value that got the bonus", () => {
    const found = learnLimit(
      eachWay([140, 150, 160, 170], [60, 70, 80, 90]),
      energized,
    );
    expect(found).toEqual({ threshold: 140, highestMiss: 90, sample: 8 });
  });

  it("needs four alliances each way", () => {
    expect(minEachWay).toBe(4);
    expect(
      learnLimit(eachWay([140, 150, 160], [60, 70, 80, 90]), energized),
    ).toBeNull();
    expect(
      learnLimit(eachWay([140, 150, 160, 170], [60, 70, 80]), energized),
    ).toBeNull();
  });

  it("learns nothing when a miss was as high as a hit", () => {
    expect(
      learnLimit(eachWay([140, 150, 160, 170], [60, 70, 80, 145]), energized),
    ).toBeNull();
  });

  it("skips alliances with no flag or no value", () => {
    const rows = [...eachWay([140, 150, 160], [60, 70, 80, 90]), alliance(200)];
    expect(learnLimit(rows, energized)).toBeNull();
  });
});

describe("effectiveRules", () => {
  it("keeps the season limits until TBA shows them", () => {
    const rules = effectiveRules([]);
    expect(rules.allConfirmed).toBe(false);
    expect(rules.bonuses.map((b) => b.threshold)).toEqual([100, 360, 50]);
    expect(rules.bonuses.every((b) => !b.learned)).toBe(true);
  });

  it("uses the limits of the event's level", () => {
    const division = effectiveRules([], 3);
    expect(division.bonuses.map((b) => b.threshold)).toEqual([360, 500, 50]);
    expect(division.allConfirmed).toBe(false);
    const regional = effectiveRules([], 0);
    expect(regional.bonuses.map((b) => b.threshold)).toEqual([100, 360, 50]);
  });

  it("replaces a limit the results contradict and marks it", () => {
    const rules = effectiveRules([
      ...[140, 150, 160, 170].map((c) => withFlag(c, true)),
      ...[60, 70, 80, 120].map((c) => withFlag(c, false)),
    ]);
    const learned = rules.bonuses[0];
    expect(learned).toMatchObject({ threshold: 140, learned: true, sample: 8 });
    expect(rules.bonuses[1]?.learned).toBe(false);
    expect(rules.allConfirmed).toBe(false);
  });

  it("keeps the level's limit when the results fit it", () => {
    const rules = effectiveRules(
      [
        ...[380, 390, 400, 410].map((c) => withFlag(c, true)),
        ...[200, 250, 300, 350].map((c) => withFlag(c, false)),
      ],
      3,
    );
    expect(rules.bonuses[0]).toMatchObject({ threshold: 360, learned: true });
  });

  it("names the level its limits are for", () => {
    expect(effectiveRules([]).level).toBe("");
    expect(effectiveRules([], 3).level).toBe("a Championship division");
    expect(effectiveRules([], 99).level).toBe("a regional");
  });
});
