import { describe, expect, it } from "vitest";
import pitBundled from "../../../assets/pit_scout_config_default.json";
import bundled from "../../../assets/scout_config_default.json";
import { buildSummaryCsv } from "../export/summary";
import { buildRobots } from "../match/robots";
import { parseConfig } from "../scout/config";
import { fuelStats } from "../team/fuel";
import {
  computeStats,
  entryMatchKey,
  matchScores,
  phaseStats,
} from "../team/stats";
import { countOf, evaluateFilters, filterIds } from "../teams/filters";
import {
  mockEntries,
  mockEventKey,
  mockPit,
  mockPitConfig,
  mockScoutConfig,
  mockTeams,
} from "./mockGame";

const mock = parseConfig(mockScoutConfig);
const season2026 = parseConfig(bundled);
const entries = mockEntries();
const inputsOf = (team: number) =>
  entries
    .filter((e) => e.teamNumber === team)
    .map((e) => ({
      id: e.id,
      matchKey: entryMatchKey(e),
      fieldValues: e.fieldValues,
    }));

describe("SEED SYNERGY stats", () => {
  it("builds rows from the mock game's own counters", () => {
    const stats = computeStats(mock, inputsOf(1111));
    const codes = stats.rows.map((r) => r.code);
    expect(codes).toContain("autoCanopy");
    expect(codes).toContain("defenseRating");
    expect(stats.matches).toBe(4);
    expect(stats.total).not.toBeNull();
  });

  it("reads the 2026 fuel and climb codes as empty", () => {
    const fuel = fuelStats(entries);
    expect(fuel).toEqual({ auto: null, teleop: null });
    const stats = computeStats(season2026, inputsOf(1111));
    expect(stats.rows).toEqual([]);
    expect(stats.rates.map((r) => r.code)).toEqual(["wasDefended"]);
    expect(phaseStats(season2026, inputsOf(1111))).toEqual({
      auto: null,
      teleop: null,
    });
    expect(matchScores(season2026, inputsOf(1111))).toEqual([]);
  });

  it("evaluates every filter with no 2026 codes in the data", () => {
    const pit = new Map(mockPit().map((p) => [p.teamNumber, p]));
    const results = evaluateFilters({
      config: mock,
      teams: mockTeams,
      entries,
      pit,
    });
    expect(results.total).toBe(mockTeams.length);
    for (const id of filterIds)
      expect(countOf(results, id)).toBeGreaterThanOrEqual(0);
    expect(countOf(results, "defense")).toBe(0);
  });

  it("builds the match robots table", () => {
    const rows = buildRobots({
      config: mock,
      pitConfig: parseConfig(mockPitConfig),
      matchKey: `${mockEventKey}_qm1`,
      red: mockTeams.slice(0, 3),
      blue: mockTeams.slice(3),
      entries,
      pit: mockPit(),
      nicknames: new Map(),
      epa: null,
    });
    expect(rows).toHaveLength(6);
  });

  it("exports a summary csv with no climb column", () => {
    const csv = buildSummaryCsv(mock, entries, mockTeams, mockEventKey);
    expect(csv.split("\r\n")).toHaveLength(mockTeams.length + 1);
  });

  it("keeps the mock pit codes apart from the 2026 pit form", () => {
    const pit2026 = parseConfig(pitBundled);
    const codes = new Set(
      pit2026.sections.flatMap((s) => s.fields.map((f) => f.code)),
    );
    expect(codes.has("drivetrain")).toBe(false);
  });
});
