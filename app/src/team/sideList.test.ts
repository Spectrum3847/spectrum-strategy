import { describe, expect, it } from "vitest";
import { type FilterId, type FilterResults, filterIds } from "../teams/filters";
import { emptyRow, type TeamRow } from "../teams/rows";
import { flagsOf, headlineOf, sideItems } from "./sideList";

const row = (team: number, over: Partial<TeamRow> = {}): TeamRow => ({
  ...emptyRow(team),
  listed: true,
  ...over,
});

const results = (
  passing: Partial<Record<FilterId, number[]>>,
): FilterResults => ({
  total: 0,
  passing: Object.fromEntries(
    filterIds.map((id) => [id, new Set(passing[id] ?? [])]),
  ) as FilterResults["passing"],
});

describe("flagsOf", () => {
  it("lists what a team can do and its job, in menu order", () => {
    const r = results({ l3: [10], defense: [10], trench: [10] });
    expect(flagsOf(r, 10)).toEqual([
      "Fits under trench",
      "Climbs L3",
      "Plays defense",
    ]);
  });

  it("leaves out the trust checks and teams that do not pass", () => {
    const r = results({ clean: [10], consistent: [10], nopit: [10], l3: [20] });
    expect(flagsOf(r, 10)).toEqual([]);
  });
});

describe("headlineOf", () => {
  it("is the scouted score, else the EPA, else the TBA rank, else blank", () => {
    expect(headlineOf(row(1, { total: 22.04, epa: 41.26 }))).toBe("22.0");
    expect(headlineOf(row(1, { epa: 41.26, rank: 3 }))).toBe("41.3");
    expect(headlineOf(row(1, { epa: 40 }))).toBe("40");
    expect(headlineOf(row(1, { rank: 3 }))).toBe("Rank 3");
    expect(headlineOf(row(1))).toBe("");
  });
});

describe("sideItems", () => {
  it("follows the Teams default order and numbers each place", () => {
    const rows = [
      row(5, { rank: 1 }),
      row(4, { epa: 10, rank: 9 }),
      row(3, { epa: 30 }),
    ];
    const items = sideItems(rows, results({ l3: [3] }));
    expect(items.map((i) => [i.place, i.team])).toEqual([
      [1, 3],
      [2, 4],
      [3, 5],
    ]);
    expect(items[0]).toEqual({
      team: 3,
      place: 1,
      flags: ["Climbs L3"],
      headline: "30",
    });
    expect(items[2]?.headline).toBe("Rank 1");
  });
});
