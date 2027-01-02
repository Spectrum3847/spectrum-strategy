import { describe, expect, it } from "vitest";
import type { LogRow } from "../debrief/log";
import { reportFacts } from "./facts";
import { applyReport, emptyReport, type ReportPatch } from "./model";
import { summarise, summaryText } from "./summary";

const author = { uid: "u1", displayName: "Analyst" };

const fact = (n: number, patch: ReportPatch | null) => {
  const row = {
    key: `2027test_qm${n}`,
    label: `Q${n}`,
    alliance: "red",
    result: "W",
    ours: 10,
    theirs: 5,
    rp: 2,
    bonuses: [],
    partners: [2, 3],
    did: null,
    report: null,
  } as unknown as LogRow;
  return reportFacts(
    row,
    3847,
    patch
      ? applyReport(emptyReport("2027test", `qm${n}`), patch, author, 1)
      : null,
  );
};

describe("summarise", () => {
  const facts = [
    fact(1, {
      issues: ["Missed shots"],
      autoDone: "Full",
      autoFuel: 5,
      teleFuel: 20,
    }),
    fact(2, null),
    fact(3, {
      issues: ["Missed shots", "Intake stopped"],
      autoDone: "No",
      good: ["Accurate"],
    }),
    fact(4, { issues: ["Intake stopped"], autoDone: "Partly", teleFuel: 30 }),
    fact(5, { issues: ["Missed shots"], good: ["Accurate", "Good driving"] }),
    fact(6, { issues: ["Heavily defended"] }),
  ];
  const s = summarise(facts);

  it("counts what was filed out of what was played", () => {
    expect(s.played).toBe(6);
    expect(s.filed.map((f) => f.label)).toEqual(["Q1", "Q3", "Q4", "Q5", "Q6"]);
  });

  it("counts the auto sequence only where it was answered", () => {
    expect(s.autoKnown).toBe(3);
    expect(s.autoFull).toBe(1);
    expect(s.autoMissed).toEqual(["Q3", "Q4"]);
  });

  it("lists issues and good things with their matches, most first", () => {
    expect(s.wrong[0]).toEqual({
      name: "Missed shots",
      matches: ["Q1", "Q3", "Q5"],
    });
    expect(s.wrong.map((t) => t.name)).toEqual([
      "Missed shots",
      "Intake stopped",
      "Heavily defended",
    ]);
    expect(s.well[0]).toEqual({ name: "Accurate", matches: ["Q3", "Q5"] });
  });

  it("flags an issue in two or more of the last four reports", () => {
    expect(s.recurring).toEqual([
      { name: "Intake stopped", matches: ["Q3", "Q4"] },
      { name: "Missed shots", matches: ["Q3", "Q5"] },
    ]);
  });

  it("does not count an old issue as recurring", () => {
    const old = summarise([
      fact(1, { issues: ["Missed shots"] }),
      fact(2, { issues: ["Missed shots"] }),
      fact(3, {}),
      fact(4, {}),
      fact(5, {}),
      fact(6, {}),
    ]);
    expect(old.recurring).toEqual([]);
  });

  it("keeps the matches with a fuel number", () => {
    expect(s.fuel.map((f) => f.label)).toEqual(["Q1", "Q4"]);
  });

  it("writes the summary as plain text", () => {
    const text = summaryText(3847, "2027test", s);
    expect(text).toContain("3847 at 2027test: 5 robot reports of 6 played");
    expect(text).not.toContain("*");
    expect(text).toContain("Auto finished 1 of 3 (not in Q3, Q4)");
    expect(text).toContain("Went wrong: Missed shots 3x (Q1, Q3, Q5)");
    expect(text).toContain("Keeps happening (2 or more of the last 4):");
    expect(text).toContain(
      "Fuel by match (auto + teleop): Q1 5 + 20, Q4 unknown + 30",
    );
  });

  it("is quiet with no report", () => {
    const empty = summarise([fact(1, null)]);
    expect(summaryText(3847, "2027test", empty)).toBe(
      "3847 at 2027test: 0 robot reports of 1 played",
    );
  });
});
