import { describe, expect, it } from "vitest";
import { parseTracker } from "./data";
import {
  eventKey,
  gridField,
  hold,
  makeData,
  rawField,
  rawTracker,
  run,
} from "./tracker.fixture";

const A = (match: string, side: "depot" | "outpost" = "depot") =>
  run(match, side, "Depot Trench", [2, 7], [8, 7]);

describe("parseTracker", () => {
  const raw = rawTracker({ 254: [{ name: "A", runs: [A("qm1")] }] });

  it("reads a whole file", () => {
    const data = parseTracker(raw, eventKey);
    expect(data?.name).toBe("Test Division 2027");
    expect(data?.dt).toBe(0.2);
    expect(data?.field.L).toBe(16.5);
    expect(data?.field.zones[0]).toEqual({
      name: "Outpost Trench",
      lo: null,
      hi: 1.6,
    });
    expect(data?.teams.get(254)?.routines[0]?.name).toBe("A");
  });

  it("is null for another event's file", () => {
    expect(parseTracker(raw, "2027other")).toBeNull();
  });

  it("is null for the app's own page and other junk", () => {
    expect(parseTracker("<!doctype html>", eventKey)).toBeNull();
    expect(parseTracker(null, eventKey)).toBeNull();
    expect(parseTracker([], eventKey)).toBeNull();
  });

  it("is null without a usable field or step", () => {
    expect(
      parseTracker({ ...raw, field: { ...rawField, L: 0 } }, eventKey),
    ).toBeNull();
    expect(
      parseTracker({ ...raw, field: { ...rawField, row: [1] } }, eventKey),
    ).toBeNull();
    expect(parseTracker({ ...raw, dt: 0 }, eventKey)).toBeNull();
    expect(parseTracker({ ...raw, teams: [] }, eventKey)).toBeNull();
  });

  it("keeps the points of a polygon", () => {
    const hub = parseTracker(raw, eventKey)?.field.obstacles[0];
    expect(hub?.poly).toHaveLength(4);
    expect(hub?.poly[0]).toEqual([4, 3.4]);
  });

  it("drops a malformed run or team and keeps the rest", () => {
    const messy = {
      ...raw,
      teams: {
        ...(raw.teams as object),
        abc: { autos: [], routines: [] },
        118: "nope",
        1114: {
          routines: [
            { name: "A", runs: 2, completed: 1, judged: 2 },
            { route: "x" },
          ],
          autos: [
            { routine: "A" },
            {
              match: "qm2",
              routine: "A",
              side: "nowhere",
              path: [[1, 2], "x", null],
            },
          ],
        },
      },
    };
    const data = parseTracker(messy, eventKey);
    expect([...(data?.teams.keys() ?? [])].sort((a, b) => a - b)).toEqual([
      254, 1114,
    ]);
    const team = data?.teams.get(1114);
    expect(team?.routines).toHaveLength(1);
    expect(team?.autos).toHaveLength(1);
    expect(team?.autos[0]?.side).toBe("");
    expect(team?.autos[0]?.path).toEqual([[1, 2], null, null]);
    expect(team?.lanes).toBeNull();
  });
});

describe("routines", () => {
  it("lists a routine's runs newest first with the sides they used", () => {
    const data = makeData({
      254: [
        {
          name: "A",
          runs: [
            A("qm2", "depot"),
            A("qm10", "outpost"),
            A("qm1", "depot"),
            run("f1m1", "depot", "", [0, 0], [1, 1]),
          ],
        },
      ],
    });
    const routine = data.teams.get(254)?.routines[0];
    expect(routine?.list.map((r) => r.match)).toEqual([
      "f1m1",
      "qm10",
      "qm2",
      "qm1",
    ]);
    expect(routine?.sides).toEqual(["depot", "outpost"]);
    expect(routine?.runs).toBe(4);
  });

  it("counts completed runs from the tracker's row", () => {
    const data = makeData({
      254: [
        {
          name: "A",
          runs: [A("qm1"), { ...A("qm2"), outcome: "stuck midfield" }],
        },
      ],
    });
    const routine = data.teams.get(254)?.routines[0];
    expect(routine?.completed).toBe(1);
    expect(routine?.judged).toBe(2);
  });

  it("holds still points as they are", () => {
    expect(hold([1, 2])[100]).toEqual([1, 2]);
  });
});

describe("heat maps and near records", () => {
  const spec = { 254: [{ name: "A", runs: [A("qm1")] }] };
  const full = makeData(
    { ...spec, 118: [], 2637: [], 9066: [] },
    {
      field: gridField([
        [0, 1.5],
        [5, 2],
      ]),
    },
    {
      254: {
        heat: {
          auto: [[3, 2]],
          teleop: [[4, 1], [4, -2], [-1, 3], "x"],
          match: [],
          bogus: [[1, 1]],
        },
        defHeat: { defending: [[7, 4]], defended: [] },
        zones: { auto: [0.6, 0.4, 0], bad: [1, 2], endgame: "x" },
        move: { cycles_per_match: 4.2, still_share: "x" },
        row: { matches: 12, opp: 0.07 },
        defending: [
          { match: "qm4", target: "118", near2m: 0.4, oppZone: 0.5 },
          { match: "", target: "118" },
          { match: "qm5", target: "abc" },
        ],
        defended: [
          { match: "qm6", by: ["9066", "x", "2637", "26372637"], near2m: 0.1 },
        ],
      },
    },
  );
  const team = full.teams.get(254);

  it("reads the grid and the event average", () => {
    expect(full.field.grid).toEqual({
      rows: 17,
      cols: 34,
      cell: 0.5,
      avg: [
        [0, 1.5],
        [5, 2],
      ],
    });
  });

  it("has no grid for a file without one", () => {
    expect(makeData(spec).field.grid).toBeNull();
  });

  it("keeps the phases it knows and drops empty or malformed cells", () => {
    expect(Object.keys(team?.heat ?? {}).sort()).toEqual(["auto", "teleop"]);
    expect(team?.heat.teleop).toEqual([[4, 1]]);
    expect(team?.nearHeat).toEqual([[7, 4]]);
  });

  it("keeps zone time and movement it can read", () => {
    expect(team?.zoneTime).toEqual({ auto: [0.6, 0.4, 0] });
    expect(team?.move?.cyclesPerMatch).toBe(4.2);
    expect(team?.move?.still).toBeNull();
    expect(team?.matches).toBe(12);
    expect(team?.oppShare).toBe(0.07);
  });

  it("reads who was near whom and drops malformed records", () => {
    expect(team?.nearOpp).toEqual([
      { match: "qm4", target: 118, within2m: 0.4, oppZone: 0.5 },
    ]);
    expect(team?.nearedBy).toEqual([
      { match: "qm6", by: [9066, 2637], within2m: 0.1 },
    ]);
  });

  it("reads a team without any of it", () => {
    const bare = makeData(spec).teams.get(254);
    expect(bare?.heat).toEqual({});
    expect(bare?.move).toBeNull();
    expect(bare?.nearOpp).toEqual([]);
  });
});
