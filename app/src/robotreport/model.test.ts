import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyReport,
  autoDones,
  changedSinceSent,
  climbs,
  emptyReport,
  goods,
  isOwed,
  issues,
  lastPath,
  markSent,
  parseReport,
  reportDoc,
  reportFor,
  toggle,
} from "./model";

const rules = readFileSync(
  new URL("../../../firestore.rules", import.meta.url),
  "utf8",
);
const body = rules.slice(rules.indexOf("function isValidRobotReport("));

function listAfter(marker: string): string[] {
  const at = body.indexOf(marker);
  const list = /\[([^\]]*)\]/.exec(body.slice(at))?.[1] ?? "";
  return [...list.matchAll(/'([^']*)'/g)].map((m) => m[1] ?? "");
}

const author = { uid: "u1", displayName: "Analyst" };
const now = Date.parse("2027-03-01T10:00:05.000Z");

const filled0 = applyReport(
  emptyReport("2027test", "qm14"),
  {
    autoPath: "Depot trench, two cycles",
    autoDone: "Partly",
    autoFuel: 12,
    teleFuel: 41,
    climb: "L2",
    issues: ["Intake stopped", "Missed shots"],
    when: "Late in teleop",
    good: ["Good driving"],
    notes: "Intake jammed twice.",
    partnerNotes: { 254: "Fed from the neutral zone" },
  },
  author,
  now,
);
const filled = markSent(filled0, author, now + 1000);

describe("robotReports", () => {
  it("has exactly the keys the rules allow when fullest", () => {
    expect(Object.keys(reportDoc(filled)).sort()).toEqual(
      listAfter("hasOnly(").sort(),
    );
  });

  it("offers exactly the choices the rules allow", () => {
    expect(listAfter("data.autoDone in")).toEqual(["", ...autoDones]);
    expect(listAfter("data.climb in")).toEqual(["", ...climbs]);
    expect(listAfter("data.issues.hasOnly(").sort()).toEqual(
      [...issues].sort(),
    );
    expect(listAfter("data.good.hasOnly(").sort()).toEqual([...goods].sort());
  });

  it("round trips through parseReport", () => {
    expect(parseReport(filled.id, reportDoc(filled))).toEqual(filled);
    expect(filled.id).toBe("2027test_qm14");
  });

  it("leaves out fuel the analyst did not change", () => {
    const doc = reportDoc({ ...filled, autoFuel: null, teleFuel: null });
    expect(doc).not.toHaveProperty("autoFuel");
    expect(doc).not.toHaveProperty("teleFuel");
  });

  it("drops the when line once no issue is picked", () => {
    expect(reportDoc({ ...filled, issues: [] }).when).toBe("");
  });

  it("drops a blank partner note and caps the text", () => {
    const doc = reportDoc({
      ...filled,
      notes: "n".repeat(3000),
      partnerNotes: { 254: "  ", 118: "ok" },
    });
    expect((doc.notes as string).length).toBe(2000);
    expect(doc.partnerNotes).toEqual({ 118: "ok" });
  });

  it("reads a bad value as missing", () => {
    const read = parseReport("2027test_qm14", {
      eventKey: "2027test",
      matchId: "qm14",
      autoDone: "Maybe",
      climb: "L4",
      autoFuel: -3,
      teleFuel: "many",
      issues: ["Missed shots", "Weather"],
      good: ["Lucky"],
      partnerNotes: { 254: "fine", x: "bad", 118: 4 },
      updatedAt: "2027-03-01T10:00:00.000Z",
    });
    expect(read).toMatchObject({
      autoDone: "",
      climb: "",
      autoFuel: null,
      teleFuel: null,
      issues: ["Missed shots"],
      good: [],
      partnerNotes: { 254: "fine" },
    });
  });

  it("never lets the stamp fall behind the stored one", () => {
    const next = applyReport(filled, { notes: "x" }, author, now - 10_000);
    expect(next.updatedMs).toBe(filled.updatedMs);
    expect(next.climb).toBe("L2");
  });

  it("records the send at the revision time and flags a later edit", () => {
    expect(filled.sentMs).toBe(now + 1000);
    expect(filled.updatedMs).toBe(filled.sentMs);
    expect(changedSinceSent(filled)).toBe(false);
    expect(changedSinceSent(filled0)).toBe(false);
    const edited = applyReport(filled, { notes: "x" }, author, now + 5000);
    expect(edited.sentMs).toBe(filled.sentMs);
    expect(changedSinceSent(edited)).toBe(true);
    expect(changedSinceSent(markSent(edited, author, now + 6000))).toBe(false);
  });

  it("owes the report until it is sent, not just saved", () => {
    expect(isOwed(null)).toBe(true);
    expect(isOwed(filled0)).toBe(true);
    expect(isOwed(filled)).toBe(false);
    expect(
      isOwed(applyReport(filled, { notes: "x" }, author, now + 9000)),
    ).toBe(false);
  });

  it("keeps the send when the report is saved again", () => {
    const doc = reportDoc(
      applyReport(filled, { notes: "x" }, author, now + 5000),
    );
    expect(parseReport(filled.id, doc).sentMs).toBe(filled.sentMs);
    expect(reportDoc(filled0)).not.toHaveProperty("sentAt");
    expect(
      parseReport(filled.id, { ...reportDoc(filled), sentAt: "no" }).sentMs,
    ).toBeNull();
  });

  it("toggles a chip on and off", () => {
    expect(toggle(["Missed shots"], "Intake stopped")).toEqual([
      "Missed shots",
      "Intake stopped",
    ]);
    expect(toggle(["Missed shots"], "Missed shots")).toEqual([]);
  });

  it("finds the report of a match", () => {
    expect(reportFor([filled], "2027test", "qm14")).toBe(filled);
    expect(reportFor([filled], "2027test", "qm15")).toBeNull();
  });
});

describe("lastPath", () => {
  const at = (id: string, autoPath: string) => ({
    ...emptyReport("2027test", id),
    autoPath,
  });

  it("takes the newest earlier qualification path", () => {
    const all = [at("qm3", "old"), at("qm9", "new"), at("qm12", "later")];
    expect(lastPath(all, "2027test", "qm10")).toBe("new");
    expect(lastPath(all, "2027test", "qm3")).toBe("");
  });

  it("skips blank paths and other events", () => {
    const all = [
      at("qm4", "kept"),
      at("qm5", "  "),
      { ...at("qm6", "elsewhere"), eventKey: "2027other" },
    ];
    expect(lastPath(all, "2027test", "qm8")).toBe("kept");
  });
});
