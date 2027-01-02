import { describe, expect, it } from "vitest";
import {
  type PrepSight,
  prepNotice,
  prepStarts,
  queueChanges,
  queueNotice,
} from "./alerts";
import { type NexusSnapshot, parseStatus } from "./nexus";
import { rawStatus } from "./nexus.fixture";

const snapshot = (
  status: string,
  label = "Qualification 21",
): NexusSnapshot => {
  const raw = structuredClone(rawStatus) as typeof rawStatus & {
    matches: { label: string; status: string }[];
  };
  for (const m of raw.matches) if (m.label === label) m.status = status;
  return parseStatus(raw) as NexusSnapshot;
};

const us = 11;

describe("queueChanges", () => {
  it("gives nothing for the first answer", () => {
    expect(queueChanges(null, snapshot("Now queuing"), us, new Set())).toEqual(
      [],
    );
  });

  it("gives a match that started queuing", () => {
    const changes = queueChanges(
      snapshot("Queuing soon"),
      snapshot("Now queuing"),
      us,
      new Set(),
    );
    expect(changes.map((m) => [m.label, m.status])).toEqual([
      ["Qualification 21", "Now queuing"],
    ]);
  });

  it("gives a match that went on deck", () => {
    const changes = queueChanges(
      snapshot("Now queuing"),
      snapshot("On deck"),
      us,
      new Set(),
    );
    expect(changes[0]?.status).toBe("On deck");
  });

  it("gives nothing when the status did not change", () => {
    expect(
      queueChanges(snapshot("On deck"), snapshot("On deck"), us, new Set()),
    ).toEqual([]);
  });

  it("gives nothing for a status that is not worth a notice", () => {
    expect(
      queueChanges(snapshot("On deck"), snapshot("On field"), us, new Set()),
    ).toEqual([]);
  });

  it("gives nothing for a match we are not in", () => {
    expect(
      queueChanges(
        snapshot("Queuing soon"),
        snapshot("Now queuing"),
        999,
        new Set(),
      ),
    ).toEqual([]);
  });

  it("tells each status once", () => {
    const told = new Set<string>();
    const first = queueChanges(
      snapshot("Queuing soon"),
      snapshot("On deck"),
      us,
      told,
    );
    const again = queueChanges(
      snapshot("Now queuing"),
      snapshot("On deck"),
      us,
      told,
    );
    expect(first).toHaveLength(1);
    expect(again).toEqual([]);
  });
});

describe("queueNotice", () => {
  const match = queueChanges(
    snapshot("Queuing soon"),
    snapshot("Now queuing"),
    us,
    new Set(),
  )[0];

  it("names the match, the alliance and the pit", () => {
    expect(match && queueNotice(match, us, "2027Test", "B7")).toEqual({
      title: "Q21 is queuing now",
      body: "We play Red. Our pit is B7.",
      tag: "queue-Qualification 21",
      url: "/matches/2027test_qm21",
    });
  });

  it("leaves the pit out when unknown", () => {
    expect(match && queueNotice(match, us, "2027test", undefined).body).toBe(
      "We play Red.",
    );
  });
});

describe("prepStarts", () => {
  const key = "2027test_qm30";
  const sight = (
    step: number,
    brief: PrepSight["brief"] = "due",
  ): PrepSight => ({
    key,
    step,
    brief,
  });

  it("gives a match whose prep began since the last look", () => {
    expect(prepStarts(new Map([[key, -1]]), [sight(0)], new Set())).toEqual([
      key,
    ]);
  });

  it("gives nothing for a match first seen already in prep", () => {
    expect(prepStarts(new Map(), [sight(0)], new Set())).toEqual([]);
    expect(prepStarts(new Map([[key, 0]]), [sight(1)], new Set())).toEqual([]);
  });

  it("gives nothing while prep has not started or once the match started", () => {
    expect(prepStarts(new Map([[key, -1]]), [sight(-1)], new Set())).toEqual(
      [],
    );
    expect(prepStarts(new Map([[key, -1]]), [sight(4)], new Set())).toEqual([]);
  });

  it("gives nothing when the brief is ready or not known yet", () => {
    const before = new Map([[key, -1]]);
    expect(prepStarts(before, [sight(0, "ready")], new Set())).toEqual([]);
    expect(prepStarts(before, [sight(0, "unknown")], new Set())).toEqual([]);
  });

  it("gives a match once", () => {
    const told = new Set<string>();
    const before = new Map([[key, -1]]);
    expect(prepStarts(before, [sight(0)], told)).toEqual([key]);
    expect(prepStarts(before, [sight(0)], told)).toEqual([]);
  });

  it("follows each match on its own", () => {
    const other = { key: "2027test_qm36", step: 0, brief: "due" as const };
    const before = new Map([
      [key, 1],
      [other.key, -1],
    ]);
    expect(prepStarts(before, [sight(2), other], new Set())).toEqual([
      other.key,
    ]);
  });
});

describe("prepNotice", () => {
  it("opens the brief of the match", () => {
    expect(prepNotice("2027test_qm30")).toEqual({
      title: "Q30: time to prep",
      body: "Fill in the brief and mark it ready for the mentors.",
      tag: "prep-2027test_qm30",
      url: "/matches/2027test_qm30?tab=brief",
    });
  });
});
