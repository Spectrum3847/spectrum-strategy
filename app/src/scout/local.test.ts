// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  draftStore,
  eventKeyStore,
  matchRefOf,
  type SavedEntry,
  savedEntries,
  stationStore,
} from "./local";

beforeEach(() => {
  localStorage.clear();
  savedEntries.reload();
});

const entry = (id: string, over: Partial<SavedEntry> = {}): SavedEntry => ({
  id,
  matchId: "2027test_qm1",
  matchRef: "2027test_qm1",
  matchNumber: "1",
  team: 111,
  tbaMatchKey: "2027test_qm1",
  station: "R1",
  createdAt: "2027-03-05T18:00:00.000Z",
  savedAt: "2027-03-05T18:00:00.000Z",
  ...over,
});

describe("station", () => {
  it("is remembered on this device", () => {
    expect(stationStore.get()).toBeNull();
    stationStore.set("B2");
    expect(stationStore.get()).toBe("B2");
  });
});

describe("saved entries", () => {
  it("keeps the newest first and replaces one with the same id", () => {
    savedEntries.add(entry("a"));
    savedEntries.add(entry("b", { team: 222 }));
    savedEntries.add(entry("a", { team: 333 }));
    expect(savedEntries.get().map((e) => e.id)).toEqual(["a", "b"]);
    expect(savedEntries.find("2027test_qm1", 333)?.id).toBe("a");
  });

  it("keeps what another tab saved, and lists it here after a reload", () => {
    savedEntries.add(entry("a"));
    localStorage.setItem(
      "ss.scout.saved",
      JSON.stringify([
        entry("b", { savedAt: "2027-03-05T18:01:00.000Z" }),
        entry("a"),
      ]),
    );
    savedEntries.add(entry("c", { savedAt: "2027-03-05T18:02:00.000Z" }));
    expect(savedEntries.get().map((e) => e.id)).toEqual(["c", "a"]);
    savedEntries.remove("a");
    savedEntries.reload();
    expect(savedEntries.get().map((e) => e.id)).toEqual(["c", "b"]);
  });

  it("survives a reload", () => {
    savedEntries.add(entry("a"));
    savedEntries.reload();
    expect(savedEntries.get()).toHaveLength(1);
  });

  it("groups by TBA key, else event and typed number", () => {
    expect(matchRefOf("2027test_qm1", "2027test", "1")).toBe("2027test_qm1");
    expect(matchRefOf(null, "2027test", " 9 ")).toBe("typed:2027test:9");
  });
});

describe("draft", () => {
  const draft = (a: number, filled = true) => ({
    fingerprint: "shape-1",
    values: { a },
    filled,
  });

  it("restores only for the same form shape and event", () => {
    draftStore.set("2027aaa", draft(1));
    expect(draftStore.get("2027aaa", "shape-1")?.values).toEqual({ a: 1 });
    expect(draftStore.get("2027aaa", "shape-2")).toBeNull();
    expect(draftStore.get("2027bbb", "shape-1")).toBeNull();
    draftStore.set("2027bbb", draft(2));
    draftStore.clear("2027bbb");
    expect(draftStore.get("2027aaa", "shape-1")?.values).toEqual({ a: 1 });
    expect(draftStore.get("2027bbb", "shape-1")).toBeNull();
  });

  it("names only other events with a half-filled form", () => {
    draftStore.set("2027aaa", draft(1));
    draftStore.set("2027bbb", draft(2, false));
    expect(draftStore.otherEvents("2027ccc", "shape-1")).toEqual(["2027aaa"]);
    expect(draftStore.otherEvents("2027aaa", "shape-1")).toEqual([]);
    expect(draftStore.otherEvents("2027ccc", "shape-2")).toEqual([]);
  });

  it("caps the events kept, dropping untouched forms first", () => {
    draftStore.set("2027a", draft(1));
    draftStore.set("2027b", draft(2, false));
    for (const event of ["2027c", "2027d", "2027e"]) {
      draftStore.set(event, draft(3));
    }
    expect(draftStore.get("2027a", "shape-1")).not.toBeNull();
    expect(draftStore.get("2027b", "shape-1")).toBeNull();
    draftStore.set("2027f", draft(4));
    expect(draftStore.get("2027a", "shape-1")).toBeNull();
  });

  it("carries a form filled before any event into the first one", () => {
    draftStore.set("", draft(1));
    expect(draftStore.get("2027aaa", "shape-1")?.values).toEqual({ a: 1 });
    draftStore.set("2027aaa", draft(1));
    expect(draftStore.get("2027bbb", "shape-1")).toBeNull();
  });

  it("prefers a filled form from before any event over an untouched one", () => {
    draftStore.set("2027aaa", draft(1, false));
    draftStore.set("", draft(2));
    expect(draftStore.get("2027aaa", "shape-1")?.values).toEqual({ a: 2 });
  });

  it("gives an older build's single draft to the selected event", () => {
    eventKeyStore.set("2027aaa");
    localStorage.setItem(
      "ss.scout.draft",
      JSON.stringify({ fingerprint: "shape-1", values: { a: 1 } }),
    );
    expect(draftStore.get("2027bbb", "shape-1")).toBeNull();
    expect(draftStore.get("2027aaa", "shape-1")?.values).toEqual({ a: 1 });
    expect(draftStore.otherEvents("2027bbb", "shape-1")).toEqual(["2027aaa"]);
  });
});
