import { describe, expect, it } from "vitest";
import bundledPit from "../../../assets/pit_scout_config_default.json";
import bundled from "../../../assets/scout_config_default.json";
import type { EventEntry, PitEntry } from "../data/parse";
import { buildRobots } from "../match/robots";
import { parseConfig } from "../scout/config";
import {
  autoClimbPoints,
  climbPoints,
  edgeText,
  phaseEdges,
  phaseSplit,
  phaseTotal,
} from "./phases";

const entry = (
  id: string,
  team: number,
  key: string,
  values: Record<string, unknown>,
): EventEntry => ({
  id,
  teamNumber: team,
  alliance: "Red",
  tbaMatchKey: key,
  scoutName: "Scout A",
  updatedAt: "2027-03-01T10:00:00.000Z",
  fieldValues: values,
});

const rows = buildRobots({
  config: parseConfig(bundled),
  pitConfig: parseConfig(bundledPit),
  matchKey: "2027test_qm3",
  red: [1111, 2222, 3333],
  blue: [4444, 5555, 6666],
  entries: [
    entry("a", 1111, "2027test_qm1", {
      autoFuelScored: 4,
      teleopFuelScored: 10,
      eMiddle: "Successful",
    }),
    entry("b", 1111, "2027test_qm2", {
      autoFuelScored: 6,
      teleopFuelScored: 20,
      eLow: "Successful",
    }),
    entry("c", 4444, "2027test_qm1", {
      autoFuelScored: 2,
      teleopFuelScored: 5,
    }),
  ],
  pit: [] as PitEntry[],
  nicknames: new Map(),
  epa: null,
});
const red = rows.filter((r) => r.side === "red");
const blue = rows.filter((r) => r.side === "blue");

describe("climbPoints", () => {
  it("is the made climbs at their level points, per scouted match", () => {
    expect(climbPoints(red[0] as (typeof rows)[number])).toBe(15);
  });

  it("is 0 for a robot nobody scouted", () => {
    expect(climbPoints(red[1] as (typeof rows)[number])).toBe(0);
  });
});

describe("autoClimbPoints", () => {
  it("is the auto climbs made, per scouted match", () => {
    const row = {
      ...(red[0] as (typeof rows)[number]),
      matches: 4,
      autoClimbTally: { made: 2, tries: 3 },
    };
    expect(autoClimbPoints(row)).toBe(7.5);
    expect(phaseSplit([row]).auto).toBe((row.auto ?? 0) + 7.5);
  });

  it("is 0 for a robot nobody scouted", () => {
    expect(autoClimbPoints(red[1] as (typeof rows)[number])).toBe(0);
  });
});

describe("phaseSplit", () => {
  it("adds the robots' typical fuel and climb points", () => {
    expect(phaseSplit(red)).toEqual({ auto: 5, teleop: 15, climb: 15 });
    expect(phaseSplit(blue)).toEqual({ auto: 2, teleop: 5, climb: 0 });
    expect(phaseTotal(phaseSplit(red))).toBe(35);
  });

  it("scales the fuel and not the climb", () => {
    expect(phaseSplit(red, 2)).toEqual({ auto: 10, teleop: 30, climb: 15 });
  });
});

describe("phaseEdges", () => {
  it("is our points minus theirs for each phase, in whole points", () => {
    const edges = phaseEdges(phaseSplit(red), phaseSplit(blue));
    expect(edges.map((e) => [e.label, e.diff])).toEqual([
      ["Auto", 3],
      ["Teleop", 10],
      ["Climb", 15],
    ]);
  });

  it("says who is ahead in words", () => {
    expect(edgeText(5)).toBe("5 ahead");
    expect(edgeText(-3)).toBe("3 behind");
    expect(edgeText(0)).toBe("even");
  });
});
