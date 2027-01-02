import { describe, expect, it } from "vitest";
import type { AllianceFuel } from "../data/tbaBreakdown";
import { newRequest } from "../rescout/model";
import { parseConfig } from "../scout/config";
import {
  accuracyOf,
  allianceOff,
  type CheckEntry,
  type CheckScale,
  calibrate,
  checkAlliance,
  checkEntries,
  looksFineKey,
  type Parts,
  type Scouted,
  statusOf,
  toCheck,
  type Usual,
  usual,
} from "./matchCheck";

const config = parseConfig({
  title: "T",
  revision: 1,
  sections: [
    {
      name: "Endgame",
      fields: [
        {
          code: "eLow",
          title: "Low Climb (L1)",
          type: "select",
          choices: { "N/A": "Not Attempted", Successful: "Successful" },
        },
      ],
    },
  ],
});

const teams = [1001, 1002, 1003];
const key = (n: number) => `2027test_qm${n}`;

const entry = (
  match: number,
  team: number,
  [auto, teleop]: Parts,
  extra: Partial<CheckEntry> = {},
): CheckEntry => {
  const fieldValues = {
    autoFuelScored: auto,
    teleopFuelScored: teleop,
    robot: `R${teams.indexOf(team) + 1}`,
  };
  return {
    id: `${match}-${team}`,
    tbaMatchKey: key(match),
    teamNumber: team,
    fieldValues,
    rawValues: fieldValues,
    scoutName: `Scout ${"ABC"[teams.indexOf(team)]}`,
    scoutedByName: `Scout ${"ABC"[teams.indexOf(team)]}`,
    createdAt: "2027-03-01T10:00:00.000Z",
    updatedAt: "2027-03-01T10:00:00.000Z",
    ...extra,
  };
};

const fuel = (
  match: number,
  autoCount: number,
  teleopCount: number,
  extra: Partial<AllianceFuel> = {},
): AllianceFuel => ({
  matchKey: key(match),
  alliance: "red",
  teams,
  count: autoCount + teleopCount,
  autoCount,
  teleopCount,
  ...extra,
});

function event(matches: number) {
  const entries: CheckEntry[] = [];
  const official: AllianceFuel[] = [];
  for (let m = 1; m <= matches; m++) {
    for (const team of teams) entries.push(entry(m, team, [8, 30]));
    official.push(fuel(m, 24, 90));
  }
  return { entries, official };
}

function missed() {
  const data = event(10);
  data.entries[1] = entry(1, 1002, [1, 2]);
  data.official[0] = fuel(1, 24, 130);
  return data;
}

const rowsOf = (
  data: ReturnType<typeof event>,
  match: number,
  team?: number,
) => {
  const { checks } = checkEntries(data.entries, data.official, config);
  return checks.filter(
    (c) =>
      c.matchKey === key(match) &&
      (team === undefined || c.entry.teamNumber === team),
  );
};

const scale: CheckScale = {
  alliances: 8,
  ready: true,
  parts: [
    { k: 1, r: 0.2 },
    { k: 1, r: 0.2 },
  ],
};
const usuals: [Usual, Usual][] = teams.map(() => [
  { mu: 8, sd: 6 },
  { mu: 30, sd: 8 },
]);
const alliance = (b: Parts): Scouted => ({
  official: [24, 90],
  robots: [[8, 30], b, [8, 30]],
});

describe("calibrate", () => {
  const one: Scouted = {
    official: [20, 60],
    robots: [
      [5, 20],
      [5, 20],
      [0, 10],
    ],
  };

  it("falls back under 8 alliances", () => {
    const out = calibrate(Array(7).fill(one));
    expect(out.ready).toBe(false);
    expect(out.parts).toEqual([
      { k: 1.15, r: 0.25 },
      { k: 1.15, r: 0.25 },
    ]);
  });

  it("takes each part's scale from 8 or more", () => {
    const out = calibrate(Array(8).fill(one));
    expect(out.ready).toBe(true);
    expect(out.parts[0]).toEqual({ k: 2, r: 0.08 });
    expect(out.parts[1]).toEqual({ k: 1.2, r: 0.08 });
  });

  it("learns only from alliances that scored and were counted", () => {
    const idle: Scouted = {
      official: [0, 0],
      robots: [
        [0, 0],
        [0, 0],
        [0, 0],
      ],
    };
    const out = calibrate([...Array(7).fill(one), ...Array(5).fill(idle)]);
    expect(out.ready).toBe(false);
    expect(out.parts[1]).toEqual({ k: 1.15, r: 0.25 });
  });
});

describe("usual", () => {
  it("leans on the event average and is wide with little to go on", () => {
    const none = usual([], 30);
    expect(none.mu).toBe(30);
    expect(none.sd).toBeCloseTo(18 * Math.SQRT2 * 1.4);
    const many = usual([50, 50, 50, 50], 20);
    expect(many.mu).toBe(40);
    expect(many.sd).toBe(10);
  });
});

describe("checkAlliance", () => {
  it("passes a clean alliance", () => {
    const clean = alliance([8, 30]);
    const out = checkAlliance(clean, usuals, scale);
    expect(out.pOk).toBeGreaterThan(0.9);
    expect(statusOf(out, 1, clean, scale)).toBe("ok");
  });

  it("names the one scout who missed most of a robot", () => {
    const short: Scouted = {
      official: [24, 120],
      robots: [
        [8, 30],
        [1, 2],
        [8, 30],
      ],
    };
    const out = checkAlliance(short, usuals, scale);
    expect(out.p[1]).toBeGreaterThanOrEqual(0.6);
    expect(statusOf(out, 1, short, scale)).toBe("off");
    expect(statusOf(out, 0, short, scale)).toBe("ok");
    expect(out.estimates[1]).toBeGreaterThan(30);
  });

  it("does not flag a miss the alliance total still fits", () => {
    const fits = alliance([1, 2]);
    const out = checkAlliance(fits, usuals, scale);
    expect(allianceOff(fits, scale)).toBe(false);
    expect(statusOf(out, 1, fits, scale)).toBe("ok");
  });

  it("cannot tell which of two equal scouts it was", () => {
    const even: Scouted = {
      official: [24, 90],
      robots: [
        [8, 30],
        [8, 8],
        [8, 8],
      ],
    };
    const out = checkAlliance(even, usuals, scale);
    expect(out.pOk).toBeLessThan(0.5);
    expect(out.p[1]).toBeCloseTo(out.p[2] as number);
    expect(statusOf(out, 1, even, scale)).toBe("maybe");
  });
});

describe("statusOf", () => {
  const short: Scouted = {
    official: [24, 120],
    robots: [
      [0, 0],
      [8, 30],
      [8, 30],
    ],
  };
  const check = { pOk: 0.2, p: [0.7, 0.1, 0], estimates: [40, 38, 38] };
  it("names at 0.6 with a 20 gap and clears the others", () => {
    expect([0, 1].map((i) => statusOf(check, i, short, scale))).toEqual([
      "off",
      "ok",
    ]);
    expect(statusOf({ ...check, p: [0.5, 0.3, 0] }, 0, short, scale)).toBe(
      "maybe",
    );
    expect(
      statusOf({ ...check, estimates: [15, 38, 38] }, 0, short, scale),
    ).toBe("maybe");
  });

  it("flags only totals far from the official count, either way", () => {
    expect(allianceOff(short, scale)).toBe(true);
    expect(allianceOff(alliance([8, 30]), scale)).toBe(false);
    const over: Scouted = {
      official: [10, 40],
      robots: [
        [8, 30],
        [8, 30],
        [0, 0],
      ],
    };
    expect(allianceOff(over, scale)).toBe(true);
    expect(statusOf(check, 0, alliance([8, 30]), scale)).toBe("ok");
  });

  it("scores an entry against the estimate", () => {
    expect(accuracyOf(10, 40)).toBe(0.25);
    expect(accuracyOf(40, 10)).toBe(0.25);
    expect(accuracyOf(0, 4)).toBe(1);
  });
});

describe("checkEntries", () => {
  it("lists a planted miss against its scout", () => {
    const data = missed();
    const { checks } = checkEntries(data.entries, data.official, config);
    const { open } = toCheck(checks, [], data.entries, new Set());
    expect(open.map((c) => [c.entry.id, c.scout, c.status])).toEqual([
      ["1-1002", "Scout B", "off"],
    ]);
    expect(open[0]).toMatchObject({ count: 3, scouted: 79, official: 154 });
  });

  it("leaves a miss the alliance total still fits", () => {
    const data = event(10);
    data.entries[1] = entry(1, 1002, [1, 2]);
    const { checks } = checkEntries(data.entries, data.official, config);
    expect(toCheck(checks, [], data.entries, new Set()).open).toEqual([]);
  });

  it("cannot check with under 8 alliances", () => {
    expect(rowsOf(event(7), 1).map((c) => c.status)).toEqual([
      "cant",
      "cant",
      "cant",
    ]);
  });

  it("cannot check an alliance with a robot unscouted", () => {
    const data = event(10);
    data.entries.splice(0, 1);
    expect(rowsOf(data, 1).map((c) => c.status)).toEqual(["cant", "cant"]);
    expect(rowsOf(data, 2).map((c) => c.status)).toEqual(["ok", "ok", "ok"]);
  });

  it("cannot check without official auto and teleop counts", () => {
    const data = event(10);
    const { autoCount: _, ...rest } = data.official[0] as AllianceFuel;
    data.official[0] = rest;
    expect(rowsOf(data, 1).every((c) => c.status === "cant")).toBe(true);
  });

  it("cannot check while two copies wait in Review", () => {
    const data = event(10);
    data.entries.push(entry(1, 1002, [8, 30], { id: "copy" }));
    expect(rowsOf(data, 1).every((c) => c.status === "cant")).toBe(true);
    const station = event(10);
    station.entries.push(
      entry(1, 1004, [8, 30], { fieldValues: { robot: "R1" } }),
    );
    expect(rowsOf(station, 1).every((c) => c.status === "cant")).toBe(true);
  });

  it("does not judge an entry a lead keyed in", () => {
    const data = event(10);
    data.entries[1] = entry(1, 1002, [1, 2], { addedManually: true });
    expect(rowsOf(data, 1, 1002)[0]?.status).toBe("cant");
  });

  it("lists a climb that differs from the official one", () => {
    const data = event(1);
    data.official[0] = fuel(1, 24, 90, { robotClimbs: [0, 1, null] });
    data.entries[0] = entry(1, 1001, [8, 30], {
      fieldValues: { robot: "R1", eLow: "Successful" },
    });
    const { checks } = checkEntries(data.entries, data.official, config);
    const { open } = toCheck(checks, [], data.entries, new Set());
    expect(open.map((c) => c.climb)).toEqual([{ scout: 1, official: 0 }]);
  });
});

describe("toCheck", () => {
  const planted = () => {
    const data = missed();
    return {
      ...data,
      ...checkEntries(data.entries, data.official, config),
    };
  };

  it("hides a row that looks fine until its counts change", () => {
    const { checks, entries } = planted();
    const row = toCheck(checks, [], entries, new Set()).open[0];
    if (!row) throw new Error("no row");
    const fine = new Set([looksFineKey(row)]);
    expect([...fine]).toEqual([`${key(1)}|red|79`]);
    expect(toCheck(checks, [], entries, fine).open).toEqual([]);
    expect(looksFineKey({ ...row, scouted: 80 })).not.toBe(looksFineKey(row));
  });

  it("moves a row with an open redo request to the asked list", () => {
    const { checks, entries } = planted();
    const request = newRequest(
      {
        eventKey: "2027test",
        matchKey: key(1),
        station: "R2",
        teamNumber: 1002,
        reason: "redo",
        replaceEntryId: "1-1002",
      },
      null,
      { uid: "u1", displayName: "Lead A" },
      Date.parse("2027-03-02T00:00:00.000Z"),
    );
    const out = toCheck(checks, [request], entries, new Set());
    expect(out.open).toEqual([]);
    expect(out.asked.map((c) => c.entry.id)).toEqual(["1-1002"]);
    const cancelled = { ...request, status: "cancelled" as const };
    expect(toCheck(checks, [cancelled], entries, new Set()).open).toHaveLength(
      1,
    );
  });
});

describe("a noisy event", () => {
  it("finds planted misses and rarely accuses a careful scout", () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    const entries: CheckEntry[] = [];
    const official: AllianceFuel[] = [];
    const bad = new Set<string>();
    for (let m = 1; m <= 60; m++) {
      const real = teams.map((_, i): Parts => {
        const level = 1 + i * 0.5;
        return [
          Math.round(8 * level * (0.8 + 0.4 * random())),
          Math.round(30 * level * (0.8 + 0.4 * random())),
        ];
      });
      const miss = m % 6 === 0 ? 2 : -1;
      real.forEach(([auto, teleop], i) => {
        const share = i === miss ? 0.15 : 0.8 + 0.1 * random();
        if (i === miss) bad.add(`${m}-${teams[i]}`);
        entries.push(
          entry(m, teams[i] as number, [
            Math.round(auto * share),
            Math.round(teleop * share),
          ]),
        );
      });
      const total = (p: 0 | 1) => real.reduce((a, r) => a + r[p], 0);
      official.push(fuel(m, total(0), total(1)));
    }
    const { checks } = checkEntries(entries, official, config);
    const named = checks.filter((c) => c.status === "off");
    const right = named.filter((c) => bad.has(c.entry.id));
    expect(right.length).toBeGreaterThanOrEqual(bad.size * 0.7);
    expect(named.length - right.length).toBeLessThanOrEqual(2);
  });
});
