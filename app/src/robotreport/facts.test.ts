import { describe, expect, it } from "vitest";
import type { LogRow } from "../debrief/log";
import {
  type Facts,
  plainText,
  reportFacts,
  reportLines,
  reportTitle,
} from "./facts";
import { applyReport, emptyReport } from "./model";

const author = { uid: "u1", displayName: "Analyst" };

const row = (over: Partial<LogRow> = {}): LogRow => ({
  key: "2027test_qm14",
  label: "Q14",
  alliance: "red",
  result: "W",
  ours: 88,
  theirs: 70,
  winBefore: 0.5,
  note: "",
  rp: 4,
  bonuses: [
    { label: "Energized", got: true },
    { label: "Traversal", got: false },
  ],
  partners: [254, 118],
  planned: null,
  hasSnapshot: false,
  did: { fuel: 50, autoFuel: 10, teleFuel: 40, climb: "L2", died: false },
  climbCall: null,
  debrief: null,
  report: null,
  ...over,
});

const report = (patch: Parameters<typeof applyReport>[1]) =>
  applyReport(emptyReport("2027test", "qm14"), patch, author, 1);

describe("reportFacts", () => {
  it("starts from our scouting and says so", () => {
    const f = reportFacts(row(), 3847);
    expect(f).toMatchObject({
      autoFuel: 10,
      teleFuel: 40,
      climb: "L2",
      filed: false,
      bonuses: ["Energized"],
      number: 14,
    });
    expect(f.fromScouting).toEqual({ auto: true, tele: true, climb: true });
  });

  it("lets the analyst's numbers win over scouting", () => {
    const f = reportFacts(row(), 3847, report({ autoFuel: 0, climb: "None" }));
    expect(f.autoFuel).toBe(0);
    expect(f.teleFuel).toBe(40);
    expect(f.climb).toBe("None");
    expect(f.fromScouting).toEqual({ auto: false, tele: true, climb: false });
    expect(f.filed).toBe(true);
  });

  it("leaves a number empty when nothing has it", () => {
    const f = reportFacts(row({ did: null }), 3847);
    expect(f).toMatchObject({ autoFuel: null, teleFuel: null, climb: "" });
    expect(f.fromScouting).toEqual({ auto: false, tele: false, climb: false });
  });

  it("notes that the bonuses are not known without a breakdown", () => {
    const f = reportFacts(
      row({ bonuses: [{ label: "Energized", got: null }], rp: 3 }),
      3847,
    );
    expect(f.bonusesKnown).toBe(false);
  });
});

describe("report text", () => {
  const full: Facts = reportFacts(
    row(),
    3847,
    report({
      autoPath: "Depot trench",
      autoDone: "Partly",
      issues: ["Missed shots"],
      when: "late",
      good: ["Accurate"],
      notes: "Jammed once.",
      partnerNotes: { 254: "Fed us" },
    }),
  );

  it("puts the result first and the sections after it", () => {
    const lines = reportLines(full);
    expect(lines[0]?.text).toBe(
      "Q14: Won 88 to 70, 4 ranking points (Energized). 3847 with 254 and 118",
    );
    expect(lines.slice(1).map((l) => l.label)).toEqual([
      "Auto",
      "Teleop",
      "Endgame",
      "Went wrong",
      "Went well",
      "Notes",
      "254",
    ]);
    expect(lines[1]?.text).toBe(
      "Depot trench, 10 fuel, sequence partly finished",
    );
    expect(lines[4]?.text).toBe("Missed shots (late)");
  });

  it("writes the report as plain text with no markup", () => {
    const text = plainText(reportLines(full)).split("\n");
    expect(text[0]).toBe(
      "Q14: Won 88 to 70, 4 ranking points (Energized). 3847 with 254 and 118",
    );
    expect(text[2]).toBe("Teleop: 40 fuel");
    expect(text.join("\n")).not.toContain("*");
  });

  it("titles the report with the match, the result and the first issues", () => {
    const issues = (list: Facts["issues"]) => ({ ...full, issues: list });
    expect(reportTitle(issues([]))).toBe("Q14: Won 88 to 70");
    expect(reportTitle(issues(["Missed shots"]))).toBe(
      "Q14: Won 88 to 70, Missed shots",
    );
    expect(
      reportTitle(
        issues(["Missed shots", "Intake stopped", "Died or brownout"]),
      ),
    ).toBe("Q14: Won 88 to 70, Missed shots, Intake stopped and 1 more");
  });

  it("says what is not reported and leaves out empty sections", () => {
    const lines = reportLines(reportFacts(row({ did: null }), 3847));
    expect(lines.map((l) => l.label)).toEqual([
      undefined,
      "Auto",
      "Teleop",
      "Endgame",
    ]);
    expect(lines[1]?.text).toBe("not reported");
    expect(lines[3]?.text).toBe("not reported");
  });

  it("calls a no climb a no climb", () => {
    const lines = reportLines(
      reportFacts(row(), 3847, report({ climb: "None" })),
    );
    expect(lines[3]?.text).toBe("no climb");
  });
});
