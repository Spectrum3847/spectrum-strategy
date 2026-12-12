import { describe, expect, it } from "vitest";
import bundled from "../../../assets/scout_config_default.json";
import type { AccuracyEntry } from "../accuracy/opr";
import type { EventMatch } from "../data/tbaEvent";
import { parseConfig } from "../scout/config";
import { parseTracker } from "./data";
import { minOverall, minPerScout, startCheck } from "./startCheck";
import { eventKey, makeData, rawTracker, run } from "./tracker.fixture";

const config = parseConfig(bundled);
const matches = (n: number): EventMatch[] =>
  Array.from({ length: n }, (_, i) => ({
    key: `${eventKey}_qm${i + 1}`,
    level: "qm",
    red: [1, 2, 3],
    blue: [4, 5, 6],
    redScore: null,
    blueScore: null,
    winner: null,
  }));

const runs = (zone: string, n: number) =>
  Array.from({ length: n }, (_, i) =>
    run(`qm${i + 1}`, "depot", zone, [2, 7], [8, 7]),
  );

const entry = (
  match: number,
  team: number,
  scout: string,
  said: string,
): AccuracyEntry => ({
  tbaMatchKey: `${eventKey}_qm${match}`,
  teamNumber: team,
  rawValues: { starting: said, scouter: scout },
});

const data = makeData({
  1: [{ name: "A", runs: runs("Depot Trench", 6) }],
  2: [{ name: "A", runs: runs("Outpost Trench", 2) }],
});

describe("startCheck", () => {
  it("compares a scout's start with the tracker's for the same team and match", () => {
    const check = startCheck(
      data,
      config,
      [
        entry(1, 1, "Ann", "Depot Trench"),
        entry(2, 1, "Ann", "Center Hub"),
        entry(1, 2, "Bo", "outpost trench"),
      ],
      matches(6),
    );
    expect(check.pairs).toHaveLength(3);
    expect(check.agree).toBe(2);
    const ann = check.scouts.find((s) => s.name === "Ann");
    expect(ann?.pairs.find((p) => !p.agree)).toMatchObject({
      match: "qm2",
      team: 1,
      said: "Center Hub",
      saw: "Depot Trench",
    });
  });

  it("does not grade a scout below the minimum, nor the event below its own", () => {
    const some = Array.from({ length: minPerScout - 1 }, (_, i) =>
      entry(i + 1, 1, "Ann", "Depot Trench"),
    );
    const check = startCheck(data, config, some, matches(6));
    expect(check.scouts[0]?.enough).toBe(false);
    expect(check.enough).toBe(false);
    expect(minOverall).toBeGreaterThan(minPerScout);
  });

  it("grades a scout from the minimum of compared starts", () => {
    const some = Array.from({ length: minPerScout }, (_, i) =>
      entry(i + 1, 1, "Ann", "Depot Trench"),
    );
    expect(startCheck(data, config, some, matches(6)).scouts[0]?.enough).toBe(
      true,
    );
  });

  it("skips entries a lead keyed in by hand", () => {
    const keyed = {
      ...entry(1, 1, "Ann", "Depot Trench"),
      addedManually: true,
    };
    const check = startCheck(data, config, [keyed], matches(6));
    expect(check.pairs).toHaveLength(0);
  });

  it("counts no robot scouted twice in one match", () => {
    const check = startCheck(
      data,
      config,
      [
        entry(1, 1, "Ann", "Depot Trench"),
        entry(1, 1, "Bo", "Depot Trench"),
        entry(2, 1, "Ann", "Depot Trench"),
      ],
      matches(6),
    );
    expect(check.pairs.map((p) => p.match)).toEqual(["qm2"]);
  });

  it("skips no shows, blank starts, entries without a scout and other matches", () => {
    const check = startCheck(
      data,
      config,
      [
        entry(1, 1, "Ann", "No Show"),
        entry(2, 1, "Ann", ""),
        entry(3, 1, "", "Depot Trench"),
        { ...entry(1, 1, "Ann", "Depot Trench"), tbaMatchKey: "2027test_qm9" },
        { ...entry(1, 1, "Ann", "Depot Trench"), tbaMatchKey: null },
        entry(1, 9, "Ann", "Depot Trench"),
      ],
      matches(6),
    );
    expect(check.pairs).toHaveLength(0);
  });

  it("uses only matches where the schedule has the team", () => {
    const away = matches(6).map((m) => ({ ...m, red: [7, 8, 9] }));
    const check = startCheck(
      data,
      config,
      [entry(1, 1, "Ann", "Depot Trench")],
      away,
    );
    expect(check.pairs).toHaveLength(0);
  });

  it("uses only starts the tracker saw", () => {
    const raw = rawTracker({
      1: [{ name: "A", runs: runs("Depot Trench", 2) }],
    });
    const team = (raw.teams as Record<number, { autos: object[] }>)[1];
    team?.autos.forEach((auto, i, all) => {
      all[i] = { ...auto, startSource: "routine" };
    });
    const inferred = parseTracker(raw, eventKey);
    expect(inferred).not.toBeNull();
    const check = startCheck(
      inferred as NonNullable<typeof inferred>,
      config,
      [entry(1, 1, "Ann", "Depot Trench")],
      matches(2),
    );
    expect(check.pairs).toHaveLength(0);
  });
});
