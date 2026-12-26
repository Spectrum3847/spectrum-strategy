import { describe, expect, it } from "vitest";
import type { ScheduledMatch } from "../scout/schedule";
import { parseStatus } from "./nexus";
import { rawStatus } from "./nexus.fixture";
import {
  countdown,
  cycleMs,
  fieldLine,
  type MatchTiming,
  matchTiming,
  phase,
} from "./timing";

const min = 60_000;
const t0 = 1_800_000_000;

const qual = (n: number, extra: Partial<ScheduledMatch> = {}) =>
  ({
    key: `2027test_qm${n}`,
    compLevel: "qm",
    matchNumber: n,
    red: [1, 2, 3],
    blue: [4, 5, 6],
    ...extra,
  }) satisfies ScheduledMatch;

const played = (count: number, gap: number) =>
  Array.from({ length: count }, (_, i) =>
    qual(i + 1, { actualTime: t0 + i * gap * 60, redScore: 1, blueScore: 1 }),
  );

describe("cycleMs", () => {
  it("is seven minutes with too few played matches", () => {
    expect(cycleMs([])).toBe(7 * min);
    expect(cycleMs(played(3, 8))).toBe(7 * min);
  });

  it("is the median gap between recent starts", () => {
    expect(cycleMs(played(8, 8))).toBe(8 * min);
  });

  it("leaves a break out", () => {
    const matches = [
      ...played(6, 6),
      qual(7, { actualTime: t0 + 5 * 360 + 90 * 60 }),
    ];
    expect(cycleMs(matches)).toBe(6 * min);
  });
});

describe("matchTiming", () => {
  const nexus = parseStatus(rawStatus);

  it("uses the Nexus times and status for a qualification match", () => {
    const t = matchTiming(qual(21), [], nexus);
    expect(t).toMatchObject({
      source: "nexus",
      status: "Now queuing",
      asOf: 1_800_000_000_000,
      started: false,
      times: {
        queue: 1_800_000_000_000,
        onDeck: 1_800_000_240_000,
        onField: 1_800_000_480_000,
        start: 1_800_000_660_000,
      },
    });
  });

  it("measures the delay against the Nexus scheduled start", () => {
    expect(matchTiming(qual(21), [], nexus)?.behindMin).toBe(6);
  });

  it("falls back to the TBA schedule time for the delay", () => {
    const raw = structuredClone(rawStatus);
    const q = raw.matches[1] as { times: Record<string, unknown> };
    q.times.scheduledStartTime = null;
    const t = matchTiming(
      qual(21, { time: 1_800_000_000 + 360 }),
      [],
      parseStatus(raw),
    );
    expect(t?.behindMin).toBe(5);
  });

  it("is started once Nexus has an actual start", () => {
    const raw = structuredClone(rawStatus);
    const q = raw.matches[1] as { times: Record<string, unknown> };
    q.times.actualStartTime = 1_800_000_650_000;
    expect(matchTiming(qual(21), [], parseStatus(raw))?.started).toBe(true);
  });

  it("falls back for a match Nexus does not list", () => {
    const t = matchTiming(qual(30, { predictedTime: t0 }), [], nexus);
    expect(t?.source).toBe("tba");
  });

  it("estimates from TBA's predicted start and the field's pace", () => {
    const schedule = played(8, 8);
    const start = t0 + 3600;
    const t = matchTiming(
      qual(20, { predictedTime: start, time: start - 300 }),
      schedule,
      null,
    );
    expect(t).toMatchObject({ source: "tba", status: null, asOf: null });
    expect(t?.times).toEqual({
      prep: start * 1000 - 5 * 8 * min,
      queue: start * 1000 - 3 * 8 * min,
      onDeck: start * 1000 - 12 * min,
      onField: start * 1000 - 4 * min,
      start: start * 1000,
    });
    expect(t?.behindMin).toBe(5);
  });

  it("uses the scheduled time when TBA has no prediction", () => {
    const t = matchTiming(qual(20, { time: t0 }), [], null);
    expect(t?.times.start).toBe(t0 * 1000);
    expect(t?.behindMin).toBeNull();
  });

  it("is null with no time from any source", () => {
    expect(matchTiming(qual(20), [], nexus)).toBeNull();
    expect(matchTiming(qual(20), [], null)).toBeNull();
  });

  it("starts prep when Nexus starts the qualification match five before", () => {
    const raw = structuredClone(rawStatus);
    raw.matches.push({
      label: "Qualification 16",
      status: "On field",
      redTeams: ["1", "2", "3"],
      blueTeams: ["4", "5", "6"],
      times: { estimatedStartTime: 1_799_999_100_000 },
    } as (typeof raw.matches)[number]);
    const t = matchTiming(qual(21), [], parseStatus(raw));
    expect(t?.source).toBe("nexus");
    expect(t?.times.prep).toBe(1_799_999_100_000);
  });

  it("starts prep when TBA starts the match five before", () => {
    const schedule = [
      qual(15, { predictedTime: t0 + 100 }),
      qual(16, { predictedTime: t0 + 200, actualTime: t0 + 150 }),
    ];
    const prep = (n: number) =>
      matchTiming(qual(n, { predictedTime: t0 + 3600 }), schedule, null)?.times
        .prep;
    expect(prep(20)).toBe((t0 + 100) * 1000);
    expect(prep(21)).toBe((t0 + 150) * 1000);
  });

  it("falls back to five cycles when the match five before has no time", () => {
    const start = t0 + 3600;
    const t = matchTiming(qual(20, { predictedTime: start }), [], null);
    expect(t?.times.prep).toBe(start * 1000 - 5 * 7 * min);
    const early = matchTiming(qual(3, { predictedTime: start }), [], null);
    expect(early?.times.prep).toBe(start * 1000 - 5 * 7 * min);
  });

  it("falls back to five cycles for Nexus when it lacks that match", () => {
    const t = matchTiming(qual(21), [], nexus);
    expect(t?.times.prep).toBe(1_800_000_660_000 - 5 * 7 * min);
  });

  it("uses five cycles for a playoff match", () => {
    const playoff: ScheduledMatch = {
      ...qual(5),
      key: "2027test_sf5m1",
      compLevel: "sf",
      predictedTime: t0,
    };
    const schedule = [qual(0, { predictedTime: t0 - 100 })];
    expect(matchTiming(playoff, schedule, null)?.times.prep).toBe(
      t0 * 1000 - 5 * 7 * min,
    );
  });

  it("does not look up a playoff match in Nexus", () => {
    const playoff: ScheduledMatch = {
      ...qual(1),
      key: "2027test_sf1m1",
      compLevel: "sf",
      predictedTime: t0,
    };
    expect(matchTiming(playoff, [], nexus)?.source).toBe("tba");
  });
});

describe("phase", () => {
  const base: MatchTiming = {
    source: "tba",
    status: null,
    times: { prep: 500, queue: 1000, onDeck: 2000, onField: 3000, start: 4000 },
    behindMin: null,
    asOf: null,
    started: false,
  };

  it("counts down to prep before it", () => {
    expect(phase(base, 400)).toEqual({ step: -1, next: "prep", until: 100 });
  });

  it("moves through the checkpoints by the clock", () => {
    expect(phase(base, 600)).toEqual({ step: 0, next: "queue", until: 400 });
    expect(phase(base, 1000).next).toBe("onDeck");
    expect(phase(base, 2500)).toEqual({ step: 2, next: "onField", until: 500 });
    expect(phase(base, 3500).next).toBe("start");
  });

  it("waits for a posted start past the estimate", () => {
    expect(phase(base, 4000)).toMatchObject({ step: 3, next: "start" });
    expect(phase(base, 4000).until).toBeLessThanOrEqual(0);
  });

  it("has no next checkpoint once started", () => {
    expect(phase({ ...base, started: true }, 4000)).toEqual({
      step: 4,
      next: null,
      until: null,
    });
  });

  it("lets the Nexus status win over the clock", () => {
    const at = (status: MatchTiming["status"], now = 3500) =>
      phase({ ...base, source: "nexus", status }, now);
    expect(at("Queuing soon")).toMatchObject({ step: 0, next: "queue" });
    expect(at("Now queuing")).toMatchObject({ step: 1, next: "onDeck" });
    expect(at("On deck")).toMatchObject({ step: 2, next: "onField" });
    expect(at("On field")).toMatchObject({ step: 3, next: "start" });
  });

  it("counts prep as passed under a Nexus status once its time is past", () => {
    const soon = (now: number) =>
      phase({ ...base, source: "nexus", status: "Queuing soon" }, now);
    expect(soon(400)).toMatchObject({ step: -1, next: "prep" });
    expect(soon(500)).toMatchObject({ step: 0, next: "queue" });
  });

  it("has no countdown when the next time is unknown", () => {
    const t: MatchTiming = {
      ...base,
      source: "nexus",
      status: "Queuing soon",
      times: { ...base.times, queue: null },
    };
    expect(phase(t, 600)).toEqual({ step: 0, next: "queue", until: null });
  });

  it("is started when Nexus has an actual start", () => {
    const t = { ...base, status: "On field" as const, started: true };
    expect(phase(t, 0).step).toBe(4);
  });

  it("reports a due checkpoint as zero or less", () => {
    const t = { ...base, status: "On deck" as const };
    expect(phase(t, 3500).until).toBe(-500);
  });

  it("has no countdown when prep time is unknown", () => {
    const t = { ...base, times: { ...base.times, prep: null } };
    expect(phase(t, 0).until).toBeNull();
  });
});

describe("countdown", () => {
  it("formats minutes and seconds", () => {
    expect(countdown(754_000)).toBe("12:34");
    expect(countdown(9_000)).toBe("0:09");
  });

  it("rounds a part second up", () => {
    expect(countdown(500)).toBe("0:01");
  });

  it("adds hours", () => {
    expect(countdown(3_729_000)).toBe("1:02:09");
  });

  it("says now once due", () => {
    expect(countdown(0)).toBe("now");
    expect(countdown(-5)).toBe("now");
  });

  it("says unknown without a time", () => {
    expect(countdown(null)).toBe("unknown");
  });
});

describe("fieldLine", () => {
  it("says on schedule inside a minute and a half", () => {
    expect(fieldLine(1)).toBe("Field on schedule");
    expect(fieldLine(-1.4)).toBe("Field on schedule");
  });

  it("says behind or ahead", () => {
    expect(fieldLine(6)).toBe("Field 6 minutes behind schedule");
    expect(fieldLine(-4)).toBe("Field 4 minutes ahead of schedule");
  });

  it("says nothing when unknown", () => {
    expect(fieldLine(null)).toBeNull();
  });
});
