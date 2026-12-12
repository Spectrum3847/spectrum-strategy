import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { autoCheck } from "./check";
import { parseTracker } from "./data";
import { bestPlans } from "./finder";
import { allPairs, crowdedShare, rankAmong } from "./overlap";
import { matchRobots } from "./plan";

const file = new URL("../../public/tracker/2026cur.json", import.meta.url);
const raw: unknown = existsSync(file)
  ? JSON.parse(readFileSync(file, "utf8"))
  : null;
const data = raw === null ? null : parseTracker(raw, "2026cur");

describe.skipIf(data === null)("the 2026cur file", () => {
  const d = data as NonNullable<typeof data>;

  it("parses every team", () => {
    expect(d.teams.size).toBeGreaterThan(0);
    expect(d.field.L).toBeCloseTo(16.541, 2);
    expect([...d.teams.values()].some((t) => t.routines.length > 0)).toBe(true);
  });

  it("plans a match from real teams", () => {
    const [us, a, b] = [...d.teams.keys()].slice(0, 3) as [
      number,
      number,
      number,
    ];
    const match = { red: [us, a, b], blue: [...d.teams.keys()].slice(3, 6) };
    expect(matchRobots(d, match)).toHaveLength(6);
    const plans = bestPlans(d, match, "red");
    expect(plans.length).toBeGreaterThan(0);
    expect(autoCheck(d, match, "red", {}).missing).toEqual([]);
  });
});

describe.skipIf(data === null)("the 2026cur heat maps", () => {
  const d = data as NonNullable<typeof data>;
  const withHeat = [...d.teams.values()].filter(
    (t) => Object.keys(t.heat).length > 0,
  );

  it("has a grid and a heat map for every team", () => {
    expect(d.field.grid).toMatchObject({ rows: 17, cols: 34, cell: 0.5 });
    expect(withHeat.length).toBe(d.teams.size);
    for (const t of withHeat) {
      expect(Object.keys(t.heat).sort()).toEqual([
        "auto",
        "endgame",
        "match",
        "teleop",
      ]);
    }
  });

  it("keeps every cell on the grid", () => {
    const cells = (d.field.grid?.rows ?? 0) * (d.field.grid?.cols ?? 0);
    for (const t of withHeat) {
      for (const sparse of Object.values(t.heat)) {
        for (const [cell] of sparse) expect(cell).toBeLessThan(cells);
      }
    }
  });

  it("flags about a quarter of the event's pairs at most", () => {
    const pairs = allPairs(d, "teleop");
    expect(pairs.length).toBe((d.teams.size * (d.teams.size - 1)) / 2);
    const flagged = pairs.filter((v) => rankAmong(pairs, v) >= crowdedShare);
    expect(flagged.length / pairs.length).toBeLessThanOrEqual(0.26);
  });

  it("reads near-opponent records with team numbers", () => {
    const records = [...d.teams.values()].flatMap((t) => t.nearOpp);
    expect(records.length).toBeGreaterThan(0);
    for (const r of records) expect(d.teams.has(r.target)).toBe(true);
  });
});
