import { readFileSync } from "node:fs";
import { Timestamp } from "firebase/firestore";
import { describe, expect, it } from "vitest";
import type { OutboxItem } from "../outbox/outbox";
import {
  awayAt,
  awayDocument,
  awayId,
  awayPath,
  finishedMarks,
  parseAwayMark,
  unsavedMarks,
} from "./tryLater";

const now = new Date("2027-03-05T18:00:00.000Z");
const input = {
  eventKey: "2027test",
  team: 1111,
  uid: "u1",
  name: "Scout A",
  now,
};

describe("try later marks", () => {
  it("keys a mark by event and team", () => {
    expect(awayId("2027test", 1111)).toBe("2027test_1111");
    expect(awayPath("2027test", 1111)).toBe("pitAway/2027test_1111");
  });

  it("builds the document the rules take", () => {
    const doc = awayDocument(input);
    expect(doc).toEqual({
      id: "2027test_1111",
      eventKey: "2027test",
      teamNumber: 1111,
      authorUid: "u1",
      authorDisplayName: "Scout A",
      updatedAt: now.toISOString(),
      updatedAtTs: Timestamp.fromDate(now),
    });
  });

  it("emits only keys the rules list", () => {
    const rules = readFileSync(
      new URL("../../../firestore.rules", import.meta.url),
      "utf8",
    );
    const body = rules.slice(rules.indexOf("function isValidPitAway("));
    const listed = [
      ...(/hasOnly\(\[([^\]]*)\]\)/.exec(body)?.[1] ?? "").matchAll(
        /'([^']+)'/g,
      ),
    ].map((m) => m[1]);
    expect(listed.length).toBeGreaterThan(0);
    for (const key of Object.keys(awayDocument(input))) {
      expect(listed).toContain(key);
    }
  });

  it("reads a mark, preferring the server stamp", () => {
    const data = {
      eventKey: "2027test",
      teamNumber: 1111,
      authorDisplayName: "Scout A",
      updatedAt: "2027-03-05T18:00:00.000Z",
      updatedAtTs: Timestamp.fromMillis(Date.parse("2027-03-05T18:00:05Z")),
    };
    expect(parseAwayMark(data, "2027test")).toEqual({
      team: 1111,
      atMs: Date.parse("2027-03-05T18:00:05Z"),
      by: "Scout A",
    });
    const { updatedAtTs: _gone, ...legacy } = data;
    expect(parseAwayMark(legacy, "2027test")?.atMs).toBe(
      Date.parse("2027-03-05T18:00:00Z"),
    );
  });

  it("ignores a mark for another event or without a team", () => {
    expect(
      parseAwayMark({ eventKey: "2026old", teamNumber: 1 }, "2027test"),
    ).toBeNull();
    expect(
      parseAwayMark({ eventKey: "2027test", teamNumber: "1111" }, "2027test"),
    ).toBeNull();
  });

  it("gives the status the time of each mark by team", () => {
    expect(
      awayAt([
        { team: 1111, atMs: 5, by: "" },
        { team: 2222, atMs: 9, by: "" },
      ]),
    ).toEqual({ 1111: 5, 2222: 9 });
  });

  it("clears the marks of finished teams only", () => {
    const marks = [
      { team: 1111, atMs: 5, by: "" },
      { team: 2222, atMs: 9, by: "" },
    ];
    expect(finishedMarks(marks, (t) => t === 2222)).toEqual([2222]);
    expect(finishedMarks(marks, () => false)).toEqual([]);
  });

  it("finds the teams whose mark is not in the database yet", () => {
    const item = (path: string, status: OutboxItem["status"]): OutboxItem => ({
      id: path,
      path,
      data: {},
      label: "",
      createdAt: "",
      status,
    });
    const outbox = [
      item("pitAway/2027test_1111", "on-device"),
      item("pitAway/2027test_2222", "sending"),
      item("pitAway/2027test_3333", "in-database"),
      item("pitAway/2027test_4444", "refused"),
      item("pitAway/2027other_5555", "sending"),
      item("pitEntries/2027test_6666", "sending"),
    ];
    expect([...unsavedMarks(outbox, "2027test")].sort()).toEqual([1111, 2222]);
  });
});
