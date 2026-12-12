import { describe, expect, it } from "vitest";
import { applyDebrief, emptyDebrief } from "../debrief/model";
import type { BonusStake, OurMatch } from "../ranks/simulate";
import { planB } from "./planB";
import type { RobotRow } from "./robots";

const row = (
  team: number,
  over: { matches?: number; breakdowns?: number; usual?: string } = {},
) =>
  ({
    team,
    side: "red",
    matches: over.matches ?? 6,
    breakdowns: over.breakdowns ?? 0,
    endgame: { made: 0, tries: 0, usual: over.usual ?? "" },
    auto: 10,
    teleop: 20,
  }) as unknown as RobotRow;

const bonus = (over: Partial<BonusStake> = {}): BonusStake => ({
  id: "energized",
  label: "Energized",
  kind: "fuel",
  threshold: 100,
  p: 0.5,
  top8If: 0.7,
  top8IfNot: 0.6,
  ...over,
});

const stake = (pWin: number, bonuses: BonusStake[]): OurMatch => ({
  key: "2027test_qm14",
  number: 14,
  alliance: "red",
  pWin,
  top8Win: 0.7,
  top8Loss: 0.4,
  rankWin: 6,
  rankLoss: 10,
  swing: 0.3,
  bonuses,
});

const jobs: Record<number, string> = { 1: "Score", 2: "Feed", 3: "Defend" };
const base = {
  us: 1,
  matchNumber: 14,
  eventKey: "2027test",
  jobOf: (t: number) => jobs[t] ?? "Flex",
  debriefs: [],
};

describe("planB", () => {
  it("covers a partner who died in 15% of three or more matches", () => {
    const out = planB({
      ...base,
      rows: [row(1), row(2, { matches: 6, breakdowns: 1 }), row(3)],
      stake: null,
    });
    expect(out.lines).toHaveLength(1);
    expect(out.lines[0]?.when).toBe("If 2 dies (died in 1 of 6 matches)");
    expect(out.lines[0]?.action).toBe(
      "3 takes its job (Feed), and 1 keeps scoring.",
    );
  });

  it("says nothing about a partner seen in fewer than three matches or under 15%", () => {
    const out = planB({
      ...base,
      rows: [
        row(1),
        row(2, { matches: 2, breakdowns: 2 }),
        row(3, { matches: 10, breakdowns: 1 }),
      ],
      stake: null,
    });
    expect(out.lines).toEqual([]);
  });

  it("never names us as the risky robot", () => {
    const out = planB({
      ...base,
      rows: [row(1, { matches: 6, breakdowns: 3 }), row(2), row(3)],
      stake: null,
    });
    expect(out.lines).toEqual([]);
  });

  it("tells us to make sure of a bonus when the win looks safe", () => {
    const out = planB({
      ...base,
      rows: [row(1), row(2), row(3)],
      stake: stake(0.8, [bonus({ p: 0.5 })]),
    });
    expect(out.lines[0]?.when).toBe(
      "If we are clearly ahead by mid-teleop (80% win)",
    );
    expect(out.lines[0]?.action).toContain("make sure of the Energized bonus");
    expect(out.lines[0]?.action).toContain("10 points more top-8 chance");
  });

  it("tells us to chase a bonus when the win is out of reach", () => {
    const out = planB({
      ...base,
      rows: [row(1), row(2), row(3)],
      stake: stake(0.2, [bonus()]),
    });
    expect(out.lines[0]?.when).toContain("out of reach late");
    expect(out.lines[0]?.action).toContain("chase the Energized bonus");
  });

  it("falls back to the climb call when no bonus is in reach", () => {
    const out = planB({
      ...base,
      rows: [row(1, { usual: "L2" }), row(2, { usual: "L1" }), row(3)],
      stake: stake(0.5, [bonus({ p: 0.01 })]),
    });
    expect(out.lines[0]?.when).toBe(
      "If we are behind by more than 30 points at the climb call",
    );
  });

  it("keeps at most two lines", () => {
    const out = planB({
      ...base,
      rows: [
        row(1, { usual: "L3" }),
        row(2, { matches: 6, breakdowns: 3 }),
        row(3),
      ],
      stake: stake(0.9, [bonus()]),
    });
    expect(out.lines).toHaveLength(2);
  });

  it("checks partners who did not fully follow the plan in an earlier debrief", () => {
    const author = { uid: "u", displayName: "Lead" };
    const earlier = applyDebrief(
      emptyDebrief("2027test", "qm9"),
      { plan: "No", partners: { 2: "No", 3: "Yes" } },
      author,
      1,
    );
    const later = applyDebrief(
      emptyDebrief("2027test", "qm20"),
      { plan: "No", partners: { 3: "No" } },
      author,
      1,
    );
    const out = planB({
      ...base,
      rows: [row(1), row(2), row(3)],
      stake: null,
      debriefs: [earlier, later],
    });
    expect(out.checks).toEqual([
      "2 did not fully follow the plan in Q9. Confirm the plan with their drive coach.",
    ]);
  });
});
