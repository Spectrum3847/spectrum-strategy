import { readFileSync } from "node:fs";
import { Timestamp } from "firebase/firestore";
import { describe, expect, it } from "vitest";
import {
  correctionDoc,
  correctionId,
  maxCorrectedText,
  maxCorrectionNote,
  maxHistory,
  nextCorrection,
  parseCorrection,
} from "./corrections";

const author = { uid: "u1", displayName: "Lead A" };

describe("entry corrections", () => {
  it("reads the timestamp first and the ISO string as a fallback", () => {
    const base = {
      eventKey: "2027test",
      fields: { fuel: 12 },
      note: "Video",
      authorUid: "u1",
      authorDisplayName: "Lead A",
      updatedAt: "2027-03-01T10:00:00.000Z",
    };
    expect(parseCorrection("e1", base).updatedMs).toBe(
      Date.parse("2027-03-01T10:00:00.000Z"),
    );
    expect(
      parseCorrection("e1", { ...base, updatedAtTs: Timestamp.fromMillis(7) })
        .updatedMs,
    ).toBe(7);
    expect(parseCorrection("e1", { ...base, updatedAt: "bad" }).updatedMs).toBe(
      0,
    );
  });

  it("keeps only string, number and boolean values", () => {
    const parsed = parseCorrection("e1", {
      fields: {
        a: 1,
        b: "x",
        c: true,
        d: { x: 1 },
        e: [1],
        f: null,
        g: Number.NaN,
      },
    });
    expect(parsed.fields).toEqual({ a: 1, b: "x", c: true });
  });

  it("reads a document with the wrong shapes as empty", () => {
    expect(parseCorrection("e1", { fields: "x", note: 3 })).toMatchObject({
      id: "e1",
      fields: {},
      note: "",
      eventKey: "",
    });
  });

  it("never stamps behind the revision it replaces", () => {
    const prev = parseCorrection("e1", {
      updatedAtTs: Timestamp.fromMillis(5000),
    });
    expect(
      nextCorrection(prev, "e1", "2027test", {}, "", author, 4000).updatedMs,
    ).toBe(5000);
    expect(
      nextCorrection(prev, "e1", "2027test", {}, "", author, 6000).updatedMs,
    ).toBe(6000);
    expect(
      nextCorrection(null, "e1", "2027test", {}, "", author, 6000).updatedMs,
    ).toBe(6000);
  });

  it("caps the note and text values, and trims the note", () => {
    const next = nextCorrection(
      null,
      "e1",
      "2027test",
      { comments: "x".repeat(maxCorrectedText + 5), fuel: 3 },
      `  ${"y".repeat(maxCorrectionNote + 5)}`,
      { uid: "u1", displayName: "n".repeat(200) },
      1,
    );
    expect((next.fields.comments as string).length).toBe(maxCorrectedText);
    expect(next.fields.fuel).toBe(3);
    expect(next.note.length).toBe(maxCorrectionNote);
    expect(next.authorDisplayName.length).toBe(128);
  });

  it("writes exactly the keys the rules accept", () => {
    const doc = correctionDoc(
      nextCorrection(null, "e1", "2027test", { fuel: 3 }, "why", author, 1234),
    );
    expect(Object.keys(doc).sort()).toEqual(
      [
        "entryId",
        "eventKey",
        "fields",
        "note",
        "authorUid",
        "authorDisplayName",
        "history",
        "updatedAt",
        "updatedAtTs",
      ].sort(),
    );
    expect(doc.entryId).toBe("e1");
    expect(doc.updatedAt).toBe(new Date(1234).toISOString());
    expect((doc.updatedAtTs as Timestamp).toMillis()).toBe(1234);
  });

  it("reads history entries and skips malformed ones", () => {
    const good = {
      at: 5,
      by: "Lead A",
      uid: "u1",
      how: "table",
      field: "fuel",
      from: 1,
      to: 2,
    };
    const parsed = parseCorrection("e1", {
      history: [
        good,
        { ...good, how: "bogus" },
        { ...good, at: "x" },
        { ...good, to: { a: 1 } },
        "nope",
      ],
    });
    expect(parsed.history).toEqual([good]);
    expect(parseCorrection("e1", { history: "x" }).history).toEqual([]);
    expect(parseCorrection("e1", {}).history).toEqual([]);
  });

  it("keeps the earlier history when saved without a new one, and caps it", () => {
    const entry = (n: number) => ({
      at: n,
      by: "A",
      uid: "u1",
      how: "form" as const,
      field: "f",
      from: n,
      to: n + 1,
    });
    const prev = nextCorrection(null, "e1", "2027test", {}, "", author, 1, [
      entry(1),
    ]);
    const next = nextCorrection(prev, "e1", "2027test", {}, "", author, 2);
    expect(next.history).toEqual([entry(1)]);
    const many = Array.from({ length: maxHistory + 3 }, (_, i) => entry(i));
    expect(
      nextCorrection(null, "e1", "2027test", {}, "", author, 1, many).history,
    ).toHaveLength(maxHistory);
  });

  it("keys a record's correction by kind and leaves a match's id alone", () => {
    expect(correctionId("match", "e1")).toBe("e1");
    expect(correctionId("pit", "e1")).toBe("pit_e1");
    expect(correctionId("prescout", "e1")).toBe("prescout_e1");
    expect(correctionId("trex", "e1")).toBe("trex_e1");
  });

  it("writes a record correction under its kind, and a match one without", () => {
    const pit = nextCorrection(
      null,
      "p1",
      "2027test",
      { weight: "118" },
      "",
      author,
      5,
      [],
      "pit",
    );
    expect(pit.id).toBe("pit_p1");
    const doc = correctionDoc(pit);
    expect(doc.entryId).toBe("pit_p1");
    expect(doc.kind).toBe("pit");
    expect(
      "kind" in
        correctionDoc(
          nextCorrection(null, "e1", "2027test", {}, "", author, 5),
        ),
    ).toBe(false);
  });

  it("reads the kind, and a document without one as a match", () => {
    expect(parseCorrection("trex_r1", { kind: "trex" }).kind).toBe("trex");
    expect(parseCorrection("e1", {}).kind).toBe("match");
    expect(parseCorrection("e1", { kind: "other" }).kind).toBe("match");
  });

  it("writes only keys the rules allow, for a match and for a record", () => {
    const rules = readFileSync(
      new URL("../../../firestore.rules", import.meta.url),
      "utf8",
    );
    const body = rules.slice(rules.indexOf("function isValidEntryCorrection("));
    const allowed = [
      ...(/hasOnly\(\[([^\]]*)\]\)/.exec(body)?.[1] ?? "").matchAll(
        /'([^']+)'/g,
      ),
    ].map((m) => m[1]);
    expect(allowed.length).toBeGreaterThan(0);
    for (const kind of ["match", "pit", "prescout", "trex"] as const) {
      const doc = correctionDoc(
        nextCorrection(null, "e1", "2027test", {}, "", author, 1, [], kind),
      );
      for (const key of Object.keys(doc)) expect(allowed).toContain(key);
      for (const key of allowed) {
        if (key !== "kind") expect(Object.keys(doc)).toContain(key);
      }
    }
    expect(body.slice(0, body.indexOf("\n    }\n"))).toContain(
      "data.kind in ['pit', 'prescout', 'trex']",
    );
  });
});
