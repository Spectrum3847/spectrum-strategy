import { describe, expect, it } from "vitest";
import { entriesFile, readEntriesFile, unsentEntries } from "./entriesFile";
import type { SavedEntry } from "./local";
import type { Delivery } from "./ScoutForm";

const entry = (id: string, matchRef: string, qr?: string): SavedEntry => ({
  id,
  matchId: "",
  matchRef,
  matchNumber: "1",
  team: 1,
  tbaMatchKey: null,
  station: "R1",
  createdAt: "",
  savedAt: "",
  ...(qr === undefined ? {} : { qr }),
});

describe("unsent entries", () => {
  const saved = [
    entry("a", "2027test_qm1", "qr-a"),
    entry("b", "typed:2027test:2", "qr-b"),
    entry("c", "2027test_qm3", "qr-c"),
    entry("d", "2027other_qm1", "qr-d"),
    entry("e", "2027test_qm4"),
    entry("f", "2027test_qm5", "qr-f"),
    entry("g", "2027test2_qm1", "qr-g"),
  ];
  const states: Record<string, Delivery> = {
    a: { status: "on-device" },
    b: { status: "refused" },
    c: { status: "in-database" },
    d: { status: "on-device" },
    e: { status: "sending" },
    f: { status: "on-device", training: true },
    g: { status: "on-device" },
  };

  it("takes this event's entries not in the database and counts those without a QR", () => {
    expect(
      unsentEntries(saved, "2027test", (id) => states[id], new Set()),
    ).toEqual({
      ids: ["a", "b"],
      payloads: ["qr-a", "qr-b"],
      withoutQr: 1,
    });
  });

  it("takes an entry with no outbox record unless the database has it", () => {
    const both = [
      entry("x", "2027test_qm1", "qr-x"),
      entry("y", "2027test_qm2", "qr-y"),
    ];
    expect(
      unsentEntries(both, "2027test", () => undefined, new Set(["y"])).payloads,
    ).toEqual(["qr-x"]);
  });
});

describe("file of entries", () => {
  it("reads back what it writes", async () => {
    const file = entriesFile(
      "2027test",
      ["one", "two"],
      new Date(2027, 2, 6, 9, 5, 7),
    );
    expect(file.name).toBe("scout-entries-2027test-2-090507.json");
    expect(readEntriesFile(file.name, await file.blob.text())).toEqual({
      ok: true,
      eventKey: "2027test",
      payloads: ["one", "two"],
    });
  });

  it("refuses text that is not a file of entries", () => {
    for (const text of [
      "",
      "not json",
      "null",
      "[]",
      "{}",
      '{"kind":"spectrum-scout-entries","version":1,"eventKey":"x","payloads":[1]}',
    ]) {
      expect(readEntriesFile("a.json", text)).toEqual({
        ok: false,
        error: "a.json is not a file of scout entries.",
      });
    }
  });

  it("names a file from another app version", () => {
    const text = JSON.stringify({
      kind: "spectrum-scout-entries",
      version: 2,
      eventKey: "x",
      payloads: [],
    });
    expect(readEntriesFile("a.json", text)).toMatchObject({ ok: false });
    expect(
      (readEntriesFile("a.json", text) as { error: string }).error,
    ).toContain("different app version");
  });
});
