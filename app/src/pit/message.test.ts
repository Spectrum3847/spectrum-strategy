import { describe, expect, it } from "vitest";
import type { PitGroup } from "./groups";
import { allGroupsMessage, groupMessage } from "./message";
import type { PitStatus } from "./status";

const st = (team: number, over: Partial<PitStatus> = {}): PitStatus => ({
  team,
  kind: "none",
  questions: false,
  shots: 0,
  flagged: false,
  away: false,
  scouts: [],
  ...over,
});

const done = (team: number) =>
  st(team, { kind: "both", questions: true, shots: 3 });

const group: PitGroup = {
  name: "Defense",
  members: ["Ann"],
  teams: [1111, 2222, 3333],
  mine: false,
  trait: null,
};
const input = {
  event: "2027test",
  at: "3:05 PM",
  status: new Map([
    [1111, done(1111)],
    [2222, st(2222, { kind: "questions", questions: true, away: true })],
    [3333, st(3333, { shots: 1, flagged: true })],
  ]),
};

describe("groupMessage", () => {
  it("says what is left and what each team is missing", () => {
    expect(groupMessage(group, input)).toBe(
      [
        "Pit scouting, Defense (2027test, 3:05 PM): 1 of 3 done",
        "Still to do:",
        "- 2222: photos (try later)",
        "- 3333: questions + photos (1/3) (retake a flagged photo)",
        "Done: 1111",
        "Questions and photos count separately: do whichever the team has time for.",
      ].join("\n"),
    );
  });

  it("says when the group is done", () => {
    const all = new Map([[1111, done(1111)]]);
    const text = groupMessage(
      { ...group, teams: [1111] },
      { ...input, status: all },
    );
    expect(text).toContain("1 of 1 done");
    expect(text).toContain("All done.");
    expect(text).not.toContain("Still to do");
  });

  it("holds no emoji or em dash", () => {
    expect(groupMessage(group, input)).toMatch(/^[\x20-\x7e\n]+$/);
  });

  it("carries no chat markup", () => {
    expect(groupMessage(group, input)).not.toContain("*");
    expect(allGroupsMessage([group], [], input)).not.toContain("*");
  });
});

describe("allGroupsMessage", () => {
  it("counts every team and lists the teams no group owns", () => {
    const status = new Map(input.status);
    status.set(4444, st(4444));
    const text = allGroupsMessage([group], [4444], { ...input, status });
    expect(text).toContain(
      "1 of 4 teams done, 1 questions only, 0 photos only, 2 not started, 1 try later",
    );
    expect(text).toContain("- Defense: 1/3, left: 2222, 3333");
    expect(text).toContain("- Not in a group: 4444");
  });
});
