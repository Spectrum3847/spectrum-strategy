import { describe, expect, it } from "vitest";
import { contacts, pairIssues } from "./contacts";
import type { Path } from "./data";
import { type Robot, robotOf } from "./plan";
import { hold, line, makeData, type RunSpec, unseen } from "./tracker.fixture";

const spec = (path: Path, zone: string): RunSpec => ({
  match: "qm1",
  side: "depot",
  zone,
  path,
});
const data = makeData({
  1: [{ name: "A", runs: [spec(line([2, 7], [10, 7]), "Depot Trench")] }],
  2: [{ name: "A", runs: [spec(hold([6, 7]), "Depot Bump")] }],
  3: [{ name: "A", runs: [spec(hold([6, 1]), "Outpost Trench")] }],
  4: [
    {
      name: "A",
      runs: [spec(unseen(line([2, 7], [10, 7]), 5, 60), "Depot Trench")],
    },
  ],
  5: [{ name: "A", runs: [spec(hold([2, 7]), "Depot Trench")] }],
  6: [{ name: "A", runs: [spec(line([8.5, 7], [12, 7]), "Depot Trench")] }],
});
const robot = (team: number, alliance: "red" | "blue" = "blue"): Robot =>
  robotOf(data, team, alliance, { routine: "A", side: "depot" });

describe("contacts", () => {
  it("finds when two robots come within the touch distance", () => {
    const found = contacts(data, [robot(1), robot(2)]);
    expect(found).toHaveLength(1);
    expect(found[0]?.t0).toBeCloseTo(2, 1);
    expect(found[0]?.t1).toBeCloseTo(3, 1);
    expect(found[0]?.min).toBeLessThan(0.2);
    expect(found[0]?.at[0]).toBeCloseTo(16.5 - 6, 0);
  });

  it("finds none for robots that stay apart", () => {
    expect(contacts(data, [robot(1), robot(3)])).toEqual([]);
  });

  it("counts only times both robots are seen", () => {
    expect(contacts(data, [robot(4), robot(2)])).toEqual([]);
  });

  it("skips a robot with no path", () => {
    const none = robotOf(data, 99, "blue", null);
    expect(contacts(data, [robot(1), none])).toEqual([]);
  });

  it("compares robots in the view frame, so opposite alliances meet at the middle", () => {
    const blue = makeData({
      7: [{ name: "A", runs: [spec(hold([8.25, 4]), "Center hub")] }],
    });
    const red = makeData({
      8: [{ name: "A", runs: [spec(hold([8.25, 4]), "Center hub")] }],
    });
    const a = robotOf(blue, 7, "blue", { routine: "A", side: "depot" });
    const b = robotOf(red, 8, "red", { routine: "A", side: "depot" });
    expect(contacts(blue, [a, b])).toHaveLength(1);
  });
});

describe("pairIssues", () => {
  it("reports partners that cross, with the times", () => {
    const issues = pairIssues(data, [robot(1), robot(2)]);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ partners: true, sameStart: "" });
    expect(issues[0]?.events).toHaveLength(1);
  });

  it("marks a pair from different alliances as not partners", () => {
    const blue = makeData({
      7: [{ name: "A", runs: [spec(hold([8.25, 4]), "Center hub")] }],
    });
    const red = makeData({
      8: [{ name: "A", runs: [spec(hold([8.25, 4]), "Center hub")] }],
    });
    const a = robotOf(blue, 7, "blue", { routine: "A", side: "depot" });
    const b = robotOf(red, 8, "red", { routine: "A", side: "depot" });
    const issues = pairIssues(blue, [a, b]);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.partners).toBe(false);
  });

  it("reports two partners that start in one zone, without the overlap at the start", () => {
    const issues = pairIssues(data, [robot(1), robot(5)]);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.sameStart).toBe("Depot Trench");
    expect(issues[0]?.events).toEqual([]);
  });

  it("does not report one start zone across alliances", () => {
    expect(
      pairIssues(data, [robot(1), robot(5, "red")]).some((p) => p.sameStart),
    ).toBe(false);
  });

  it("is empty when nobody comes close", () => {
    expect(pairIssues(data, [robot(2), robot(3), robot(6)])).toEqual([]);
  });
});
