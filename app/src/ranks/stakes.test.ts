import { describe, expect, it } from "vitest";
import { effectiveRules } from "./limits";
import type { BonusStake, OurMatch, Projection } from "./simulate";
import {
  bonusesInReach,
  bonusGain,
  bonusLine,
  highStakes,
  percent,
  projectionNotes,
  stakesOf,
  winLossLine,
} from "./stakes";

const stake = (
  n: number,
  win: number | null,
  loss: number | null,
): OurMatch => ({
  key: `2027test_qm${n}`,
  number: n,
  alliance: "red",
  pWin: 0.5,
  top8Win: win,
  top8Loss: loss,
  rankWin: win === null ? null : 6.4,
  rankLoss: loss === null ? null : 10.2,
  swing: win !== null && loss !== null ? win - loss : null,
  bonuses: [],
});

const projection = (ours: OurMatch[]): Projection => ({
  runs: 4000,
  played: 10,
  remaining: 30,
  us: 1,
  teams: new Map(),
  ours,
  rules: effectiveRules([]),
  rpSource: "counted",
  unknownBonus: [],
  early: true,
  notStarted: false,
});

describe("highStakes", () => {
  it("marks at most three matches with a swing of ten points or more", () => {
    const marked = highStakes(
      projection([
        stake(1, 0.9, 0.7),
        stake(2, 0.8, 0.4),
        stake(3, 0.6, 0.1),
        stake(4, 0.7, 0.2),
        stake(5, 0.5, 0.45),
        stake(6, 0.5, null),
      ]),
    );
    expect([...marked.keys()].sort()).toEqual([
      "2027test_qm2",
      "2027test_qm3",
      "2027test_qm4",
    ]);
  });

  it("marks nothing under a ten point swing, or without a projection", () => {
    expect(highStakes(projection([stake(1, 0.55, 0.5)])).size).toBe(0);
    expect(highStakes(null).size).toBe(0);
  });
});

describe("stakesOf", () => {
  it("finds a match by key without regard to case", () => {
    const p = projection([stake(7, 0.5, 0.2)]);
    expect(stakesOf(p, "2027TEST_qm7")?.number).toBe(7);
    expect(stakesOf(p, "2027test_qm8")).toBeNull();
    expect(stakesOf(null, "2027test_qm7")).toBeNull();
  });
});

describe("lines", () => {
  const bonus: BonusStake = {
    id: "energized",
    label: "Energized",
    kind: "fuel",
    threshold: 100,
    p: 0.4,
    top8If: 0.7,
    top8IfNot: 0.6,
  };

  it("words a win and a loss with the average rank", () => {
    expect(winLossLine(stake(1, 0.71, 0.38))).toBe(
      "A win: top 8 in 71% (about rank 6). A loss: 38% (about rank 10).",
    );
  });

  it("words a bonus with what it adds", () => {
    expect(bonusLine(bonus)).toBe(
      "Energized (100): 40% in reach, adds 10 points of top-8 chance",
    );
    expect(bonusGain({ ...bonus, top8If: null })).toBeNull();
    expect(bonusGain({ ...bonus, top8If: 0.5 })).toBe(0);
  });

  it("keeps bonuses between 5% and 95%", () => {
    const m = {
      ...stake(1, 0.5, 0.2),
      bonuses: [
        { ...bonus, p: 0.01 },
        { ...bonus, p: 0.5 },
        { ...bonus, p: 0.99 },
      ],
    };
    expect(bonusesInReach(m)).toHaveLength(1);
  });

  it("formats a missing share", () => {
    expect(percent(null)).toBe("--");
    expect(percent(0.256)).toBe("26%");
  });
});

describe("projectionNotes", () => {
  it("says when it is early and when limits are unconfirmed", () => {
    const text = projectionNotes(projection([])).join(" ");
    expect(text).toContain("Only 10 matches are played");
    expect(text).toContain("not confirmed");
    expect(text).toContain("level is not known yet");
  });

  it("says when no match is played", () => {
    const p = { ...projection([]), notStarted: true, early: true };
    expect(projectionNotes(p).join(" ")).toContain("No match is played yet");
  });
});
