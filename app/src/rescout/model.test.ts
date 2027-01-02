import { Timestamp } from "firebase/firestore";
import { describe, expect, it } from "vitest";
import type { Correction } from "../data/corrections";
import type { ScoutShifts } from "../scout/credit";
import {
  askedScout,
  cancelled,
  freeText,
  isDone,
  isOpen,
  newRequest,
  parseRequest,
  requestDoc,
  wrongRobotRequests,
} from "./model";

const author = { uid: "lead-1", displayName: "Lead A" };
const asked = Date.parse("2027-03-01T15:00:00.000Z");
const request = newRequest(
  {
    eventKey: "2027test",
    matchKey: "2027TEST_qm4",
    station: "red 2",
    teamNumber: 1002,
    reason: "redo",
    scoutUid: "s1",
    scoutName: "Scout A",
    replaceEntryId: "old",
  },
  null,
  author,
  asked,
);

const entry = (id: string, at: string, robot = "R2") => ({
  id,
  tbaMatchKey: "2027test_qm4",
  fieldValues: { robot },
  createdAt: at,
});
const after = "2027-03-01T15:05:00.000Z";
const before = "2027-03-01T14:00:00.000Z";

describe("request shape", () => {
  it("is keyed by match and station and stamped", () => {
    expect(requestDoc(request)).toEqual({
      id: "2027test_qm4_R2",
      eventKey: "2027test",
      matchKey: "2027test_qm4",
      station: "R2",
      teamNumber: 1002,
      reason: "redo",
      scoutUid: "s1",
      scoutName: "Scout A",
      replaceEntryId: "old",
      status: "open",
      authorUid: "lead-1",
      authorDisplayName: "Lead A",
      createdAt: "2027-03-01T15:00:00.000Z",
      updatedAt: "2027-03-01T15:00:00.000Z",
      updatedAtTs: Timestamp.fromMillis(asked),
    });
    expect(parseRequest(request.id, requestDoc(request))).toEqual(request);
  });

  it("leaves out nobody and a replaced entry outside a redo", () => {
    const doc = requestDoc(
      newRequest(
        {
          eventKey: "2027test",
          matchKey: "2027test_qm4",
          station: "B1",
          teamNumber: 1004,
          reason: "missed",
          replaceEntryId: "old",
        },
        null,
        author,
        asked,
      ),
    );
    expect(Object.keys(doc)).not.toContain("scoutUid");
    expect(Object.keys(doc)).not.toContain("scoutName");
    expect(Object.keys(doc)).not.toContain("replaceEntryId");
  });

  it("keeps the first author and never goes back in time", () => {
    const again = newRequest(
      { ...request, reason: "missed" },
      request,
      { uid: "lead-2", displayName: "Lead B" },
      asked - 1000,
    );
    expect(again.authorUid).toBe("lead-1");
    expect(again.updatedMs).toBe(asked);
    expect(cancelled(request, 0)).toMatchObject({
      status: "cancelled",
      updatedMs: asked,
    });
  });

  it("keeps the first ask time, so a redo saved before a re-ask still counts", () => {
    const again = newRequest(
      request,
      cancelled(request, asked),
      author,
      asked + 3_600_000,
    );
    expect(again.createdAt).toBe(request.createdAt);
    expect(isDone(again, [entry("e1", after)])).toBe(true);
  });
});

describe("done", () => {
  it("needs a later entry for the robot that is not the replaced one", () => {
    expect(isDone(request, [])).toBe(false);
    expect(isDone(request, [entry("e1", before)])).toBe(false);
    expect(isDone(request, [entry("old", after)])).toBe(false);
    expect(isDone(request, [entry("e1", after, "R1")])).toBe(false);
    expect(isDone(request, [entry("e1", after)])).toBe(true);
    expect(isOpen(request, [entry("e1", after)])).toBe(false);
    expect(isOpen(request, [])).toBe(true);
    expect(isOpen(cancelled(request, asked), [])).toBe(false);
  });

  const missed = { ...request, reason: "missed" as const };
  const fix = (id: string, more: Partial<Correction>): Correction => ({
    id,
    kind: "match",
    eventKey: "2027test",
    fields: {},
    note: "",
    authorUid: "lead-1",
    authorDisplayName: "Lead A",
    history: [],
    updatedMs: 0,
    ...more,
  });

  it("takes any entry for a robot nobody had, whatever its clock", () => {
    const { replaceEntryId: _, ...ask } = missed;
    expect(isDone(ask, [entry("e1", before)])).toBe(true);
  });

  it("takes a redo that names the ask even from a slow clock", () => {
    expect(
      isDone(request, [{ ...entry("e1", before), rescoutOf: request.id }]),
    ).toBe(true);
    expect(
      isDone(request, [{ ...entry("e1", before), replacesEntryId: "old" }]),
    ).toBe(true);
  });

  it("counts an entry where a lead moved it, and not one set aside", () => {
    const { replaceEntryId: _, ...ask } = missed;
    const elsewhere = entry("e1", after, "R1");
    expect(isDone(ask, [elsewhere])).toBe(false);
    expect(isDone(ask, [elsewhere], [fix("e1", { station: "R2" })])).toBe(true);
    expect(
      isDone(ask, [entry("e2", after)], [fix("e2", { setAside: true })]),
    ).toBe(false);
  });
});

describe("wrong robot asks", () => {
  const schedule = [
    {
      key: "2027test_qm4",
      compLevel: "qm",
      matchNumber: 4,
      red: [1001, 1002, 1003],
      blue: [1004, 1005, 1006],
    },
  ];
  const switched = {
    ...entry("w", after, "B1"),
    meantStation: "R2",
    scoutName: "Scout A",
    scouterUid: "s1",
  };
  const run = (over: Partial<Parameters<typeof wrongRobotRequests>[0]> = {}) =>
    wrongRobotRequests({
      eventKey: "2027test",
      entries: [switched],
      corrections: [],
      requests: [],
      schedule,
      author,
      nowMs: asked,
      ...over,
    });

  it("asks the credited scout for the robot they meant to watch", () => {
    expect(run()).toMatchObject([
      {
        id: "2027test_qm4_R2",
        teamNumber: 1002,
        reason: "wrong-robot",
        scoutUid: "s1",
        scoutName: "Scout A",
        status: "open",
      },
    ]);
  });

  it("asks once, and not when the robot has an entry", () => {
    expect(run({ requests: [cancelled(request, asked)] })).toEqual([]);
    expect(
      run({
        entries: [
          switched,
          { ...entry("e1", after), scoutName: "Scout B", scouterUid: "s2" },
        ],
      }),
    ).toEqual([]);
    expect(
      run({ entries: [switched, { ...switched, id: "w2" }] }),
    ).toHaveLength(1);
    expect(run({ schedule: [] })).toEqual([]);
  });
});

describe("free text", () => {
  const shifts: ScoutShifts = {
    roster: [{ uid: "s1", name: "Scout A" }],
    rotations: [
      {
        uid: "s1",
        blocks: [
          { startMatch: 13, endMatch: 18, station: "R1" },
          { startMatch: 30, endMatch: 35, station: "R1" },
        ],
      },
    ],
    colors: new Map(),
    texts: new Map(),
    matchCount: 40,
    authorUid: "",
    authorDisplayName: "",
  };

  it("names the end of this shift or the start of the next", () => {
    expect(freeText(shifts, "s1", 14)).toBe(
      "You are free after your shift ends at Q18.",
    );
    expect(freeText(shifts, "s1", 20)).toBe(
      "You are free before your next shift at Q30.",
    );
    expect(freeText(shifts, "s1", 36)).toBeNull();
    expect(freeText(shifts, "s2", 14)).toBeNull();
  });
});

describe("who is asked", () => {
  it("names nobody for a scanned copy no station credited", () => {
    const base = { scoutName: "Lead A", scouterUid: "lead-1" };
    expect(askedScout({ id: "scan-1", ...base })).toEqual({});
    expect(
      askedScout({ id: "scan-1", ...base, scoutedByName: "Scout B" }),
    ).toEqual({ scoutUid: "lead-1", scoutName: "Lead A" });
    expect(askedScout({ id: "e1", ...base })).toEqual({
      scoutUid: "lead-1",
      scoutName: "Lead A",
    });
  });
});
