import { describe, expect, it } from "vitest";
import type { PitGroup } from "../pit/groups";
import type { PitStatus } from "../pit/status";
import { parseShifts, type ScoutShifts } from "../scout/credit";
import type { TraitDef } from "../trex/traits";
import {
  briefReadyDraft,
  groupPitDraft,
  groupsDraft,
  noteDraft,
  pitDraft,
  scheduleDraft,
} from "./drafts";

const accounts = [
  { uid: "u1", displayName: "Ann Lee" },
  { uid: "u2", displayName: "Bo Ray" },
  { uid: "u3", displayName: "Twin" },
  { uid: "u4", displayName: "twin" },
];

const traits: TraitDef[] = [
  {
    key: "d",
    label: "Defense",
    lookFor: "Pins and fouls",
    anchors: { "1": "Gets pushed around", "5": "Never pinned" },
    retired: false,
  },
  { key: "e", label: "Endgame", lookFor: "", retired: false },
  { key: "f", label: "Old", lookFor: "Gone", retired: true },
];

const groups: PitGroup[] = [
  {
    name: "Defense",
    members: ["ann lee", "Nobody", "Twin"],
    teams: [118, 254],
    mine: false,
    trait: "d",
  },
  {
    name: "Endgame",
    members: ["Bo Ray"],
    teams: [],
    mine: false,
    trait: "e",
  },
];

describe("groupsDraft", () => {
  const draft = groupsDraft({
    groups,
    unassigned: [971],
    traits,
    accounts,
    eventKey: "2027test",
  });

  it("matches members to accounts by name, not by guessing", () => {
    const defense = draft.audiences[0];
    expect(defense?.uids).toEqual(["u1"]);
    expect(defense?.unmatched.sort()).toEqual(["Nobody", "Twin"]);
    expect(draft.audiences[1]?.uids).toEqual(["u2"]);
  });

  it("tells each member their group, pit teams and what to look for", () => {
    expect(draft.audiences[0]?.text).toBe(
      [
        "You are in Defense.",
        "Pit teams: 118, 254.",
        "Look for: Pins and fouls",
        "The rating guide, what a 1, a 3 and a 5 look like, is in the app when you rate.",
      ].join("\n"),
    );
    expect(draft.audiences[1]?.text).toBe(
      "You are in Endgame.\nPit teams: none yet.",
    );
  });

  it("gives everyone else every description, and says the guide is in the app", () => {
    expect(draft.general).toContain(
      "What to look for\nDefense: Pins and fouls",
    );
    const looks = draft.general.split("What to look for")[1] ?? "";
    expect(looks).not.toContain("Endgame");
    expect(looks).not.toContain("Gone");
    expect(draft.general).toContain("rating guide");
    expect(draft.general).not.toContain("Gets pushed around");
  });

  it("is one message: groups, pit teams and descriptions together", () => {
    expect(draft.kind).toBe("groups");
    expect(draft.title).toBe("T-REx groups, pit teams and what to look for");
  });

  it("leaves the guide line out when no trait has one", () => {
    const plain = groupsDraft({
      groups,
      unassigned: [],
      traits: traits.map((t) => ({ ...t, anchors: undefined })),
      accounts,
      eventKey: "",
    });
    expect(plain.audiences[0]?.text).not.toContain("rating guide");
    expect(plain.general).not.toContain("rating guide");
  });

  it("gives everyone else the groups and the teams no group owns", () => {
    expect(draft.general).toContain("T-REx groups, 2027test");
    expect(draft.general).toContain(
      "Defense: ann lee, Nobody, Twin. Pit teams: 118, 254.",
    );
    expect(draft.general).toContain("Not in a group: 971.");
  });
});

describe("pitDraft", () => {
  const status = (team: number, over: Partial<PitStatus> = {}): PitStatus => ({
    team,
    kind: "none",
    questions: false,
    shots: 0,
    flagged: false,
    away: false,
    scouts: [],
    ...over,
  });
  const input = {
    event: "2027test",
    at: "3:05 PM",
    status: new Map([
      [118, status(118, { kind: "both", questions: true, shots: 3 })],
      [254, status(254)],
    ]),
  };
  const draft = pitDraft({ groups, unassigned: [], accounts, status: input });

  it("sends each group what is left, with no chat markup", () => {
    const text = draft.audiences[0]?.text ?? "";
    expect(text).toContain("Pit scouting, Defense");
    expect(text).toContain("254: questions + photos");
    expect(text).not.toContain("*");
    expect(draft.general).not.toContain("*");
    expect(draft.kind).toBe("pit");
  });

  it("sends one group's status to its members only", () => {
    const [group] = groups;
    if (!group) throw new Error("no group");
    const one = groupPitDraft({ group, accounts, status: input });
    expect(one.general).toBe("");
    expect(one.audiences).toHaveLength(1);
    expect(one.audiences[0]).toMatchObject({ group: "Defense", uids: ["u1"] });
    expect(one.audiences[0]?.unmatched.sort()).toEqual(["Nobody", "Twin"]);
    expect(one.audiences[0]?.text).toContain("Pit scouting, Defense");
    expect(one.title).toBe("Pit scouting, Defense");
    expect(one.kind).toBe("pit");
  });
});

const shifts = parseShifts({
  matchCount: 40,
  roster: [
    { uid: "u1", name: "Ann Lee" },
    { uid: "", name: "Bo Ray" },
    { uid: "", name: "Zed" },
    { uid: "u9", name: "No Shifts" },
  ],
  rotations: [
    {
      uid: "u1",
      shifts: [
        { startMatch: 31, endMatch: 36, station: "B3" },
        { startMatch: 13, endMatch: 18, station: "R1" },
      ],
    },
    { uid: "", shifts: [{ startMatch: 7, endMatch: 7, station: null }] },
    { uid: "", shifts: [{ startMatch: 1, endMatch: 6, station: "R2" }] },
    { uid: "u9", shifts: [] },
  ],
}) as ScoutShifts;

describe("scheduleDraft", () => {
  const draft = scheduleDraft({ shifts, accounts });

  it("gives each scout their own shifts, in match order, with the station", () => {
    expect(draft.audiences[0]).toMatchObject({
      group: "Ann Lee",
      uids: ["u1"],
      text: "Your scouting shifts: Q13 to Q18 (Red 1), Q31 to Q36 (Blue 3).",
    });
  });

  it("matches a scout to an account by name when the grid has no uid", () => {
    expect(draft.audiences[1]).toMatchObject({
      group: "Bo Ray",
      uids: ["u2"],
      text: "Your scouting shifts: Q7.",
    });
  });

  it("names a scout with no single account and sends them the general notice", () => {
    expect(draft.audiences).toHaveLength(2);
    expect(draft.notes).toEqual([
      "No single account named Zed. They get the general notice.",
    ]);
  });

  it("skips a scout with no shifts", () => {
    expect(draft.audiences.map((a) => a.group)).not.toContain("No Shifts");
  });

  it("is a general notice plus named examples", () => {
    expect(draft.kind).toBe("schedule");
    expect(draft.general).toContain("schedule is ready");
    expect(draft.exampleLimit).toBe(3);
  });
});

describe("briefReadyDraft", () => {
  const input = {
    label: "Q87",
    side: "blue" as const,
    red: [1, 2, 3],
    blue: [10, 20, 30],
    us: 20,
  };
  const draft = briefReadyDraft(input);

  it("goes to mentors only, as one general message", () => {
    expect(draft.kind).toBe("brief");
    expect(draft.roles).toEqual(["mentor"]);
    expect(draft.audiences).toEqual([]);
    expect(draft.title).toBe("Brief for Q87 is ready");
  });

  it("says which alliance we are on, our partners and the opponents", () => {
    expect(draft.general).toBe(
      "Q87: we are Blue with 10 and 30 against 1, 2, 3. Open the match, then Brief.",
    );
  });

  it("copes with no partners", () => {
    const alone = briefReadyDraft({ ...input, blue: [20] });
    expect(alone.general).toBe(
      "Q87: we are Blue against 1, 2, 3. Open the match, then Brief.",
    );
  });
});

describe("noteDraft", () => {
  it("is one general message", () => {
    expect(noteDraft("Hello", "Body")).toEqual({
      kind: "note",
      title: "Hello",
      audiences: [],
      general: "Body",
    });
  });
});
