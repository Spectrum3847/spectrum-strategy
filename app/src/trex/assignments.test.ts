import { describe, expect, it } from "vitest";
import {
  isAssignedTo,
  mergeSections,
  parseAssignments,
  parseTeamList,
  sectionsFor,
  totalTeams,
} from "./assignments";

describe("parseAssignments", () => {
  it("reads stored columns", () => {
    const table = parseAssignments({
      columns: [
        { key: "a", name: "Defense", names: ["Scout A", " ", "Scout B", 3] },
        { key: "", name: "No key", names: ["x"] },
        { key: "b", name: 5, names: [] },
        { key: "c", name: "Auto" },
        "nope",
      ],
      authorDisplayName: " Lead A ",
      updatedAt: "2027-03-05T18:04:05.123Z",
    });
    expect(table.columns).toEqual([
      { key: "a", name: "Defense", items: ["Scout A", "Scout B"] },
      { key: "c", name: "Auto", items: [] },
    ]);
    expect(table.authorName).toBe("Lead A");
    expect(table.updatedAt).toBe("2027-03-05T18:04:05.123Z");
  });

  it("treats a missing document or wrong types as empty", () => {
    expect(parseAssignments(null).columns).toEqual([]);
    expect(parseAssignments({ columns: "x" }).columns).toEqual([]);
  });
});

describe("parseTeamList", () => {
  it("reads the title and each column's teams", () => {
    const table = parseTeamList({
      title: "Event list",
      columns: [{ key: "a", name: "Defense", teams: ["1111", "", "2222"] }],
    });
    expect(table.title).toBe("Event list");
    expect(table.columns).toEqual([
      { key: "a", name: "Defense", items: ["1111", "2222"] },
    ]);
    expect(totalTeams(table.columns)).toBe(2);
  });
});

describe("mergeSections", () => {
  const assignments = parseAssignments({
    columns: [
      { key: "1", name: "Defense", names: ["Scout A"] },
      { key: "2", name: "Autonomous", names: ["Scout B", "Scout C"] },
    ],
  }).columns;

  it("pairs team columns by trimmed, case-insensitive name", () => {
    const teams = parseTeamList({
      columns: [
        { key: "x", name: " autonomous ", teams: ["3333"] },
        { key: "y", name: "Defense", teams: ["1111", "2222"] },
      ],
    }).columns;
    expect(mergeSections(assignments, teams)).toEqual([
      {
        name: "Defense",
        scouters: ["Scout A"],
        teams: ["1111", "2222"],
        assignmentKey: "1",
        teamKey: "y",
        trait: null,
      },
      {
        name: "Autonomous",
        scouters: ["Scout B", "Scout C"],
        teams: ["3333"],
        assignmentKey: "2",
        teamKey: "x",
        trait: null,
      },
    ]);
  });

  it("keeps a trait with no team column and a team column with no trait", () => {
    const teams = parseTeamList({
      columns: [{ key: "z", name: "Climb", teams: ["4444"] }],
    }).columns;
    expect(mergeSections(assignments, teams)).toEqual([
      {
        name: "Defense",
        scouters: ["Scout A"],
        teams: [],
        assignmentKey: "1",
        teamKey: null,
        trait: null,
      },
      {
        name: "Autonomous",
        scouters: ["Scout B", "Scout C"],
        teams: [],
        assignmentKey: "2",
        teamKey: null,
        trait: null,
      },
      {
        name: "Climb",
        scouters: [],
        teams: ["4444"],
        assignmentKey: null,
        teamKey: "z",
        trait: null,
      },
    ]);
  });

  it("uses each team column once", () => {
    const dup = [
      { key: "1", name: "Defense", items: ["A"] },
      { key: "2", name: "defense", items: ["B"] },
    ];
    const teams = [{ key: "t", name: "Defense", items: ["1111"] }];
    const merged = mergeSections(dup, teams);
    expect(merged[0]?.teams).toEqual(["1111"]);
    expect(merged[1]?.teams).toEqual([]);
  });
});

describe("isAssignedTo", () => {
  const section = {
    name: "Defense",
    scouters: ["Scout A"],
    teams: [],
    assignmentKey: "1",
    teamKey: null,
    trait: null,
  };
  it("matches a name without regard to case or spaces", () => {
    expect(isAssignedTo(section, " scout a ")).toBe(true);
    expect(isAssignedTo(section, "Scout B")).toBe(false);
    expect(isAssignedTo(section, "")).toBe(false);
  });
});

describe("sectionsFor", () => {
  const traits = [
    { key: "a", label: "Alpha", lookFor: "", retired: false },
    { key: "b", label: "Beta", lookFor: "", retired: false },
    { key: "c", label: "Gamma", lookFor: "", retired: true },
  ];
  const col = (key: string, name: string, items: string[] = []) => ({
    key,
    name,
    items,
  });

  it("makes one group per active trait, in the trait order", () => {
    const got = sectionsFor(
      traits,
      [col("x2", "Beta", ["Bo"]), col("x1", "alpha ", ["Al"])],
      [col("t1", "Alpha", ["111"])],
    );
    expect(got.map((s) => [s.name, s.trait])).toEqual([
      ["Alpha", "a"],
      ["Beta", "b"],
    ]);
    expect(got[0]).toMatchObject({
      scouters: ["Al"],
      teams: ["111"],
      assignmentKey: "x1",
      teamKey: "t1",
    });
    expect(got[1]).toMatchObject({ scouters: ["Bo"], teamKey: null });
  });

  it("claims a column by trait key before by name", () => {
    const got = sectionsFor(
      traits,
      [
        col("a", "Renamed elsewhere", ["Key match"]),
        col("n", "Alpha", ["Name"]),
      ],
      [],
    );
    expect(got[0]?.scouters).toEqual(["Key match"]);
    expect(got.at(-1)).toMatchObject({ name: "Alpha", trait: null });
  });

  it("hides a retired trait's group and keeps its columns for Restore", () => {
    const columns = [col("g", "Gamma", ["Gus"])];
    const hidden = sectionsFor(traits, columns, []);
    expect(hidden.some((s) => s.scouters.includes("Gus"))).toBe(false);
    const restored = sectionsFor(
      traits.map((t) => ({ ...t, retired: false })),
      columns,
      [],
    );
    expect(restored.find((s) => s.trait === "c")?.scouters).toEqual(["Gus"]);
  });

  it("keeps a typed group that follows no trait after the trait groups", () => {
    const got = sectionsFor(traits, [col("z", "Scouting extras", ["Zed"])], []);
    expect(got.map((s) => s.trait)).toEqual(["a", "b", null]);
    expect(got.at(-1)?.scouters).toEqual(["Zed"]);
  });
});
