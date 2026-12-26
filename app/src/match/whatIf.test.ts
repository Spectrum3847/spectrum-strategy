import { describe, expect, it } from "vitest";
import type { EventEntry } from "../data/parse";
import {
  normalCdf,
  readyTeams,
  redWinChance,
  scoutedForecast,
  scoutedWinChance,
  teamForecast,
} from "./whatIf";

const entry = (team: number, n: number, auto: number, teleop: number) =>
  ({
    id: `${team}-${n}`,
    teamNumber: team,
    alliance: "Red",
    tbaMatchKey: `2027test_qm${n}`,
    scoutName: "Scout A",
    updatedAt: "2027-03-01T10:00:00.000Z",
    fieldValues: { autoFuelScored: auto, teleopFuelScored: teleop },
  }) satisfies EventEntry;

const team = (t: number, auto: number, teleop: number) =>
  [auto, auto + 1, auto - 1].map((a, i) =>
    entry(t, i + 1, a, teleop + (i - 1) * 2),
  );

describe("readyTeams", () => {
  it("needs six valid team numbers", () => {
    expect(readyTeams(["1", "2", "3", "4", "5", "6"])).toEqual({
      red: [1, 2, 3],
      blue: [4, 5, 6],
    });
    expect(readyTeams(["1", "2", "3", "4", "5", ""])).toBeNull();
    expect(readyTeams(["1", "2", "3", "4", "5", "x"])).toBeNull();
    expect(readyTeams(["frc1111", "2", "3", "4", "5", "6"])?.red[0]).toBe(1111);
  });
});

describe("normalCdf", () => {
  it("is 0.5 at zero and symmetric", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.5) + normalCdf(-1.5)).toBeCloseTo(1, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
  });
});

describe("scoutedWinChance", () => {
  const strong = [1, 2, 3].flatMap((t) => team(t, 10, 40));
  const weak = [4, 5, 6].flatMap((t) => team(t, 2, 5));

  it("favours the alliance that scores more", () => {
    const chance = scoutedWinChance([1, 2, 3], [4, 5, 6], [...strong, ...weak]);
    expect(chance.missing).toEqual([]);
    expect(chance.red).toBe(0.99);
    expect(
      scoutedWinChance([4, 5, 6], [1, 2, 3], [...strong, ...weak]).red,
    ).toBe(0.01);
  });

  it("names the teams without three entries instead of guessing", () => {
    const chance = scoutedWinChance([1, 2, 3], [4, 5, 7], [...strong, ...weak]);
    expect(chance.red).toBeNull();
    expect(chance.missing).toEqual([7]);
  });
});

describe("scoutedForecast scale", () => {
  const entries = [
    ...[1, 2, 3].flatMap((t) => team(t, 10, 40)),
    ...[4, 5, 6].flatMap((t) => team(t, 8, 30)),
  ];

  it("scales the means and the spread, and leaves the win chance alone", () => {
    const plain = scoutedForecast([1, 2, 3], [4, 5, 6], entries).forecast;
    const scaled = scoutedForecast(
      [1, 2, 3],
      [4, 5, 6],
      entries,
      1.25,
    ).forecast;
    if (!plain || !scaled) throw new Error("expected forecasts");
    expect(scaled.redMean).toBeCloseTo(plain.redMean * 1.25);
    expect(scaled.blueMean).toBeCloseTo(plain.blueMean * 1.25);
    expect(scaled.spread).toBeCloseTo(plain.spread * 1.25);
    expect(scaled.red[0]?.mean).toBeCloseTo((plain.red[0]?.mean ?? 0) * 1.25);
    expect(redWinChance(scaled)).toBeCloseTo(redWinChance(plain), 9);
    expect(
      scoutedWinChance([1, 2, 3], [4, 5, 6], entries, 1.25).red,
    ).toBeCloseTo(scoutedWinChance([1, 2, 3], [4, 5, 6], entries).red ?? 0, 9);
  });
});

describe("teamForecast", () => {
  it("counts a match once however many scouts watched it", () => {
    const crowd = [entry(1, 1, 5, 20), entry(1, 1, 5, 20), entry(1, 1, 5, 20)];
    expect(teamForecast(1, crowd)).toBeNull();
    const three = [...crowd, entry(1, 2, 5, 20), entry(1, 3, 8, 26)];
    expect(teamForecast(1, three)).toMatchObject({ matches: 3, mean: 28 });
  });

  it("counts a no-show as 0 but not toward the minimum", () => {
    const absent = {
      ...entry(1, 3, 0, 0),
      fieldValues: {
        starting: "No Show",
        autoFuelScored: 0,
        teleopFuelScored: 0,
      },
    };
    const two = [entry(1, 1, 5, 25), entry(1, 2, 5, 25)];
    expect(teamForecast(1, [...two, absent])).toBeNull();
    expect(teamForecast(1, [...two, absent, entry(1, 4, 5, 25)])).toMatchObject(
      { matches: 4, mean: 22.5 },
    );
  });

  it("blends a thin spread with a usual one until six matches", () => {
    const steady = (n: number) =>
      Array.from({ length: n }, (_, i) => entry(1, i + 1, 20, 80));
    expect(teamForecast(1, steady(3))?.sd).toBeCloseTo(Math.sqrt(0.5) * 35);
    expect(teamForecast(1, steady(6))?.sd).toBe(0);
  });
});
