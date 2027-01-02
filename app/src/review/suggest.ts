import { countOf } from "../accuracy/opr";
import { season } from "../accuracy/season";
import { matchLabel } from "../data/matchKey";
import type { AllianceFuel } from "../data/tbaBreakdown";
import { isContradictedNoShow, isNoShowAnswer } from "../export/csv";
import { qualNumber } from "../rescout/model";
import {
  allFields,
  labelForStored,
  normalizeStation,
  type ScoutConfig,
  type Values,
} from "../scout/config";
import { type ScoutShifts, scheduledScout } from "../scout/credit";
import {
  type Copy,
  type ReviewEntry,
  type ReviewProblem,
  scheduledTeam,
  slotOf,
} from "../scout/review";
import { type ScheduledMatch, stationOf } from "../scout/schedule";
import { successLabels } from "../team/fuel";

const stations = ["R1", "R2", "R3", "B1", "B2", "B3"] as const;

export const stationName = (station: string) =>
  `${station.startsWith("R") ? "Red" : "Blue"} ${station.slice(1)}`;

export type Confidence = "clear" | "probably" | "unsure";
export type SameRobot = "same" | "different" | "unsure";
export type Action = "move" | "rescout" | "aside";

export interface Reason {
  kind: "for" | "against" | "note";
  text: string;
}

export interface Home {
  matchKey: string;
  station: string;
  teamNumber: number | null;
  free: boolean;
}

export interface Scored {
  copy: Copy;
  score: number;
  reasons: Reason[];
  home: Home | null;
}

export interface Other extends Scored {
  robot: SameRobot;
  action: Action;
  asked: { uid: string; name: string } | null;
  worth: { yes: boolean; text: string } | null;
}

export interface Suggestion {
  confidence: Confidence;
  best: Scored;
  others: Other[];
}

export interface Context {
  config: ScoutConfig;
  schedule: ScheduledMatch[];
  counted: ReviewEntry[];
  shifts: ScoutShifts | null;
  official: AllianceFuel[];
  myTeam: number;
  picked: ReadonlySet<number>;
}

export function scoutClimb(config: ScoutConfig, values: Values): number | null {
  let level: number | null = null;
  for (const section of config.sections) {
    if (/auto/i.test(section.name)) continue;
    for (const field of section.fields) {
      const named = /\b(?:L|Level ?)([1-3])\b/i.exec(field.title);
      if (field.type !== "select" || !named || !/climb/i.test(field.title)) {
        continue;
      }
      const stored = values[field.code];
      if (stored === undefined || stored === null || stored === "") continue;
      const climbed = successLabels.has(labelForStored(field, stored));
      level = Math.max(level ?? 0, climbed ? Number(named[1]) : 0);
    }
  }
  return level;
}

const isNoShow = (config: ScoutConfig, values: Values) =>
  allFields(config).some(
    (f) =>
      f.type === "select" &&
      isNoShowAnswer(f, values) &&
      !isContradictedNoShow(f, values, config),
  );

const count = (entry: ReviewEntry) =>
  countOf({ ...entry, rawValues: entry.fieldValues });

function officialAt(
  official: AllianceFuel[],
  matchKey: string,
  station: string,
): AllianceFuel | undefined {
  const side = station.startsWith("R") ? "red" : "blue";
  return official.find(
    (a) =>
      a.alliance === side &&
      a.matchKey.toLowerCase() === matchKey.toLowerCase(),
  );
}

const officialClimb = (
  official: AllianceFuel[],
  matchKey: string,
  station: string,
): number | null =>
  officialAt(official, matchKey, station)?.robotClimbs?.[
    Number(station[1]) - 1
  ] ?? null;

const at = (counted: ReviewEntry[], matchKey: string, station: string) => {
  const slot = `${matchKey.toLowerCase()}|${station}`;
  return counted.filter((e) => slotOf(e) === slot);
};

function shiftStation(
  shifts: ScoutShifts,
  entry: ReviewEntry,
  match: number,
  here: string,
): string | null {
  const name = entry.scoutName.trim().toLowerCase();
  const isScout = (station: string) => {
    const on = scheduledScout(shifts, station, match);
    return (
      on !== null &&
      ((on.uid !== "" && on.uid === entry.scouterUid) ||
        (name !== "" && on.name.toLowerCase() === name))
    );
  };
  return isScout(here) ? here : (stations.find(isScout) ?? null);
}

function savedDuringNext(
  problem: ReviewProblem,
  entry: ReviewEntry,
  context: Context,
): ScheduledMatch | null {
  const number = qualNumber(problem.matchKey);
  if (number === null) return null;
  const next = context.schedule.find(
    (m) => m.compLevel === "qm" && m.matchNumber === number + 1,
  );
  if (!next?.actualTime) return null;
  const after =
    Date.parse(entry.createdAt || entry.updatedAt) / 1000 - next.actualTime;
  if (!(after > 150 && after < 900)) return null;
  return at(context.counted, next.key, problem.station).length === 0
    ? next
    : null;
}

function homeAt(context: Context, matchKey: string, station: string): Home {
  return {
    matchKey,
    station,
    teamNumber: scheduledTeam(context.schedule, matchKey, station),
    free: at(context.counted, matchKey, station).length === 0,
  };
}

function score(copy: Copy, problem: ReviewProblem, context: Context): Scored {
  const { entry } = copy;
  const { station, matchKey, expectedTeam } = problem;
  const reasons: Reason[] = [];
  let total = 0;
  let home: Home | null = null;
  const add = (points: number, text: string) => {
    total += points;
    reasons.push({ kind: points > 0 ? "for" : "against", text });
  };

  if (copy.wrongTeam) {
    add(
      -3,
      `Saved as team ${entry.teamNumber}, but the schedule has ${expectedTeam} here`,
    );
  }

  const match = qualNumber(matchKey);
  const name = entry.scoutName || "This scout";
  if (context.shifts && match !== null && station !== "") {
    const on = shiftStation(context.shifts, entry, match, station);
    if (on === station) {
      add(2, `${name} was on shift at ${stationName(station)}`);
    } else if (on !== null) {
      add(-2, `${name} was on shift at ${stationName(on)}, not here`);
      home = homeAt(context, matchKey, on);
    }
  }

  if (home === null && station !== "") {
    const next = savedDuringNext(problem, entry, context);
    if (next) {
      const label = matchLabel(next.key);
      add(
        -1,
        `Saved after ${label} had started, and nobody scouted ${label} ${stationName(station)}`,
      );
      home = homeAt(context, next.key, station);
    }
  }

  const official =
    station && officialClimb(context.official, matchKey, station);
  const scouted = scoutClimb(context.config, entry.fieldValues);
  if (typeof official === "number" && scouted !== null) {
    if (official === scouted) add(1, "Its climb matches the official result");
    else add(-2, "Its climb differs from the official result");
  }

  return { copy, score: total, reasons, home };
}

function weighFuel(
  pair: [Scored, Scored],
  problem: ReviewProblem,
  context: Context,
) {
  const { station, matchKey } = problem;
  if (station === "") return;
  const official = officialAt(context.official, matchKey, station);
  if (!official) return;
  let mates = 0;
  for (const mate of stations) {
    if (mate === station || mate[0] !== station[0]) continue;
    const counts = at(context.counted, matchKey, mate).flatMap((e) => {
      const n = count(e);
      return n === null ? [] : [n];
    });
    if (counts.length === 0) return;
    mates += counts.reduce((a, b) => a + b, 0) / counts.length;
  }
  const [a, b] = pair.map((s) => {
    const n = count(s.copy.entry);
    return n === null ? null : Math.abs(mates + n - official.count);
  });
  if (typeof a !== "number" || typeof b !== "number") return;
  if (Math.abs(a - b) < Math.max(8, official.count * 0.1)) return;
  const closer = pair[a < b ? 0 : 1];
  closer.score += 1;
  closer.reasons.push({
    kind: "for",
    text: `Its ${season.pieceName} count fits the official alliance total better`,
  });
}

export function sameRobot(
  kept: ReviewEntry,
  other: ReviewEntry,
  home: Home | null,
  problem: ReviewProblem,
  context: Context,
): SameRobot {
  const { config, official } = context;
  const climb = scoutClimb(config, other.fieldValues);
  if (home && problem.station !== "" && climb !== null) {
    const here = officialClimb(official, problem.matchKey, problem.station);
    const there = officialClimb(official, home.matchKey, home.station);
    if (here !== null && there !== null && here !== there) {
      if (climb === there) return "different";
      if (climb === here) return "same";
    }
  }
  const absent = isNoShow(config, kept.fieldValues);
  if (absent !== isNoShow(config, other.fieldValues)) return "different";
  if (absent) return "unsure";

  const votes: boolean[] = [];
  const a = count(kept);
  const b = count(other);
  if (a !== null && b !== null) {
    votes.push(Math.abs(a - b) <= Math.max(3, Math.max(a, b) * 0.25));
  }
  const keptClimb = scoutClimb(config, kept.fieldValues);
  if (keptClimb !== null && climb !== null) votes.push(keptClimb === climb);
  const [autoA, autoB] = [kept, other].map(
    (e) => e.fieldValues[season.scoutCodes[0]],
  );
  if (autoA !== undefined && autoB !== undefined) {
    votes.push(Number(autoA) === Number(autoB));
  }
  const agreed = votes.filter(Boolean).length;
  if (votes.length === 0) return "unsure";
  if (agreed === votes.length) {
    return (a ?? 0) + (b ?? 0) >= 10 ? "same" : "unsure";
  }
  return agreed * 2 <= votes.length ? "different" : "unsure";
}

export function worthRescout(
  team: number,
  matchKey: string,
  context: Context,
): { yes: boolean; text: string } {
  const scouted = new Set(
    context.counted.flatMap((e) =>
      e.teamNumber === team &&
      e.tbaMatchKey &&
      e.tbaMatchKey.toLowerCase() !== matchKey.toLowerCase()
        ? [e.tbaMatchKey.toLowerCase()]
        : [],
    ),
  ).size;
  const meet =
    team !== context.myTeam &&
    context.schedule.some((m) => {
      const teams = [...m.red, ...m.blue];
      return (
        !m.actualTime &&
        (m.redScore ?? -1) < 0 &&
        teams.includes(team) &&
        teams.includes(context.myTeam)
      );
    });
  const listed = context.picked.has(team);
  const yes = scouted < 6 || meet || listed;
  const facts = [
    `${scouted} other ${scouted === 1 ? "match" : "matches"} scouted`,
    ...(meet ? ["we still play with or against it"] : []),
    ...(listed ? ["on the pick list"] : []),
  ];
  return {
    yes,
    text: `${yes ? "Worth a rescout" : "A rescout can wait"}. Team ${team}: ${facts.join(", ")}.`,
  };
}

export function suggest(
  problem: ReviewProblem,
  context: Context,
): Suggestion | null {
  const scored = problem.copies.map((c) => score(c, problem, context));
  const [first, second] = scored;
  if (!first || !second) return null;
  if (scored.length === 2) weighFuel([first, second], problem, context);
  const [best, ...rest] = [...scored].sort((a, b) => b.score - a.score);
  if (!best) return null;
  const gap = best.score - (rest[0]?.score ?? 0);
  const confidence = gap >= 3 ? "clear" : gap >= 1 ? "probably" : "unsure";

  const others = rest.map((other): Other => {
    let { home } = other;
    const reasons = [...other.reasons];
    if (!home) {
      const empty = stations.filter(
        (s) => at(context.counted, problem.matchKey, s).length === 0,
      );
      const [only] = empty;
      if (only && empty.length === 1) {
        home = homeAt(context, problem.matchKey, only);
        reasons.push({
          kind: "note",
          text: `A guess: ${stationName(only)} is the only robot nobody scouted in ${problem.matchLabel}`,
        });
      }
    }
    const robot = sameRobot(
      best.copy.entry,
      other.copy.entry,
      home,
      problem,
      context,
    );
    if (robot !== "unsure") {
      reasons.push({
        kind: "note",
        text:
          robot === "same"
            ? "Looks like the same robot as the other copy"
            : "Looks like a different robot from the other copy",
      });
    }
    const usable = home?.free === true && home.teamNumber !== null;
    const action: Action =
      usable && robot === "different"
        ? "move"
        : usable && robot === "same"
          ? "rescout"
          : "aside";
    const match = home ? qualNumber(home.matchKey) : null;
    const asked =
      home && context.shifts && match !== null
        ? scheduledScout(context.shifts, home.station, match)
        : null;
    return {
      ...other,
      reasons,
      home,
      robot,
      action,
      asked,
      worth:
        usable && home?.teamNumber
          ? worthRescout(home.teamNumber, home.matchKey, context)
          : null,
    };
  });
  return { confidence, best, others };
}

export const placeName = (home: Home) =>
  `${matchLabel(home.matchKey)} ${stationName(home.station)}`;

export const stationOfEntry = (entry: ReviewEntry) =>
  normalizeStation(stationOf(entry.fieldValues)) ?? "";
