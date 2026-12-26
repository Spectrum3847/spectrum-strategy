import { describe, expect, it } from "vitest";
import type { AllianceFuel } from "../data/tbaBreakdown";
import { parseConfig, type Values } from "../scout/config";
import type { ScoutShifts } from "../scout/credit";
import { type ReviewEntry, reviewState } from "../scout/review";
import type { ScheduledMatch } from "../scout/schedule";
import {
  type Context,
  sameRobot,
  scoutClimb,
  suggest,
  worthRescout,
} from "./suggest";

const climbChoices = {
  "N/A": "Not Attempted",
  Failed: "Failed",
  Successful: "Successful",
};
const config = parseConfig({
  title: "T",
  revision: 1,
  sections: [
    {
      name: "Autonomous",
      fields: [
        {
          code: "starting",
          title: "Start",
          type: "select",
          choices: { "No Show": "No Show", Left: "Left" },
        },
        { code: "autoFuelScored", title: "Fuel", type: "counter" },
        {
          code: "auLow",
          title: "Level 1 Climb",
          type: "select",
          choices: climbChoices,
        },
      ],
    },
    {
      name: "Teleop",
      fields: [{ code: "teleopFuelScored", title: "Fuel", type: "counter" }],
    },
    {
      name: "Endgame",
      fields: [
        {
          code: "eLow",
          title: "Low Climb (L1)",
          type: "select",
          choices: climbChoices,
        },
        {
          code: "eHigh",
          title: "High Climb (L3)",
          type: "select",
          choices: climbChoices,
        },
      ],
    },
  ],
});

const match = (n: number, actualTime: number | null = null) => ({
  key: `2027test_qm${n}`,
  compLevel: "qm",
  matchNumber: n,
  red: [1001, 1002, 1003],
  blue: [1004, 1005, 1006],
  actualTime,
});
const start13 = Date.parse("2027-03-01T15:10:00.000Z") / 1000;
const schedule: ScheduledMatch[] = [match(12), match(13, start13), match(14)];

let nextId = 0;
const entry = (
  station: string,
  team: number,
  name: string,
  values: Values = {},
  over: Partial<ReviewEntry> = {},
): ReviewEntry => ({
  id: `e${nextId++}`,
  tbaMatchKey: "2027test_qm12",
  teamNumber: team,
  fieldValues: { robot: station, ...values },
  updatedAt: "2027-03-01T15:00:00.000Z",
  scoutName: name,
  ...over,
});

const later = "2027-03-01T15:05:00.000Z";

const shifts = (at: Record<string, string>): ScoutShifts => ({
  roster: Object.values(at).map((name) => ({ uid: "", name })),
  rotations: Object.keys(at).map((station) => ({
    uid: "",
    blocks: [{ startMatch: 1, endMatch: 20, station }],
  })),
  colors: new Map(),
  texts: new Map(),
  matchCount: 20,
  authorUid: "u1",
  authorDisplayName: "Lead A",
});

const context = (
  counted: ReviewEntry[],
  over: Partial<Context> = {},
): Context => ({
  config,
  schedule,
  counted,
  shifts: null,
  official: [],
  myTeam: 1001,
  picked: new Set(),
  ...over,
});

function run(entries: ReviewEntry[], over: Partial<Context> = {}) {
  const [problem] = reviewState(entries, [], schedule).problems.filter(
    (p) => p.twoCopies,
  );
  if (!problem) throw new Error("no two-copies problem");
  const out = suggest(problem, context(entries, over));
  if (!out?.others[0]) throw new Error("no suggestion");
  return { ...out, other: out.others[0] };
}

const texts = (reasons: Array<{ text: string }>) =>
  reasons.map((r) => r.text).join("\n");

const red = (over: Partial<AllianceFuel> = {}): AllianceFuel => ({
  matchKey: "2027test_qm12",
  alliance: "red",
  teams: [1001, 1002, 1003],
  count: 100,
  ...over,
});

describe("suggest", () => {
  it("counts a team the schedule does not have there against a copy", () => {
    const a = entry("R1", 1001, "Scout A");
    const b = entry("R1", 1002, "Scout B", {}, { updatedAt: later });
    const out = run([a, b]);
    expect(out.best.copy.entry.id).toBe(a.id);
    expect(out.other.score).toBe(-3);
    expect(texts(out.other.reasons)).toContain("schedule has 1001 here");
    expect(out.confidence).toBe("clear");
  });

  it("says there is not enough to say when nothing differs", () => {
    const a = entry("R1", 1001, "Scout A");
    const b = entry("R1", 1001, "Scout B", {}, { updatedAt: later });
    const out = run([a, b]);
    expect(out.confidence).toBe("unsure");
    expect(out.best.copy.entry.id).toBe(b.id);
    expect(out.other.action).toBe("aside");
  });

  it("uses the shift grid and finds the copy's home station", () => {
    const a = entry("R1", 1001, "Scout A");
    const b = entry("R1", 1001, "Scout B");
    const out = run([a, b], {
      shifts: shifts({ R1: "Scout A", B1: "Scout B" }),
    });
    expect(out.best.score).toBe(2);
    expect(out.other.score).toBe(-2);
    expect(out.confidence).toBe("clear");
    expect(out.other.home).toEqual({
      matchKey: "2027test_qm12",
      station: "B1",
      teamNumber: 1004,
      free: true,
    });
    expect(texts(out.other.reasons)).toContain("on shift at Blue 1, not here");
  });

  it("puts a copy saved during the next match there", () => {
    const a = entry("R2", 1002, "Scout A");
    const b = entry(
      "R2",
      1002,
      "Scout B",
      {},
      { createdAt: "2027-03-01T15:13:00.000Z" },
    );
    const out = run([a, b]);
    expect(out.confidence).toBe("probably");
    expect(out.other.home).toMatchObject({
      matchKey: "2027test_qm13",
      station: "R2",
    });
    expect(texts(out.other.reasons)).toContain("nobody scouted Q13 Red 2");
  });

  it.each(["2027-03-01T15:12:00.000Z", "2027-03-01T15:26:00.000Z"])(
    "ignores the time when saved at %s",
    (createdAt) => {
      const a = entry("R2", 1002, "Scout A");
      const b = entry("R2", 1002, "Scout B", {}, { createdAt });
      expect(run([a, b]).confidence).toBe("unsure");
    },
  );

  it("ignores the time when the next match was scouted", () => {
    const a = entry("R2", 1002, "Scout A");
    const b = entry(
      "R2",
      1002,
      "Scout B",
      {},
      { createdAt: "2027-03-01T15:13:00.000Z" },
    );
    const c = entry(
      "R2",
      1002,
      "Scout C",
      {},
      { tbaMatchKey: "2027test_qm13" },
    );
    expect(run([a, b, c]).other.home).toBeNull();
  });

  it("guesses the only station nobody scouted", () => {
    const a = entry("R1", 1001, "Scout A");
    const b = entry("R1", 1001, "Scout B");
    const rest = ["R2", "R3", "B2", "B3"].map((s) => entry(s, 1, s));
    const out = run([a, b, ...rest]);
    expect(out.other.home).toMatchObject({ station: "B1" });
    expect(texts(out.other.reasons)).toContain(
      "Blue 1 is the only robot nobody scouted in Q12",
    );
  });

  it("matches the climb against the official one", () => {
    const a = entry("R1", 1001, "Scout A", { eHigh: "Successful" });
    const b = entry("R1", 1001, "Scout B", { eHigh: "Failed" });
    const out = run([a, b], {
      official: [red({ robotClimbs: [3, null, null] })],
    });
    expect(out.best.copy.entry.id).toBe(a.id);
    expect(out.best.score).toBe(1);
    expect(out.other.score).toBe(-2);
    expect(out.confidence).toBe("clear");
  });

  const fuel = (first: number, second: number) => {
    const a = entry("R1", 1001, "Scout A", { teleopFuelScored: first });
    const b = entry("R1", 1001, "Scout B", { teleopFuelScored: second });
    const mates = [
      entry("R2", 1002, "Scout C", { teleopFuelScored: 30 }),
      entry("R3", 1003, "Scout D", { teleopFuelScored: 30 }),
    ];
    return { a, b, out: run([a, b, ...mates], { official: [red()] }) };
  };

  it("gives the fuel point to the clearly closer total", () => {
    const { a, out } = fuel(40, 30);
    expect(out.best.copy.entry.id).toBe(a.id);
    expect(out.best.score).toBe(1);
  });

  it("needs the two fuel errors to differ by 10", () => {
    expect(fuel(40, 31).out.best.score).toBe(0);
  });
});

describe("same or different robot", () => {
  const problem = () => {
    const state = reviewState(
      [entry("R1", 1001, "x"), entry("R1", 1001, "y")],
      [],
      schedule,
    );
    const [p] = state.problems;
    if (!p) throw new Error("no problem");
    return p;
  };
  const compare = (
    a: Values,
    b: Values,
    home: Parameters<typeof sameRobot>[2] = null,
    official: AllianceFuel[] = [],
  ) =>
    sameRobot(
      entry("R1", 1001, "Scout A", a),
      entry("R1", 1001, "Scout B", b),
      home,
      problem(),
      context([], { official }),
    );
  const scouted = (tele: number, auto = 5, eHigh = "Failed") => ({
    autoFuelScored: auto,
    teleopFuelScored: tele,
    eHigh,
  });

  it("is the same when every vote agrees on real counts", () => {
    expect(compare(scouted(40), scouted(42))).toBe("same");
  });

  it("will not call two near-empty counts the same", () => {
    expect(compare(scouted(1, 0), scouted(2, 0))).toBe("unsure");
  });

  it("is different when half or fewer agree", () => {
    expect(compare(scouted(40), scouted(5, 1))).toBe("different");
  });

  it("is unsure when most but not all agree", () => {
    expect(compare(scouted(40), scouted(41, 6))).toBe("unsure");
  });

  it("goes by a no show", () => {
    expect(compare({ starting: "No Show" }, scouted(40))).toBe("different");
    expect(compare({ starting: "No Show" }, { starting: "No Show" })).toBe(
      "unsure",
    );
  });

  it("lets the official climbs settle it", () => {
    const home = {
      matchKey: "2027test_qm12",
      station: "R2",
      teamNumber: 1002,
      free: true,
    };
    const official = [red({ robotClimbs: [0, 3, null] })];
    expect(
      compare(scouted(40), scouted(40, 5, "Successful"), home, official),
    ).toBe("different");
    expect(compare(scouted(40), scouted(2, 0), home, official)).toBe("same");
  });

  it("suggests a move or a rescout from the answer", () => {
    const grid = {
      shifts: shifts({ R1: "Scout A", B1: "Scout B" }),
    };
    const a = entry("R1", 1001, "Scout A", scouted(40));
    const same = entry("R1", 1001, "Scout B", scouted(41));
    const diff = entry("R1", 1001, "Scout B", scouted(5, 1));
    expect(run([a, same], grid).other).toMatchObject({
      action: "rescout",
      asked: { name: "Scout B" },
    });
    expect(run([a, diff], grid).other.action).toBe("move");
  });
});

describe("scoutClimb", () => {
  it("is the highest level climbed outside autonomous", () => {
    expect(
      scoutClimb(config, { eLow: "Successful", eHigh: "Successful" }),
    ).toBe(3);
    expect(scoutClimb(config, { eLow: "Successful", eHigh: "Failed" })).toBe(1);
    expect(scoutClimb(config, { eHigh: "N/A", auLow: "Successful" })).toBe(0);
    expect(scoutClimb(config, { auLow: "Successful" })).toBeNull();
  });
});

describe("worthRescout", () => {
  const seen = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      entry("R1", 1005, "x", {}, { tbaMatchKey: `2027test_qm${i + 20}` }),
    );
  const worth = (over: Partial<Context>) =>
    worthRescout(1005, "2027test_qm12", context(seen(6), over));

  it("can wait for a well scouted team we do not meet", () => {
    expect(worth({ myTeam: 9999 })).toEqual({
      yes: false,
      text: "A rescout can wait. Team 1005: 6 other matches scouted.",
    });
  });

  it("is worth it under six matches, when we meet it, or when listed", () => {
    expect(
      worthRescout(1005, "2027test_qm12", context(seen(5), { myTeam: 9999 }))
        .yes,
    ).toBe(true);
    expect(worth({}).text).toContain("we still play with or against it");
    expect(worth({ myTeam: 9999, picked: new Set([1005]) }).yes).toBe(true);
  });
});
