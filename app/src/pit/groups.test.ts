import { describe, expect, it } from "vitest";
import type { Column, Section } from "../trex/assignments";
import { dealTeams, groupTeams, pitTeams, splitTeams } from "./groups";

const section = (
  name: string,
  scouters: string[],
  teams: string[],
  teamKey: string | null = null,
): Section => ({
  name,
  scouters,
  teams,
  assignmentKey: name,
  teamKey,
  trait: null,
});

const event = [1111, 2222, 3333, 4444];

describe("groupTeams", () => {
  it("puts the user's group first and lists teams no group owns", () => {
    const g = groupTeams(
      [
        section("Auton", ["Ann"], ["1111"]),
        section("Defense", ["Bo"], ["3333", "2222"]),
      ],
      event,
      "bo",
    );
    expect(g.groups.map((x) => [x.name, x.mine, x.teams])).toEqual([
      ["Defense", true, [2222, 3333]],
      ["Auton", false, [1111]],
    ]);
    expect(g.unassigned).toEqual([4444]);
    expect(g.notes).toEqual([]);
  });

  it("notes a typed entry that is not an event team, and a team in two groups", () => {
    const g = groupTeams(
      [
        section("Auton", ["Ann"], ["1111", "9999", "abc"]),
        section("Defense", ["Bo"], ["1111"]),
      ],
      event,
      "",
    );
    expect(g.groups[0]?.teams).toEqual([1111]);
    expect(g.groups[1]?.teams).toEqual([]);
    expect(g.notes).toEqual([
      "Auton: 9999 is not a team at this event.",
      "Auton: abc is not a team at this event.",
      "Team 1111 is in Auton and Defense.",
    ]);
  });

  it("leaves out a section with no members and no teams", () => {
    expect(groupTeams([section("Empty", [], [])], event, "").groups).toEqual(
      [],
    );
  });
});

describe("pitTeams", () => {
  it("leaves our team out", () => {
    expect(pitTeams([1111, 3847, 2222], 3847)).toEqual([1111, 2222]);
    expect(pitTeams([1111, 2222], 3847)).toEqual([1111, 2222]);
  });
});

describe("groupTeams with our team", () => {
  it("drops our team from a saved group without a note", () => {
    const g = groupTeams(
      [section("Auton", ["Ann"], ["1111", "2222", "3333"])],
      pitTeams([1111, 2222, 3333, 4444], 2222),
      "",
      2222,
    );
    expect(g.groups[0]?.teams).toEqual([1111, 3333]);
    expect(g.unassigned).toEqual([4444]);
    expect(g.notes).toEqual([]);
  });

  it("still notes other teams that are not at the event", () => {
    const g = groupTeams(
      [section("Auton", ["Ann"], ["2222", "9999"])],
      pitTeams([1111, 2222], 2222),
      "",
      2222,
    );
    expect(g.notes).toEqual(["Auton: 9999 is not a team at this event."]);
  });
});

describe("splitTeams", () => {
  it("deals round-robin, lowest numbers first", () => {
    expect(splitTeams([4, 1, 3, 2, 5], 2)).toEqual([
      [1, 3, 5],
      [2, 4],
    ]);
    expect(splitTeams([1, 2], 0)).toEqual([]);
  });
});

describe("dealTeams", () => {
  it("replaces each section's team column and adds one where there is none", () => {
    const columns: Column[] = [
      { key: "t1", name: "Auton", items: ["old"] },
      { key: "keep", name: "Other", items: ["1"] },
    ];
    const next = dealTeams(
      columns,
      [section("Auton", [], [], "t1"), section("Defense", [], [], null)],
      [4, 1, 3, 2],
      () => "new",
    );
    expect(next).toEqual([
      { key: "t1", name: "Auton", items: ["1", "3"] },
      { key: "keep", name: "Other", items: ["1"] },
      { key: "new", name: "Defense", items: ["2", "4"] },
    ]);
  });
});
