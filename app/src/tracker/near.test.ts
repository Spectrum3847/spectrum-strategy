import { describe, expect, it } from "vitest";
import bundled from "../../../assets/scout_config_default.json";
import type { EventMatch } from "../data/tbaEvent";
import { parseConfig } from "../scout/config";
import type { StatInput } from "../team/stats";
import {
  effectOn,
  meanDiff,
  mostOften,
  nearedLines,
  nearLines,
  type Scouting,
} from "./near";
import { makeData } from "./tracker.fixture";

const eventKey = "2027test";
const config = parseConfig(bundled);

const scouted = (team: number, fuel: Record<number, number>) =>
  Object.entries(fuel).map(
    ([n, teleopFuelScored]): StatInput => ({
      id: `${team}-${n}`,
      matchKey: `${eventKey}_qm${n}`,
      fieldValues: { teleopFuelScored },
    }),
  );

const match = (n: number, red: number[], blue: number[]): EventMatch => ({
  key: `${eventKey}_qm${n}`,
  level: "qm",
  red,
  blue,
  redScore: null,
  blueScore: null,
  winner: null,
});

const scouting: Scouting = {
  config,
  eventKey,
  matches: [
    match(5, [118, 1, 2], [254, 3, 4]),
    match(6, [254, 118, 5], [6, 7, 8]),
    match(7, [254, 9, 10], [11, 12, 13]),
  ],
  inputs: new Map([
    [254, scouted(254, { 1: 10, 2: 10, 3: 12, 4: 10, 5: 2, 7: 9 })],
    [9, scouted(9, { 1: 5, 2: 5 })],
  ]),
};

describe("effectOn", () => {
  it("compares the points in the match with the robot's others", () => {
    const e = effectOn(scouting, 254, "qm5", 118);
    expect(e?.got).toBe(2);
    expect(e?.usual).toBeCloseTo(10.2, 1);
    expect(e?.diff).toBeCloseTo(-8.2, 1);
  });

  it("needs the schedule to have the two as opponents", () => {
    expect(effectOn(scouting, 254, "qm6", 118)).toBeNull();
    expect(effectOn(scouting, 254, "qm5", 3)).toBeNull();
    expect(effectOn(scouting, 254, "qm99", 118)).toBeNull();
  });

  it("is null without scouting of that match", () => {
    expect(effectOn(scouting, 118, "qm5", 254)).toBeNull();
    expect(effectOn(scouting, 254, "qm6", 6)).toBeNull();
  });

  it("is null when the robot has too few other matches", () => {
    const few: Scouting = {
      ...scouting,
      matches: [match(2, [9, 1, 2], [3, 4, 5]), match(1, [1, 2, 3], [9, 4, 5])],
    };
    expect(effectOn(few, 9, "qm2", 3)).toBeNull();
  });
});

describe("meanDiff", () => {
  it("averages the effects found and counts them", () => {
    const a = { got: 2, usual: 10, diff: -8 };
    const b = { got: 12, usual: 10, diff: 2 };
    expect(meanDiff([a, null, b])).toEqual({ diff: -3, n: 2 });
  });

  it("is null when there are none", () => {
    expect(meanDiff([null, null])).toBeNull();
    expect(meanDiff([])).toBeNull();
  });
});

describe("near lines", () => {
  const data = makeData(
    { 7: [], 118: [], 254: [] },
    {},
    {
      118: {
        defending: [
          { match: "qm9", target: "254", near2m: 0.4, oppZone: 0.5 },
          { match: "qm5", target: "254", near2m: 0.3, oppZone: 0.6 },
        ],
        defended: [
          { match: "qm6", by: ["254", "7"], near2m: 0.1 },
          { match: "qm2", by: ["254"], near2m: 0.2 },
        ],
      },
    },
  );
  const info = data.teams.get(118) as NonNullable<
    ReturnType<typeof data.teams.get>
  >;

  it("lists what the team did in play order, with the opponent's points", () => {
    const lines = nearLines(scouting, info, 118);
    expect(lines.map((l) => l.record.match)).toEqual(["qm5", "qm9"]);
    expect(lines[0]?.effect?.got).toBe(2);
    expect(lines[1]?.effect).toBeNull();
  });

  it("lists who was near the team, with the team's own points", () => {
    const own: Scouting = {
      ...scouting,
      inputs: new Map([[118, scouted(118, { 1: 8, 2: 8, 3: 8, 5: 4, 6: 3 })]]),
    };
    const lines = nearedLines(own, info, 118);
    expect(lines.map((l) => l.record.match)).toEqual(["qm2", "qm6"]);
    expect(lines[0]?.effect).toBeNull();
    expect(lines[1]?.effect?.got).toBe(3);
  });
});

describe("mostOften", () => {
  it("counts the teams that were near most often", () => {
    const records = [
      { match: "qm1", by: [3, 9], within2m: null },
      { match: "qm2", by: [9], within2m: null },
      { match: "qm3", by: [4], within2m: null },
    ];
    expect(mostOften(records, 2)).toEqual([
      [9, 2],
      [3, 1],
    ]);
  });
});
