import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { OutboxItem } from "../outbox/outbox";
import { encodeData } from "../outbox/serialize";
import { nextMatchNumberFor } from "../scout/schedule";
import { comingUp, missedAt } from "../scout/station";
import {
  canSkip,
  newSkip,
  parseSkip,
  skipDocument,
  skipFor,
  skipPath,
  skipReasons,
  skipRefs,
  withUnsent,
} from "./skips";

const input = {
  eventKey: "2027test",
  tbaMatchKey: "2027test_qm4",
  matchNumber: 4,
  station: "R2",
  reason: "on_break",
  uid: "u1",
  name: "Scout A",
} as const;
const skip = newSkip(input);
const match = {
  key: "2027test_qm4",
  compLevel: "qm",
  matchNumber: 4,
  red: [1, 2, 3],
  blue: [4, 5, 6],
};

const rules = readFileSync(
  new URL("../../../firestore.rules", import.meta.url),
  "utf8",
);
const block = rules.slice(rules.indexOf("function isValidScoutSkip"));
const quoted = (list: string) =>
  [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);

describe("scout skips", () => {
  it("emits exactly the keys and reasons the rules accept", () => {
    const keys = quoted(/hasOnly\(\[([^\]]+)\]/.exec(block)?.[1] ?? "");
    expect(Object.keys(skipDocument(skip, new Date())).sort()).toEqual(
      keys.sort(),
    );
    const reasons = quoted(
      /data\.reason in \[([^\]]+)\]/.exec(block)?.[1] ?? "",
    );
    expect(Object.keys(skipReasons)).toEqual(reasons);
  });

  it("keys one document per match and station, with or without a schedule", () => {
    expect(skip.id).toBe("2027test_qm4_R2");
    const typed = newSkip({ ...input, tbaMatchKey: null });
    expect(typed.id).toBe("2027test_typed_4_R2");
    expect(skipFor([typed], match, "R2")).toBe(typed);
    expect(skipFor([skip], match, "R2")).toBe(skip);
    expect(skipFor([skip], match, "R1")).toBeUndefined();
  });

  it("drops a document it cannot read", () => {
    expect(parseSkip({ ...skip, reason: "toString" })).toBeNull();
    expect(parseSkip({ ...skip, station: "X9" })).toBeNull();
    expect(parseSkip(skipDocument(skip, new Date()))).toEqual(skip);
  });

  it("lists a skipped match with its reason before it is played", () => {
    const missed = missedAt({
      station: "R2",
      schedule: [match],
      saved: [],
      skips: [skip],
    });
    expect(missed.rows).toEqual([
      { matchNumber: 4, team: 2, skipped: "on_break" },
    ]);
  });

  const quals = Array.from({ length: 22 }, (_, i) => ({
    ...match,
    key: `2027test_qm${i + 1}`,
    matchNumber: i + 1,
  }));

  it("passes over a skipped match without moving the station past others", () => {
    const at = (n: number) => ({
      tbaMatchKey: `2027test_qm${n}`,
      station: "R2",
    });
    const ahead = skipRefs(
      [newSkip({ ...input, tbaMatchKey: null, matchNumber: 20 })],
      quals,
    );
    expect(ahead[0]?.tbaMatchKey).toBe("2027test_qm20");
    const saved = [at(12), ...ahead];
    expect(nextMatchNumberFor("R2", quals, saved)).toBe(13);
    expect(nextMatchNumberFor("R2", quals, ahead)).toBe(1);
    expect(
      comingUp({
        station: "R2",
        schedule: quals,
        saved: [at(18), ...ahead],
        shifts: null,
      }).map((r) => r.matchNumber),
    ).toEqual([19, 21, 22]);
  });

  it("offers no skip where an entry or another scout's skip holds the slot", () => {
    const may = (over: Partial<Parameters<typeof canSkip>[0]>) =>
      canSkip({
        slot: skip,
        matchNumber: 4,
        skippedHere: undefined,
        saved: [],
        remote: [],
        ...over,
      });
    const remote = (over: object) => ({
      id: "e1",
      tbaMatchKey: "2027test_qm4",
      fieldValues: { robot: "R2", matchNumber: "4" },
      ...over,
    });
    expect(may({})).toBe(true);
    expect(may({ remote: [remote({})] })).toBe(false);
    expect(may({ remote: [remote({ tbaMatchKey: null })] })).toBe(false);
    expect(
      may({
        remote: [remote({ fieldValues: { robot: "B1" }, meantStation: "R2" })],
      }),
    ).toBe(false);
    expect(may({ remote: [remote({ tbaMatchKey: "2027test_qm5" })] })).toBe(
      true,
    );
    const own = {
      id: "e2",
      matchId: "",
      matchRef: "typed:2027test:4",
      matchNumber: "4",
      team: 2,
      tbaMatchKey: null,
      station: "R2",
      createdAt: "",
      savedAt: "",
    };
    expect(may({ saved: [own] })).toBe(false);
    expect(may({ saved: [{ ...own, matchRef: "typed:2027other:4" }] })).toBe(
      true,
    );
    expect(may({ skippedHere: skip })).toBe(true);
    expect(may({ skippedHere: { ...skip, authorUid: "u2" } })).toBe(false);
  });

  it("shows unsent skips and undos over the stored ones", () => {
    const item = (over: Partial<OutboxItem>): OutboxItem => ({
      id: "o1",
      path: skipPath(skip.id),
      data: encodeData(skipDocument(skip, new Date())),
      kind: "set",
      label: "",
      createdAt: "",
      status: "on-device",
      ...over,
    });
    expect(withUnsent([], [item({})], "2027test")).toEqual([skip]);
    expect(withUnsent([], [item({ status: "refused" })], "2027test")).toEqual(
      [],
    );
    expect(
      withUnsent([skip], [item({ kind: "delete", data: {} })], "2027test"),
    ).toEqual([]);
  });
});
