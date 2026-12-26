import { describe, expect, it } from "vitest";
import type { Correction } from "../data/corrections";
import {
  flaggedCount,
  otherScoutsCopy,
  type ReviewEntry,
  reviewState,
  scheduledTeam,
  slotOf,
  superseded,
} from "./review";
import type { ScheduledMatch } from "./schedule";

const entry = (
  id: string,
  team: number,
  over: Partial<ReviewEntry> & { station?: string } = {},
): ReviewEntry => {
  const { station = "R1", ...rest } = over;
  return {
    id,
    tbaMatchKey: "2027test_qm4",
    teamNumber: team,
    fieldValues: station === "" ? {} : { robot: station },
    updatedAt: "2027-03-01T10:00:00.000Z",
    scoutName: `Scout ${id}`,
    ...rest,
  };
};

const correction = (
  id: string,
  over: Partial<Correction> = {},
): Correction => ({
  id,
  kind: "match",
  eventKey: "2027test",
  fields: {},
  note: "",
  authorUid: "lead",
  authorDisplayName: "Lead",
  history: [],
  updatedMs: 1,
  ...over,
});

const schedule: ScheduledMatch[] = [
  {
    key: "2027test_qm4",
    compLevel: "qm",
    matchNumber: 4,
    red: [254, 971, 1678],
    blue: [118, 148, 330],
  },
  {
    key: "2027test_sf2m1",
    compLevel: "sf",
    matchNumber: 1,
    red: [1, 2, 3],
    blue: [4, 5, 6],
  },
];

describe("slotOf", () => {
  it("uses the station, else the team, and skips an entry with no match key", () => {
    expect(slotOf(entry("a", 254, { station: "Red 1" }))).toBe(
      "2027test_qm4|R1",
    );
    expect(slotOf(entry("a", 254, { station: "" }))).toBe(
      "2027test_qm4|team254",
    );
    expect(slotOf(entry("a", 254, { tbaMatchKey: null }))).toBeNull();
  });
});

describe("scheduledTeam", () => {
  it("reads any match by key, playoffs included", () => {
    expect(scheduledTeam(schedule, "2027test_qm4", "B2")).toBe(148);
    expect(scheduledTeam(schedule, "2027TEST_SF2M1", "R3")).toBe(3);
    expect(scheduledTeam(schedule, "2027test_qm9", "R1")).toBeNull();
    expect(scheduledTeam(schedule, "2027test_qm4", "")).toBeNull();
  });
});

describe("reviewState", () => {
  it("finds nothing when every slot has one entry and the team matches", () => {
    const state = reviewState(
      [entry("a", 254), entry("b", 971, { station: "R2" })],
      [],
      schedule,
    );
    expect(state.problems).toEqual([]);
  });

  it("flags two copies of one slot, newest first", () => {
    const state = reviewState(
      [
        entry("old", 254, { updatedAt: "2027-03-01T10:00:00.000Z" }),
        entry("new", 254, { updatedAt: "2027-03-01T10:05:00.000Z" }),
      ],
      [],
      schedule,
    );
    expect(state.problems).toHaveLength(1);
    const [p] = state.problems;
    expect(p).toMatchObject({
      matchLabel: "Q4",
      station: "R1",
      expectedTeam: 254,
      twoCopies: true,
    });
    expect(p?.copies.map((c) => c.entry.id)).toEqual(["new", "old"]);
  });

  it("groups station-less entries by team", () => {
    const two = reviewState(
      [entry("a", 254, { station: "" }), entry("b", 254, { station: "" })],
      [],
      schedule,
    );
    expect(two.problems).toHaveLength(1);
    expect(two.problems[0]?.expectedTeam).toBeNull();
    const apart = reviewState(
      [entry("a", 254, { station: "" }), entry("b", 971, { station: "" })],
      [],
      schedule,
    );
    expect(apart.problems).toEqual([]);
  });

  it("skips a copy a lead set aside", () => {
    const state = reviewState(
      [entry("a", 254), entry("b", 254)],
      [correction("b", { setAside: true })],
      schedule,
    );
    expect(state.problems).toEqual([]);
    expect(state.setAside.map((e) => e.id)).toEqual(["b"]);
  });

  it("flags a team the schedule does not put in the station", () => {
    const state = reviewState([entry("a", 971)], [], schedule);
    expect(state.problems).toHaveLength(1);
    expect(state.problems[0]).toMatchObject({
      twoCopies: false,
      expectedTeam: 254,
    });
    expect(state.problems[0]?.copies[0]?.wrongTeam).toBe(true);
  });

  it("clears the flag once a lead confirmed a team, either way", () => {
    for (const teamNumber of [971, 254]) {
      const state = reviewState(
        [entry("a", 971)],
        [correction("a", { teamNumber })],
        schedule,
      );
      expect(state.problems, String(teamNumber)).toEqual([]);
      expect(state.checked).toEqual([
        { entry: expect.objectContaining({ id: "a" }), team: teamNumber },
      ]);
    }
  });

  it("does not check a match the schedule lacks", () => {
    const state = reviewState(
      [entry("a", 971, { tbaMatchKey: "2027test_qm99" })],
      [],
      schedule,
    );
    expect(state.problems).toEqual([]);
  });

  it("checks playoff matches by key", () => {
    const state = reviewState(
      [entry("a", 9, { tbaMatchKey: "2027test_sf2m1", station: "R1" })],
      [],
      schedule,
    );
    expect(state.problems[0]).toMatchObject({
      matchLabel: "SF2",
      expectedTeam: 1,
    });
  });

  it("lists the newest problem first and counts flagged entries", () => {
    const state = reviewState(
      [
        entry("a", 971, { updatedAt: "2027-03-01T10:00:00.000Z" }),
        entry("b", 5, {
          station: "B1",
          tbaMatchKey: "2027test_qm5",
          updatedAt: "2027-03-01T11:00:00.000Z",
        }),
        entry("c", 254, { station: "R1", tbaMatchKey: "2027test_qm4" }),
        entry("d", 971, { station: "R2", tbaMatchKey: "2027test_qm4" }),
      ],
      [],
      [
        ...schedule,
        {
          ...(schedule[0] as ScheduledMatch),
          key: "2027test_qm5",
          matchNumber: 5,
        },
      ],
    );
    expect(state.problems.map((p) => p.slot)).toEqual([
      "2027test_qm5|B1",
      "2027test_qm4|R1",
    ]);
    expect(flaggedCount(state.problems)).toBe(3);
  });
});

describe("a moved copy", () => {
  const two = [entry("a", 254), entry("b", 254)];
  const move = (over: Partial<Correction>) => correction("b", over);

  it("leaves the slot it came from and takes the one it moved to", () => {
    const state = reviewState(two, [move({ station: "B1" })], schedule);
    expect(state.problems.filter((p) => p.twoCopies)).toEqual([]);
    expect(state.moved).toMatchObject([
      { id: "b", rawStation: "R1", fieldValues: { robot: "B1" } },
    ]);
    expect(state.checked).toEqual([]);
  });

  it("makes two copies where it lands on another, and is undone", () => {
    const entries = [...two.slice(0, 1), entry("b", 254), entry("c", 118)];
    entries[2] = { ...entry("c", 118), fieldValues: { robot: "B1" } };
    const moved = reviewState(entries, [move({ station: "B1" })], schedule);
    expect(moved.problems.find((p) => p.station === "B1")?.twoCopies).toBe(
      true,
    );
    const undone = reviewState(entries, [move({})], schedule);
    expect(undone.problems.find((p) => p.station === "R1")?.twoCopies).toBe(
      true,
    );
    expect(undone.moved).toEqual([]);
  });
});

describe("otherScoutsCopy", () => {
  const remote = [
    {
      ...entry("r1", 254, { authorUid: "other", scoutName: "Sam" }),
    },
  ];
  it("finds another account's entry on the same match and station", () => {
    expect(
      otherScoutsCopy(remote, "2027test_qm4", "red 1", {
        uid: "me",
        entryId: null,
      }),
    ).toEqual({ scoutName: "Sam" });
  });

  it("ignores the scout's own entry and a different station", () => {
    expect(
      otherScoutsCopy(remote, "2027test_qm4", "R1", {
        uid: "other",
        entryId: null,
      }),
    ).toBeNull();
    expect(
      otherScoutsCopy(remote, "2027test_qm4", "R1", {
        uid: "me",
        entryId: "r1",
      }),
    ).toBeNull();
    expect(
      otherScoutsCopy(remote, "2027test_qm4", "R2", {
        uid: "me",
        entryId: null,
      }),
    ).toBeNull();
    expect(
      otherScoutsCopy(remote, null, "R1", { uid: "me", entryId: null }),
    ).toBeNull();
  });
});

describe("superseded copies", () => {
  it("are not problems", () => {
    for (const pair of [
      [entry("old", 254), entry("new", 254, { replacesEntryId: "old" })],
      [entry("own", 254), entry("w", 254, { meantStation: "B2" })],
    ]) {
      expect(reviewState(pair, [], schedule).problems).toEqual([]);
    }
  });

  it("only replace an entry of the same robot in the same match", () => {
    const other = entry("other", 1002, { station: "R2" });
    const hijack = entry("new", 254, { replacesEntryId: "other" });
    expect(superseded([other, hijack])).toEqual(new Set());
    const self = entry("self", 254, { replacesEntryId: "self" });
    expect(superseded([self])).toEqual(new Set());
  });
});
