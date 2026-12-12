import { describe, expect, it } from "vitest";
import { bestPlans } from "./finder";
import { makeData, type RoutineSpec, run } from "./tracker.fixture";

const depot = (m: string, y = 7) =>
  run(m, "depot", "Depot Trench", [2, y], [8, y]);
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

describe("bestPlans", () => {
  it("finds a plan with no shared start and no crossing when one exists", () => {
    const data = makeData({
      1: [three("A", depot)],
      2: [three("A", depot), three("B", outpost)],
      3: [three("A", depot), three("B", outpost), three("C", mid)],
    });
    const [best] = bestPlans(data, match, "red");
    expect(best?.issues).toEqual([]);
    expect(best?.picks[1]).toEqual({ routine: "A", side: "depot" });
    expect(best?.picks[2]?.routine).toBe("B");
    expect(best?.picks[3]?.routine).toBe("C");
  });

  it("returns the cleanest plans first, at most the number asked for", () => {
    const data = makeData({
      1: [three("A", depot)],
      2: [three("A", depot), three("B", outpost)],
      3: [three("C", mid)],
    });
    const plans = bestPlans(data, match, "red", 2);
    expect(plans).toHaveLength(2);
    expect((plans[0]?.cost ?? 0) <= (plans[1]?.cost ?? 0)).toBe(true);
  });

  it("still returns the least bad plan when every set clashes", () => {
    const data = makeData({
      1: [three("A", depot)],
      2: [three("A", depot)],
      3: [three("A", depot)],
    });
    const [best] = bestPlans(data, match, "red");
    expect(best?.issues.length).toBeGreaterThan(0);
  });

  it("takes a clean plan that needs a routine seen once over a clashing one", () => {
    const once: RoutineSpec = { name: "one-off qm9", runs: [outpost("qm9")] };
    const data = makeData({
      1: [three("A", depot)],
      2: [three("A", depot), once],
      3: [three("C", mid)],
    });
    const [best] = bestPlans(data, match, "red");
    expect(best?.picks[2]?.routine).toBe("one-off qm9");
    expect(best?.issues).toEqual([]);
  });

  it("leaves out a team with no tracker data", () => {
    const data = makeData({ 1: [three("A", depot)], 2: [three("B", outpost)] });
    const [best] = bestPlans(data, match, "red");
    expect(Object.keys(best?.picks ?? {}).sort()).toEqual(["1", "2"]);
    expect(best?.robots.find((r) => r.team === 3)?.path).toBeNull();
  });

  it("tries at most five options per robot", () => {
    const many: RoutineSpec[] = Array.from({ length: 8 }, (_, i) =>
      three(`R${i}`, (m) => depot(m, 7 - i * 0.1)),
    );
    const data = makeData({ 1: many, 2: many, 3: many });
    expect(bestPlans(data, match, "red", 1000)).toHaveLength(125);
  });
});
