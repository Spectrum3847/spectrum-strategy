import { describe, expect, it } from "vitest";
import { startHints } from "./startHint";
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

const data = makeData({
  1: [three("A", depot)],
  2: [three("A", depot), three("B", outpost)],
  3: [{ name: "C", runs: [mid("qm1")] }],
});
const match = { red: [1, 2, 3], blue: [4, 5, 6] };
const options = ["Depot Trench", "Outpost Trench", "Center Hub"];

describe("startHints", () => {
  it("names the start spot of each robot in the cleanest plan", () => {
    const hints = startHints(data, match, "red", {}, options);
    expect(hints.get(1)?.start).toBe("Depot Trench");
    expect(hints.get(2)?.start).toBe("Outpost Trench");
    expect(hints.get(3)?.start).toBe("Center Hub");
    expect(hints.get(2)?.text).toBe(
      "Tracker plan: Outpost Trench (Routine B, outpost side, no clashes).",
    );
    expect(hints.get(3)?.text).toContain("seen once");
  });

  it("follows the saved Auto preview choices once our alliance has any", () => {
    const hints = startHints(
      data,
      match,
      "red",
      { 2: { routine: "A", side: "depot" } },
      options,
    );
    expect(hints.get(2)?.start).toBe("Depot Trench");
    expect(hints.get(2)?.text).toContain("from the Auto preview");
  });

  it("matches the brief's option names without regard to case", () => {
    const hints = startHints(data, match, "red", {}, ["center hub"]);
    expect(hints.get(3)?.start).toBe("center hub");
  });

  it("leaves out a robot with no run or no matching option", () => {
    const hints = startHints(data, match, "red", {}, ["Depot Trench"]);
    expect([...hints.keys()]).toEqual([1]);
    expect(startHints(data, match, "blue", {}, options).size).toBe(0);
  });

  it("says when the best plan still has clashes", () => {
    const clash = makeData({
      1: [three("A", depot)],
      2: [three("A", depot)],
    });
    const hints = startHints(
      clash,
      { red: [1, 2], blue: [4] },
      "red",
      {},
      options,
    );
    expect(hints.get(1)?.text).toContain("fewest clashes");
  });
});
