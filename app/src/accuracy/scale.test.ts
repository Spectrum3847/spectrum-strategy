import { describe, expect, it } from "vitest";
import type { AllianceFuel } from "../data/tbaBreakdown";
import {
  allianceCaptures,
  fuelScale,
  lowCaptureCount,
  scaleNote,
} from "./scale";

const event = "2027test";

const official = (
  n: number,
  alliance: "red" | "blue",
  teams: number[],
  count: number,
): AllianceFuel => ({
  matchKey: `${event}_qm${n}`,
  alliance,
  teams,
  count,
});

const entry = (team: number, n: number, auto: number, teleop: number) => ({
  tbaMatchKey: `${event}_qm${n}`,
  teamNumber: team,
  fieldValues: { autoFuelScored: auto, teleopFuelScored: teleop },
});

function scouted(count: number, officialCount = 40) {
  const alliances: AllianceFuel[] = [];
  const entries = [];
  for (let n = 1; n <= count; n++) {
    alliances.push(official(n, "red", [1, 2, 3], officialCount));
    for (const team of [1, 2, 3]) entries.push(entry(team, n, 4, 6));
  }
  return { alliances, entries };
}

describe("allianceCaptures", () => {
  it("sums the three robots against the official count", () => {
    const { alliances, entries } = scouted(1);
    expect(allianceCaptures(alliances, entries)).toEqual([
      { matchKey: `${event}_qm1`, scouted: 30, official: 40 },
    ]);
  });

  it("skips an alliance with a robot not scouted", () => {
    const { alliances, entries } = scouted(1);
    expect(allianceCaptures(alliances, entries.slice(1))).toEqual([]);
  });

  it("averages two scouts on one robot", () => {
    const { alliances, entries } = scouted(1);
    const more = [...entries, entry(1, 1, 8, 12)];
    expect(allianceCaptures(alliances, more)[0]?.scouted).toBe(35);
  });

  it("skips an alliance of fewer than three teams and entries with no count", () => {
    const short = [official(1, "red", [1, 2], 40)];
    expect(allianceCaptures(short, scouted(1).entries)).toEqual([]);
    const blank = [
      {
        tbaMatchKey: `${event}_qm1`,
        teamNumber: 1,
        fieldValues: {},
      },
    ];
    expect(allianceCaptures(scouted(1).alliances, blank)).toEqual([]);
  });

  it("matches the key without case", () => {
    const { alliances, entries } = scouted(1);
    const upper = entries.map((e) => ({
      ...e,
      tbaMatchKey: e.tbaMatchKey.toUpperCase(),
    }));
    expect(allianceCaptures(alliances, upper)).toHaveLength(1);
  });
});

describe("fuelScale", () => {
  it("is official over scouted", () => {
    const { alliances, entries } = scouted(10);
    const scale = fuelScale(allianceCaptures(alliances, entries));
    expect(scale?.k).toBeCloseTo(40 / 30);
    expect(scale?.alliances).toBe(10);
  });

  it("is null below ten alliances", () => {
    const { alliances, entries } = scouted(9);
    expect(fuelScale(allianceCaptures(alliances, entries))).toBeNull();
  });

  it("clamps to 0.8 and 1.4", () => {
    const high = scouted(10, 100);
    expect(fuelScale(allianceCaptures(high.alliances, high.entries))?.k).toBe(
      1.4,
    );
    const low = scouted(10, 10);
    expect(fuelScale(allianceCaptures(low.alliances, low.entries))?.k).toBe(
      0.8,
    );
  });

  it("is null when nothing was scouted", () => {
    const zero = Array.from({ length: 10 }, (_, i) => ({
      matchKey: `${event}_qm${i + 1}`,
      scouted: 0,
      official: 40,
    }));
    expect(fuelScale(zero)).toBeNull();
  });

  it("is null when every official count is zero, but one zero alliance counts", () => {
    const row = (i: number, official: number) => ({
      matchKey: `${event}_qm${i + 1}`,
      scouted: 30,
      official,
    });
    const none = Array.from({ length: 10 }, (_, i) => row(i, 0));
    expect(fuelScale(none)).toBeNull();
    const one = Array.from({ length: 10 }, (_, i) => row(i, i === 0 ? 0 : 36));
    expect(fuelScale(one)?.alliances).toBe(10);
  });
});

describe("scaleNote", () => {
  it("names the scale and the alliances behind it", () => {
    expect(scaleNote({ k: 1.1234, alliances: 40 })).toBe(
      "scaled x1.12 from 40 alliances",
    );
  });

  it("says nothing without a scale or within a hundredth of 1", () => {
    expect(scaleNote(null)).toBeNull();
    expect(scaleNote({ k: 1.004, alliances: 40 })).toBeNull();
  });
});

describe("lowCaptureCount", () => {
  it("counts recent alliances under 75 percent", () => {
    const alliances = [
      official(20, "red", [1, 2, 3], 100),
      official(20, "blue", [4, 5, 6], 100),
      official(5, "red", [1, 2, 3], 100),
    ];
    const captures = [
      { matchKey: `${event}_qm20`, scouted: 74, official: 100 },
      { matchKey: `${event}_qm20`, scouted: 75, official: 100 },
      { matchKey: `${event}_qm5`, scouted: 10, official: 100 },
    ];
    expect(lowCaptureCount(captures, alliances)).toBe(1);
  });

  it("counts the last ten matches, measured from the last one played", () => {
    const alliances = [official(20, "red", [7, 8, 9], 100)];
    const captures = [
      { matchKey: `${event}_qm11`, scouted: 10, official: 100 },
      { matchKey: `${event}_qm10`, scouted: 10, official: 100 },
    ];
    expect(lowCaptureCount(captures, alliances)).toBe(1);
  });
});
