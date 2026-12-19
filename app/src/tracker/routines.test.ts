import { describe, expect, it } from "vitest";
import {
  optionsOf,
  routineName,
  routineNamed,
  runFor,
  runOf,
  sameChoice,
} from "./routines";
import { makeData, run } from "./tracker.fixture";

const data = makeData({
  254: [
    {
      name: "A",
      runs: [
        run("qm1", "depot", "Depot Trench", [2, 7], [8, 7], "stuck midfield"),
        run("qm5", "depot", "Depot Trench", [2, 7.1], [8, 7.1]),
        run("qm9", "depot", "Depot Trench", [2, 7.2], [8, 7.2], "behind"),
        run("qm12", "outpost", "Outpost Trench", [2, 1], [8, 1]),
      ],
    },
    {
      name: "B",
      runs: [run("qm3", "outpost", "Outpost Bump", [2, 2], [8, 2])],
    },
    {
      name: "one-off qm30",
      runs: [run("qm30", "outpost", "Center hub", [2, 4], [8, 4])],
    },
  ],
});

describe("routineName", () => {
  it("names a routine and a one-off by its match", () => {
    expect(routineName("A")).toBe("Routine A");
    expect(routineName("one-off qm30")).toBe("One-off (Q30)");
    expect(routineName("one-off f1m2")).toBe("One-off (F2)");
  });
});

describe("runFor", () => {
  const routine = routineNamed(data, 254, "A");

  it("prefers the newest completed run from the side", () => {
    expect(runFor(routine, "depot")?.match).toBe("qm5");
  });

  it("falls back to the newest run from the side", () => {
    const failed = makeData({
      1: [
        {
          name: "A",
          runs: [
            run("qm1", "depot", "", [0, 0], [1, 1], "behind"),
            run("qm2", "depot", "", [0, 0], [1, 1], "behind"),
          ],
        },
      ],
    });
    expect(runFor(routineNamed(failed, 1, "A"), "depot")?.match).toBe("qm2");
  });

  it("is null for a side the routine never ran from", () => {
    expect(runFor(routineNamed(data, 254, "B"), "depot")).toBeNull();
    expect(runFor(undefined, "depot")).toBeNull();
  });

  it("finds the run of a choice", () => {
    expect(runOf(data, 254, { routine: "A", side: "outpost" })?.match).toBe(
      "qm12",
    );
    expect(runOf(data, 999, { routine: "A", side: "outpost" })).toBeNull();
  });
});

describe("optionsOf", () => {
  it("lists the most-run routine first, each from its latest side first", () => {
    expect(optionsOf(data, 254)).toEqual([
      { routine: "A", side: "outpost" },
      { routine: "A", side: "depot" },
      { routine: "B", side: "outpost" },
      { routine: "one-off qm30", side: "outpost" },
    ]);
  });

  it("is empty for a team without data", () => {
    expect(optionsOf(data, 999)).toEqual([]);
  });
});

describe("sameChoice", () => {
  it("compares the routine and the side", () => {
    expect(
      sameChoice(
        { routine: "A", side: "depot" },
        { routine: "A", side: "depot" },
      ),
    ).toBe(true);
    expect(
      sameChoice(
        { routine: "A", side: "depot" },
        { routine: "A", side: "outpost" },
      ),
    ).toBe(false);
    expect(sameChoice(null, { routine: "A", side: "depot" })).toBe(false);
  });
});
