import { describe, expect, it } from "vitest";
import type { Correction } from "../data/corrections";
import { applyCorrections, applyReview } from "./apply";

const entry = (id: string, fieldValues: Record<string, unknown>) => ({
  id,
  fieldValues,
});

const correction = (
  id: string,
  fields: Record<string, unknown>,
  over: Partial<Correction> = {},
): Correction => ({
  id,
  kind: "match",
  eventKey: "2027test",
  fields,
  note: "",
  authorUid: "u1",
  authorDisplayName: "Lead A",
  history: [],
  updatedMs: 1000,
  ...over,
});

describe("applyCorrections", () => {
  it("replaces corrected values and flags each corrected field", () => {
    const [out] = applyCorrections(
      [entry("a", { fuel: 10, defense: false, comments: "ok" })],
      [correction("a", { fuel: 14, defense: true })],
    );
    expect(out?.fieldValues).toEqual({
      fuel: 14,
      defense: true,
      comments: "ok",
    });
    expect(out?.corrected).toEqual(["fuel", "defense"]);
    expect(out?.correction?.authorDisplayName).toBe("Lead A");
  });

  it("keeps the raw values untouched", () => {
    const raw = { fuel: 10 };
    const [out] = applyCorrections(
      [entry("a", raw)],
      [correction("a", { fuel: 14 })],
    );
    expect(out?.rawValues).toBe(raw);
    expect(raw).toEqual({ fuel: 10 });
    expect(out?.rawValues.fuel).toBe(10);
  });

  it("leaves an entry with no correction as it was", () => {
    const [out] = applyCorrections(
      [entry("a", { fuel: 10 })],
      [correction("b", { fuel: 99 })],
    );
    expect(out?.fieldValues).toEqual({ fuel: 10 });
    expect(out?.corrected).toEqual([]);
    expect(out?.correction).toBeNull();
  });

  it("adds a value the scout left out", () => {
    const [out] = applyCorrections(
      [entry("a", {})],
      [correction("a", { comments: "Played defense" })],
    );
    expect(out?.fieldValues.comments).toBe("Played defense");
    expect(out?.corrected).toEqual(["comments"]);
  });

  it("does not flag a value that equals the scout's own", () => {
    const [out] = applyCorrections(
      [entry("a", { fuel: "10", defense: true })],
      [correction("a", { fuel: 10, defense: true })],
    );
    expect(out?.corrected).toEqual([]);
  });

  it("treats an emptied correction as none but keeps its stamp", () => {
    const [out] = applyCorrections(
      [entry("a", { fuel: 10 })],
      [correction("a", {}, { updatedMs: 5000 })],
    );
    expect(out?.fieldValues).toEqual({ fuel: 10 });
    expect(out?.corrected).toEqual([]);
    expect(out?.correction?.updatedMs).toBe(5000);
  });

  it("keeps any extra properties of the entry", () => {
    const [out] = applyCorrections(
      [{ id: "a", fieldValues: {}, teamNumber: 1111 }],
      [],
    );
    expect(out?.teamNumber).toBe(1111);
  });

  it("matches a pit record by its kind and id, not a match entry's", () => {
    const pit = correction("pit_a", { weight: "118" }, { kind: "pit" });
    const [asPit] = applyCorrections(
      [entry("a", { weight: "120" })],
      [pit],
      "pit",
    );
    expect(asPit?.fieldValues.weight).toBe("118");
    expect(asPit?.rawValues.weight).toBe("120");
    const [asMatch] = applyCorrections([entry("a", { weight: "120" })], [pit]);
    expect(asMatch?.fieldValues.weight).toBe("120");
  });
});

describe("applyReview", () => {
  const base = (id: string, teamNumber: number, over: Partial<Correction>) => ({
    id,
    teamNumber,
    correction: correction(id, {}, over),
  });

  it("drops set-aside copies and keeps the rest", () => {
    const out = applyReview([
      base("a", 254, { setAside: true }),
      base("b", 254, { setAside: false }),
      { id: "c", teamNumber: 971, correction: null },
    ]);
    expect(out.map((e) => e.id)).toEqual(["b", "c"]);
  });

  it("counts an entry for the confirmed team and keeps the raw one", () => {
    const [moved, same, none] = applyReview([
      base("a", 254, { teamNumber: 971 }),
      base("b", 254, { teamNumber: 254 }),
      { id: "c", teamNumber: 1678, correction: null },
    ]);
    expect(moved).toMatchObject({ teamNumber: 971, rawTeamNumber: 254 });
    expect(same).toMatchObject({ teamNumber: 254, rawTeamNumber: 254 });
    expect(none).toMatchObject({ teamNumber: 1678, rawTeamNumber: 1678 });
  });
});

describe("applyReview superseded entries", () => {
  const at = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    tbaMatchKey: "2027test_qm4",
    teamNumber: 1001,
    fieldValues: { robot: "R1" },
    correction: null,
    ...over,
  });

  it("drops the entry a rescout replaces", () => {
    const out = applyReview([at("old"), at("new", { replacesEntryId: "old" })]);
    expect(out.map((e) => e.id)).toEqual(["new"]);
  });

  it("prefers the robot's own scout over one who switched to it", () => {
    const switched = at("w", { meantStation: "B2" });
    expect(applyReview([switched, at("own")]).map((e) => e.id)).toEqual([
      "own",
    ]);
    expect(applyReview([switched]).map((e) => e.id)).toEqual(["w"]);
  });
});

describe("applyReview with a move", () => {
  const scouted = {
    id: "a",
    tbaMatchKey: "2027test_qm12",
    teamNumber: 1001,
    alliance: "Red",
    fieldValues: { robot: "R1", matchNumber: 12 },
  };
  const move = correction(
    "a",
    {},
    {
      station: "B1",
      matchKey: "2027test_qm13",
      teamNumber: 1004,
    },
  );

  it("counts the entry where it was moved and keeps the scout's own", () => {
    const [out] = applyReview(applyCorrections([scouted], [move]));
    expect(out).toMatchObject({
      tbaMatchKey: "2027test_qm13",
      teamNumber: 1004,
      alliance: "Blue",
      fieldValues: { robot: "B1", matchNumber: 13 },
      rawValues: { robot: "B1", matchNumber: 13 },
      corrected: [],
      rawStation: "R1",
      rawMatchKey: "2027test_qm12",
      rawTeamNumber: 1001,
    });
    expect(scouted.fieldValues).toEqual({ robot: "R1", matchNumber: 12 });
  });

  it("moves the position of a team-and-robot value", () => {
    const [out] = applyReview(
      applyCorrections(
        [
          {
            ...scouted,
            fieldValues: { pick: { teamNumber: 1001, robotPosition: "R1" } },
          },
        ],
        [correction("a", {}, { station: "B2" })],
      ),
    );
    expect(out?.fieldValues).toEqual({
      pick: { teamNumber: 1001, robotPosition: "B2" },
    });
  });
});
