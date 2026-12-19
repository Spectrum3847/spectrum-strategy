import { describe, expect, it } from "vitest";
import bundled from "../../../assets/scout_config_default.json";
import type { EventEntry } from "../data/parse";
import { parseConfig } from "../scout/config";
import { groupByMatch } from "../team/stats";
import { buildModels, defaultFuel, towerPerMatch } from "./models";

const config = parseConfig(bundled);

const entry = (
  team: number,
  n: number,
  values: Record<string, unknown>,
): EventEntry => ({
  id: `${team}-${n}`,
  teamNumber: team,
  alliance: "Red",
  tbaMatchKey: `2027test_qm${n}`,
  scoutName: "Scout A",
  updatedAt: "2027-03-01T10:00:00.000Z",
  fieldValues: values,
});

const climber = (team: number) =>
  [0, 1, 2, 3].map((i) =>
    entry(team, i + 1, {
      autoFuelScored: 10 + i,
      teleopFuelScored: 30 + i,
      eHigh: i < 2 ? "Successful" : "Failed",
      auLow: i === 0 ? "Successful" : "N/A",
    }),
  );

describe("towerPerMatch", () => {
  it("scores the highest made level and a made auto climb", () => {
    const inputs = climber(1).map((e) => ({
      id: e.id,
      matchKey: e.tbaMatchKey ?? e.id,
      fieldValues: e.fieldValues,
    }));
    expect(towerPerMatch(config, groupByMatch(inputs))).toEqual([45, 30, 0, 0]);
  });
});

describe("buildModels", () => {
  const entries = [...climber(1), ...climber(2)];
  const models = buildModels(config, entries, [1, 2, 3], 1);

  it("builds a model for every team", () => {
    expect([...models.keys()]).toEqual([1, 2, 3]);
  });

  it("reads fuel from a team's own entries", () => {
    const own = models.get(1);
    expect(own?.fuelMean).toBeGreaterThan(38);
    expect(own?.fuelMean).toBeLessThan(46);
    expect(own?.strengthSd).toBeLessThan(own?.fuelSd ?? 0);
  });

  it("gives a team without a forecast the event average and a wide spread", () => {
    const blank = models.get(3);
    expect(blank?.fuelMean).toBeCloseTo(models.get(1)?.fuelMean ?? 0, 5);
    expect(blank?.fuelSd).toBeGreaterThanOrEqual(8);
    expect(blank?.strengthSd).toBeGreaterThan(blank ? blank.fuelSd / 2 : 0);
  });

  it("uses a default average when no team is scouted", () => {
    const none = buildModels(config, [], [1, 2], 1);
    expect(none.get(1)?.fuelMean).toBe(defaultFuel);
    expect(none.get(1)?.tower).toEqual([[0, 1]]);
  });

  it("scales fuel by k", () => {
    const scaled = buildModels(config, entries, [1, 2, 3], 1.25);
    expect(scaled.get(1)?.fuelMean).toBeCloseTo(
      (models.get(1)?.fuelMean ?? 0) * 1.25,
      5,
    );
  });

  it("keeps tower chances adding to one", () => {
    for (const m of models.values()) {
      expect(m.tower.reduce((s, [, p]) => s + p, 0)).toBeCloseTo(1, 9);
    }
  });
});
