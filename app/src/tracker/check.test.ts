import { describe, expect, it } from "vitest";
import { autoCheck } from "./check";
import { makeData, type RoutineSpec, run } from "./tracker.fixture";

const depot = (m: string) => run(m, "depot", "Depot Trench", [2, 7], [8, 7]);
const outpost = (m: string) =>
  run(m, "outpost", "Outpost Trench", [2, 1], [8, 1]);
const mid = (m: string) => run(m, "outpost", "Center hub", [2, 4], [8, 4]);
const three = (
  name: string,
  make: (m: string) => ReturnType<typeof run>,
): RoutineSpec => ({
  name,
  runs: [make("qm1"), make("qm2"), make("qm3")],
});

const match = { red: [1, 2, 3], blue: [4, 5, 6] };

describe("autoCheck", () => {
  it("is clean when our alliance's defaults do not cross", () => {
    const data = makeData({
      1: [three("A", depot)],
      2: [three("B", outpost)],
      3: [three("C", mid)],
    });
    expect(autoCheck(data, match, "red", {})).toEqual({
      issues: [],
      missing: [],
      cleanPlan: false,
    });
  });

  it("reports a clash from a hand pick and says a clean plan exists", () => {
    const data = makeData({
      1: [three("A", depot)],
      2: [three("A", depot), three("B", outpost)],
      3: [three("C", mid)],
    });
    const check = autoCheck(data, match, "red", {
      2: { routine: "A", side: "depot" },
    });
    expect(check.issues.length).toBeGreaterThan(0);
    expect(check.cleanPlan).toBe(true);
  });

  it("says no clean plan exists when every set clashes", () => {
    const data = makeData({
      1: [three("A", depot)],
      2: [three("A", depot)],
      3: [three("C", mid)],
    });
    const check = autoCheck(data, match, "red", {});
    expect(check.issues.length).toBeGreaterThan(0);
    expect(check.cleanPlan).toBe(false);
  });

  it("lists our teams the tracker has no data for", () => {
    const data = makeData({ 1: [three("A", depot)] });
    expect(autoCheck(data, match, "red", {}).missing).toEqual([2, 3]);
  });

  it("looks only at our alliance", () => {
    const data = makeData({
      1: [three("A", depot)],
      4: [three("A", depot)],
      5: [three("A", depot)],
    });
    expect(autoCheck(data, match, "red", {}).issues).toEqual([]);
  });
});
