import { describe, expect, it } from "vitest";
import type { PitEntry } from "../data/parse";
import { filterGallery, galleryRows } from "./gallery";

const teams = [
  { number: 1111, nickname: "Alpha" },
  { number: 2222, nickname: "Beta" },
  { number: 3333, nickname: "Gamma" },
];

function entry(team: number, over: Partial<PitEntry> = {}): PitEntry {
  return {
    id: `e${team}`,
    teamNumber: team,
    eventKey: "2027test",
    fieldValues: {},
    authorUid: "u",
    scoutName: "A",
    updatedAt: "2027-03-05T18:00:00.000Z",
    photoKeys: [],
    ...over,
  };
}

const shot = (key: string, issues: never[] | ("blurry" | "dark")[] = []) => ({
  key,
  issues: [...issues],
});

const entries = [
  entry(1111, {
    photoKeys: ["a", "b", "c"],
    photoViews: { corner: shot("a"), corner2: shot("b"), mechanism: shot("c") },
  }),
  entry(2222, {
    photoKeys: ["d"],
    photoViews: { corner: shot("d", ["blurry"]) },
  }),
];

describe("gallery", () => {
  const rows = galleryRows(teams, entries, "2027test");

  it("has a row per team with its coverage", () => {
    expect(rows.map((r) => [r.team, r.shots, r.flagged])).toEqual([
      [1111, 3, false],
      [2222, 1, true],
      [3333, 0, false],
    ]);
  });

  it("filters to teams missing views, with no photos, or with a flagged one", () => {
    const teamsOf = (f: Parameters<typeof filterGallery>[1]) =>
      filterGallery(rows, f).map((r) => r.team);
    expect(teamsOf("all")).toEqual([1111, 2222, 3333]);
    expect(teamsOf("missing")).toEqual([2222, 3333]);
    expect(teamsOf("none")).toEqual([3333]);
    expect(teamsOf("flagged")).toEqual([2222]);
  });

  it("ignores another event's entries", () => {
    const other = galleryRows(teams, entries, "2026other");
    expect(other.every((r) => r.photos.length === 0)).toBe(true);
  });
});
