import { describe, expect, it } from "vitest";
import bundled from "../../../assets/scout_config_default.json";
import type { EventEntry } from "../data/parse";
import { effectiveRules } from "../ranks/limits";
import { applyReport, emptyReport } from "../robotreport/model";
import { parseConfig } from "../scout/config";
import { climbCall, climbOf, decisionLog, qboxSummary, tally } from "./log";
import {
  applyDebrief,
  type BriefSnapshot,
  emptyDebrief,
  newSnapshot,
  type Qbox,
} from "./model";

const config = parseConfig(bundled);
const author = { uid: "u", displayName: "Lead" };

const entry = (n: number, values: Record<string, unknown>): EventEntry => ({
  id: `us-${n}`,
  teamNumber: 3847,
  alliance: "Red",
  tbaMatchKey: `2027test_qm${n}`,
  scoutName: "Scout",
  updatedAt: "2027-03-01T10:00:00.000Z",
  fieldValues: values,
});

const snapshot = (matchId: string, climb: string): BriefSnapshot =>
  newSnapshot(
    null,
    {
      eventKey: "2027test",
      matchId,
      alliance: "red",
      winChance: 0.3,
      robots: {
        3847: { job: "Score", start: "Center Hub", climb, changed: false },
      },
      plan: [],
      top8Win: null,
      top8Loss: null,
    },
    author,
    1,
  );

const matches = [
  {
    key: "2027test_qm1",
    red: [3847, 2, 3],
    blue: [4, 5, 6],
    redScore: 60,
    blueScore: 50,
  },
  {
    key: "2027test_qm2",
    red: [7, 8, 9],
    blue: [3847, 5, 6],
    redScore: 70,
    blueScore: 40,
  },
  {
    key: "2027test_qm3",
    red: [3847, 2, 3],
    blue: [4, 5, 6],
    redScore: null,
    blueScore: null,
  },
  {
    key: "2027test_sf1m1",
    red: [3847, 2, 3],
    blue: [4, 5, 6],
    redScore: 90,
    blueScore: 80,
  },
  {
    key: "2027test_qm4",
    red: [1, 2, 3],
    blue: [4, 5, 6],
    redScore: 10,
    blueScore: 5,
  },
];

const rules = effectiveRules([]);
const base = {
  us: 3847,
  eventKey: "2027test",
  config,
  matches,
  official: [],
  rules,
  snapshots: [],
  debriefs: [],
  reports: [],
  entries: [],
  redWin: new Map<string, number>(),
};

describe("decisionLog", () => {
  it("lists only our played qualification matches", () => {
    const rows = decisionLog(base);
    expect(rows.map((r) => r.label)).toEqual(["Q1", "Q2"]);
    expect(rows.map((r) => r.result)).toEqual(["W", "L"]);
    expect(rows[1]).toMatchObject({ alliance: "blue", ours: 40, theirs: 70 });
  });

  it("counts RP from the result and the bonuses TBA flagged", () => {
    const rows = decisionLog({
      ...base,
      official: [
        {
          matchKey: "2027test_qm1",
          alliance: "red",
          teams: [3847, 2, 3],
          count: 120,
          flags: { energizedAchieved: true },
        },
      ],
    });
    expect(rows[0]?.rp).toBe(4);
    expect(rows[0]?.bonuses.find((b) => b.label === "Energized")?.got).toBe(
      true,
    );
    expect(rows[1]?.rp).toBe(0);
    expect(rows[1]?.bonuses.every((b) => b.got === null)).toBe(true);
  });

  it("flags an upset from the win chance before the match", () => {
    const rows = decisionLog({
      ...base,
      redWin: new Map([
        ["2027test_qm1", 0.3],
        ["2027test_qm2", 0.2],
      ]),
    });
    expect(rows[0]?.winBefore).toBeCloseTo(0.3);
    expect(rows[0]?.note).toBe("won as an underdog");
    expect(rows[1]?.winBefore).toBeCloseTo(0.8);
    expect(rows[1]?.note).toBe("lost as a favourite");
  });

  it("sets the planned climb beside what our robot did", () => {
    const rows = decisionLog({
      ...base,
      snapshots: [snapshot("qm1", "L2")],
      entries: [
        entry(1, {
          autoFuelScored: 10,
          teleopFuelScored: 30,
          eMiddle: "Successful",
        }),
      ],
    });
    expect(rows[0]).toMatchObject({
      hasSnapshot: true,
      did: { fuel: 40, autoFuel: 10, teleFuel: 30, climb: "L2", died: false },
      partners: [2, 3],
      climbCall: "made",
    });
    expect(rows[1]).toMatchObject({
      hasSnapshot: false,
      planned: null,
      climbCall: null,
    });
  });

  it("attaches the debrief of the match", () => {
    const d = applyDebrief(
      emptyDebrief("2027test", "qm2"),
      { plan: "No" },
      author,
      1,
    );
    const rows = decisionLog({ ...base, debriefs: [d] });
    expect(rows[0]?.debrief).toBeNull();
    expect(rows[1]?.debrief?.plan).toBe("No");
  });
});

describe("decisionLog robot reports", () => {
  it("attaches the robot report of the match", () => {
    const report = applyReport(
      emptyReport("2027test", "qm1"),
      { issues: ["Missed shots"] },
      author,
      1,
    );
    const rows = decisionLog({ ...base, reports: [report] });
    expect(rows[0]?.report?.issues).toEqual(["Missed shots"]);
    expect(rows[1]?.report).toBeNull();
  });
});

describe("climbOf and climbCall", () => {
  it("reads the highest made level, a failure, or none", () => {
    expect(
      climbOf(config, entry(1, { eLow: "Successful", eHigh: "Successful" })),
    ).toBe("L3");
    expect(climbOf(config, entry(1, { eMiddle: "Failed" }))).toBe("Failed");
    expect(climbOf(config, entry(1, {}))).toBe("None");
  });

  it("compares the planned climb with the result", () => {
    expect(climbCall("L2", "L2")).toBe("made");
    expect(climbCall("L2", "Failed")).toBe("failed");
    expect(climbCall("L2", "L1")).toBe("missed");
    expect(climbCall("No climb", "None")).toBe("kept");
    expect(climbCall("No climb", "L1")).toBe("changed");
  });
});

describe("tally", () => {
  it("counts the record, plan answers, blockers and climb calls", () => {
    const a = applyDebrief(
      emptyDebrief("2027test", "qm1"),
      { plan: "Yes", blockers: ["Nothing"] },
      author,
      1,
    );
    const b = applyDebrief(
      emptyDebrief("2027test", "qm2"),
      { plan: "No", blockers: ["Fouls", "Partner robot"] },
      author,
      1,
    );
    const rows = decisionLog({ ...base, debriefs: [a, b] });
    const t = tally(rows);
    expect(t.record).toEqual({ W: 1, L: 1, T: 0 });
    expect(t.debriefed).toBe(2);
    expect(t.plan).toEqual({ Yes: 1, Partly: 0, No: 1 });
    expect(t.blockers.map(([name]) => name).sort()).toEqual([
      "Fouls",
      "Partner robot",
    ]);
    expect(t.climbCalls).toEqual([]);
  });
});

describe("qboxSummary", () => {
  const visit = (matchId: string, qbox: Partial<Qbox>) =>
    applyDebrief(emptyDebrief("2027test", matchId), { qbox }, author, 1);

  it("adds up visits, decided calls that changed and the reasons", () => {
    const rows = decisionLog({
      ...base,
      debriefs: [
        visit("qm1", {
          went: "Yes",
          about: ["Foul or penalty", "Card"],
          what: "Pin called late",
          outcome: "Changed",
        }),
        visit("qm2", {
          went: "Yes",
          about: ["Foul or penalty"],
          outcome: "Waiting",
        }),
      ],
    });
    const q = qboxSummary(rows);
    expect(q.visits.map((v) => [v.label, v.outcome, v.what])).toEqual([
      ["Q1", "Changed", "Pin called late"],
      ["Q2", "Waiting", ""],
    ]);
    expect(q.decided).toBe(1);
    expect(q.changed).toBe(1);
    expect(q.reasons).toEqual([
      ["Foul or penalty", 2],
      ["Card", 1],
    ]);
  });

  it("ignores a match where the team did not go, or has no answer", () => {
    const rows = decisionLog({
      ...base,
      debriefs: [visit("qm1", { went: "No" })],
    });
    expect(qboxSummary(rows)).toEqual({
      visits: [],
      decided: 0,
      changed: 0,
      reasons: [],
    });
    expect(qboxSummary(decisionLog(base)).visits).toEqual([]);
  });

  it("counts a visit with no outcome yet as not decided", () => {
    const rows = decisionLog({
      ...base,
      debriefs: [visit("qm1", { went: "Yes", about: ["Other"] })],
    });
    const q = qboxSummary(rows);
    expect(q.visits).toHaveLength(1);
    expect(q.decided).toBe(0);
  });
});
