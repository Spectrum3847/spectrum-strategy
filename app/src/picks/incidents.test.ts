import { describe, expect, it } from "vitest";
import type { EventEntry } from "../data/parse";
import {
  describe as describeIncidents,
  entryIncidents,
  incidentsByTeam,
  reasonFor,
  recency,
  suggestions,
  suggestsDoNotPick,
  weight,
} from "./incidents";

let n = 0;
const entry = (
  team: number,
  key: string | null,
  values: Record<string, unknown>,
): EventEntry => ({
  id: `e${n++}`,
  teamNumber: team,
  alliance: "Red",
  tbaMatchKey: key,
  scoutName: "Scout A",
  updatedAt: "2027-03-01T10:00:00.000Z",
  fieldValues: values,
});

describe("incidentsByTeam", () => {
  it("counts a match once, at the worse card", () => {
    const found = incidentsByTeam([
      entry(1111, "2027test_qm16", { ryCard: "Yellow" }),
      entry(1111, "2027test_qm16", { ryCard: "Red" }),
      entry(1111, "2027test_qm40", { ryCard: "Yellow" }),
      entry(1111, "2027test_qm55", { dieCard: true }),
      entry(1111, "2027test_qm74", { dieCard: "true" }),
    ]).get(1111);
    expect(found).toEqual({
      red: ["Q16"],
      yellow: ["Q40"],
      unknown: [],
      died: ["Q55", "Q74"],
      recent: ["Q55", "Q74"],
      noShows: [],
    });
    expect(
      describeIncidents(
        found ?? {
          red: [],
          yellow: [],
          unknown: [],
          died: [],
          recent: [],
          noShows: [],
        },
      ),
    ).toBe("Red card Q16 · yellow card Q40 · died Q55, Q74");
  });

  it("reads a card with no color as unknown, and a typed match number as a qual", () => {
    const found = incidentsByTeam([
      entry(2222, null, { ryCard: true, matchNumber: 7 }),
      entry(2222, "2027test_qm7", { dieCard: true }),
    ]).get(2222);
    expect(found).toEqual({
      red: [],
      yellow: [],
      unknown: ["Q7"],
      died: ["Q7"],
      recent: ["Q7"],
      noShows: [],
    });
  });

  it("leaves out teams with none and says when no match is named", () => {
    const found = incidentsByTeam([
      entry(3333, "2027test_qm1", { ryCard: "None", dieCard: false }),
      entry(4444, null, { dieCard: true }),
    ]);
    expect(found.has(3333)).toBe(false);
    expect(found.get(4444)?.died).toEqual(["(no match number)"]);
    expect(found.get(4444)?.recent).toEqual([]);
  });
});

describe("suggestions", () => {
  const clean = (team: number, from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) =>
      entry(team, `2027test_qm${from + i}`, {}),
    );
  const none = {
    red: [],
    yellow: [],
    unknown: [],
    died: [],
    recent: [],
    noShows: [],
  };
  const incidents = incidentsByTeam([
    entry(1111, "2027test_qm1", { ryCard: "Red" }),
    entry(2222, "2027test_qm1", { dieCard: true }),
    ...clean(2222, 2, 5),
    ...clean(3333, 1, 3),
    entry(3333, "2027test_qm4", { dieCard: true }),
    ...clean(3333, 5, 5),
    entry(4444, "2027test_qm1", { ryCard: "Yellow" }),
    entry(4444, "2027test_qm2", { dieCard: true }),
    ...clean(4444, 3, 6),
    entry(5555, "2027test_qm1", { dieCard: true }),
    entry(5555, "2027test_qm2", { dieCard: true }),
    entry(5555, "2027test_qm3", { dieCard: true }),
    ...clean(5555, 4, 6),
  ]);

  it("weighs a red card as three, a recent death as two and old ones as half in all", () => {
    expect(weight(incidents.get(1111) ?? none)).toBe(3);
    expect(weight(incidents.get(3333) ?? none)).toBe(2);
    expect(weight(incidents.get(2222) ?? none)).toBe(0.5);
    expect(weight(incidents.get(4444) ?? none)).toBe(1.5);
    expect(weight(incidents.get(5555) ?? none)).toBe(0.5);
  });

  it("counts every death in full once one is recent", () => {
    const found = incidentsByTeam([
      entry(6666, "2027test_qm1", { dieCard: true }),
      ...clean(6666, 2, 3),
      entry(6666, "2027test_qm4", { dieCard: true }),
    ]);
    expect(weight(found.get(6666) ?? none)).toBe(3);
  });

  it("suggests a red card, a recent death or two incidents, worst first", () => {
    expect(suggestions(incidents, new Set(), null).map((s) => s.team)).toEqual([
      1111, 3333,
    ]);
    expect(suggestsDoNotPick(incidents.get(2222) ?? none)).toBe(false);
    expect(suggestsDoNotPick(incidents.get(4444) ?? none)).toBe(false);
  });

  it("says whether a death is recent or the team has played clean since", () => {
    expect(incidents.get(3333)?.recent).toEqual(["Q4"]);
    expect(incidents.get(2222)?.recent).toEqual([]);
    expect(recency(incidents.get(3333) ?? none)).toBe(
      "died in its last 3 matches",
    );
    expect(reasonFor(incidents.get(2222) ?? none)).toBe(
      "Died Q1 (clean in its last 3 matches)",
    );
    expect(recency(incidents.get(1111) ?? none)).toBe("");
  });

  it("leaves out listed teams and our own", () => {
    expect(
      suggestions(incidents, new Set([1111]), 3333).map((s) => s.team),
    ).toEqual([]);
    expect(
      suggestions(incidents, new Set([1111]), null).map((s) => s.team),
    ).toEqual([3333]);
  });
});

describe("entryIncidents", () => {
  it("names one entry's card and death", () => {
    expect(entryIncidents({ ryCard: "Yellow", dieCard: true })).toBe(
      "Yellow card, died",
    );
    expect(entryIncidents({ ryCard: "Red" })).toBe("Red card");
    expect(entryIncidents({ ryCard: true })).toBe("Card");
    expect(entryIncidents({ dieCard: "true" })).toBe("Died");
  });

  it("is empty with no card and no death", () => {
    expect(entryIncidents({ ryCard: "None", dieCard: false })).toBe("");
    expect(entryIncidents({})).toBe("");
  });
});

describe("reasonFor", () => {
  it("keeps no-show reasons and notes out of what a pick list saves", () => {
    const reason = reasonFor({
      red: ["Q2"],
      yellow: [],
      unknown: [],
      died: [],
      recent: [],
      noShows: [{ label: "Q4", why: "Other: private note", recent: true }],
    });
    expect(reason).toBe("Red card Q2 · no-show Q4");
  });
});
