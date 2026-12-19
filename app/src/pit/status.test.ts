import { describe, expect, it } from "vitest";
import type { PitEntry } from "../data/parse";
import { countKinds, isDone, leftText, pitStatus } from "./status";

function entry(over: Partial<PitEntry> & { id: string }): PitEntry {
  return {
    teamNumber: 1111,
    eventKey: "2027test",
    fieldValues: {},
    authorUid: "u1",
    scoutName: "Scout A",
    updatedAt: "2027-03-05T18:00:00.000Z",
    photoKeys: [],
    ...over,
  };
}

const answered = { fieldValues: { a: "x" } };
const three = {
  photoKeys: ["a", "b", "c"],
  photoViews: {
    corner: { key: "a", issues: [] },
    corner2: { key: "b", issues: [] },
    mechanism: { key: "c", issues: [] },
  },
};

const status = (entries: PitEntry[], away = {}) =>
  pitStatus(1111, entries, "2027test", away);

describe("pitStatus", () => {
  it("tracks the questions and the photos separately", () => {
    expect(status([]).kind).toBe("none");
    expect(status([entry({ id: "1", ...answered })]).kind).toBe("questions");
    expect(status([entry({ id: "1", ...three })]).kind).toBe("photos");
    expect(status([entry({ id: "1", ...answered, ...three })]).kind).toBe(
      "both",
    );
  });

  it("does not count an empty form as the questions", () => {
    expect(
      status([entry({ id: "1", fieldValues: { a: "", b: false, c: [] } })])
        .kind,
    ).toBe("none");
  });

  it("needs all three views for the photos", () => {
    const some = status([
      entry({
        id: "1",
        ...answered,
        photoKeys: ["a"],
        photoViews: { corner: { key: "a", issues: [] } },
      }),
    ]);
    expect(some.kind).toBe("questions");
    expect(some.shots).toBe(1);
  });

  it("adds up the form and the photos across the team's entries", () => {
    const s = status([
      entry({ id: "1", ...answered }),
      entry({ id: "2", authorUid: "u2", scoutName: "Scout B", ...three }),
    ]);
    expect(s.kind).toBe("both");
    expect(s.scouts).toEqual(["Scout A", "Scout B"]);
  });

  it("ignores another event's entries but counts one with no event", () => {
    expect(
      status([entry({ id: "1", eventKey: "2026other", ...answered })]).kind,
    ).toBe("none");
    expect(status([entry({ id: "1", eventKey: "", ...answered })]).kind).toBe(
      "questions",
    );
  });

  it("flags a team marked try later, until it is done", () => {
    expect(status([], { 1111: 5 }).away).toBe(true);
    expect(status([], { 2222: 5 }).away).toBe(false);
    expect(
      status([entry({ id: "1", ...answered, ...three })], { 1111: 5 }).away,
    ).toBe(false);
  });

  it("flags a blurry or dark photo", () => {
    const s = status([
      entry({
        id: "1",
        photoKeys: ["a"],
        photoViews: { corner: { key: "a", issues: ["blurry"] } },
      }),
    ]);
    expect(s.flagged).toBe(true);
  });
});

describe("what is left", () => {
  it("says which parts remain", () => {
    expect(leftText(status([]))).toBe("questions + photos");
    expect(
      leftText(
        status([
          entry({
            id: "1",
            photoKeys: ["a"],
            photoViews: { corner: { key: "a", issues: [] } },
          }),
        ]),
      ),
    ).toBe("questions + photos (1/3)");
    expect(leftText(status([entry({ id: "1", ...answered })]))).toBe("photos");
    expect(leftText(status([entry({ id: "1", ...three })]))).toBe("questions");
  });

  it("counts the kinds", () => {
    const list = [
      status([]),
      status([entry({ id: "1", ...answered })]),
      status([entry({ id: "1", ...answered, ...three })]),
      status([], { 1111: 1 }),
    ];
    expect(countKinds(list)).toEqual({
      both: 1,
      questions: 1,
      photos: 0,
      none: 2,
      away: 1,
      total: 4,
    });
    expect(list.filter(isDone)).toHaveLength(1);
  });
});
