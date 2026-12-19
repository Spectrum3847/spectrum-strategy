import { describe, expect, it } from "vitest";
import { matchRobots, sideOf } from "./plan";
import { makeData, type RoutineSpec, run } from "./tracker.fixture";

const depot = (m: string) => run(m, "depot", "Depot Trench", [2, 7], [8, 7]);
const outpost = (m: string) =>
  run(m, "outpost", "Outpost Trench", [2, 1], [8, 1]);
const A: RoutineSpec = {
  name: "A",
  runs: [depot("qm1"), depot("qm2"), depot("qm3")],
};
const B: RoutineSpec = { name: "B", runs: [outpost("qm4"), outpost("qm5")] };

const match = { red: [254, 118, 1678], blue: [1, 2, 3] };
const pick = (robots: ReturnType<typeof matchRobots>, team: number) =>
  robots.find((r) => r.team === team);

describe("matchRobots defaults", () => {
  it("gives each robot its most-run routine from its latest side", () => {
    const data = makeData({ 254: [A, B] });
    const r = pick(matchRobots(data, { red: [254], blue: [] }), 254);
    expect(r?.choice).toEqual({ routine: "A", side: "depot" });
    expect(r?.path).toBe(r?.run?.path);
  });

  it("lets the robot with the fewest options choose first, so partners split their starts", () => {
    const data = makeData({ 254: [A, B], 118: [A] });
    const robots = matchRobots(data, match);
    expect(pick(robots, 118)?.choice).toEqual({ routine: "A", side: "depot" });
    expect(pick(robots, 254)?.choice).toEqual({
      routine: "B",
      side: "outpost",
    });
  });

  it("splits starts by alliance, not across the field", () => {
    const data = makeData({ 254: [A, B], 118: [A, B] });
    const robots = matchRobots(data, { red: [254], blue: [118] });
    expect(pick(robots, 254)?.choice?.routine).toBe("A");
    expect(pick(robots, 118)?.choice?.routine).toBe("A");
  });

  it("never prefers a routine seen once, even to avoid a shared start", () => {
    const once: RoutineSpec = {
      name: "one-off qm7",
      runs: [run("qm7", "outpost", "Center hub", [2, 4], [8, 4])],
    };
    const data = makeData({ 118: [A], 1678: [A, once] });
    const robots = matchRobots(data, match);
    expect(pick(robots, 1678)?.choice).toEqual({ routine: "A", side: "depot" });
  });

  it("uses a routine seen once when it is all a team has", () => {
    const once: RoutineSpec = {
      name: "one-off qm7",
      runs: [run("qm7", "outpost", "Center hub", [2, 4], [8, 4])],
    };
    const data = makeData({ 254: [once] });
    expect(pick(matchRobots(data, match), 254)?.choice?.routine).toBe(
      "one-off qm7",
    );
  });

  it("leaves a team the tracker has no data for off the field", () => {
    const data = makeData({ 254: [A] });
    const r = pick(matchRobots(data, match), 1678);
    expect(r).toMatchObject({
      choice: null,
      run: null,
      path: null,
      alliance: "red",
    });
  });

  it("returns the six robots red first", () => {
    const data = makeData({ 254: [A] });
    expect(matchRobots(data, match).map((r) => r.alliance)).toEqual([
      "red",
      "red",
      "red",
      "blue",
      "blue",
      "blue",
    ]);
  });
});

describe("matchRobots with choices made by hand", () => {
  const data = makeData({ 254: [A, B], 118: [A, B] });
  const two = { red: [254, 118], blue: [] };

  it("keeps a hand pick and moves the others around it", () => {
    expect(pick(matchRobots(data, two), 254)?.choice?.routine).toBe("A");
    expect(pick(matchRobots(data, two), 118)?.choice?.routine).toBe("B");
    const robots = matchRobots(data, two, {
      118: { routine: "A", side: "depot" },
    });
    expect(pick(robots, 118)?.choice?.routine).toBe("A");
    expect(pick(robots, 254)?.choice?.routine).toBe("B");
  });

  it("ignores a pick for a routine or side the team never ran", () => {
    const robots = matchRobots(data, two, {
      254: { routine: "Z", side: "depot" },
      118: { routine: "B", side: "depot" },
    });
    expect(pick(robots, 254)?.choice?.routine).toBe("A");
    expect(pick(robots, 118)?.choice?.routine).toBe("B");
  });
});

describe("sideOf", () => {
  it("finds the alliance of a team", () => {
    expect(sideOf(match, 118)).toBe("red");
    expect(sideOf(match, 2)).toBe("blue");
    expect(sideOf(match, 9)).toBeNull();
    expect(sideOf(match, null)).toBeNull();
  });
});
