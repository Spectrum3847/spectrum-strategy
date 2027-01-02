import type { EventEntry, PitEntry, PrescoutEntry } from "../data/parse";
import { allFields, labelForStored, type ScoutConfig } from "../scout/config";
import { commentsFor, type TeamComment } from "../team/format";
import { anyClimb, climbField, fuelStats } from "../team/fuel";
import {
  breakdownKeys,
  computeStats,
  entryMatchKey,
  groupByMatch,
  type MatchGroup,
  noShowKeys,
  outcomes,
  phaseStats,
  type RateRow,
} from "../team/stats";
import { buildSummary, type CommentSummary } from "../team/summary";
import {
  type LevelTally,
  type Plan,
  type Profile,
  profileOf,
  recommendPlans,
  rolesLine,
} from "./recommend";

export type Side = "red" | "blue";

export interface Tally {
  made: number;
  tries: number;
}

export interface RobotRow {
  team: number;
  side: Side;
  nickname: string;
  matches: number;
  robotType: string;
  driveCoach: string;
  driveCoachRole: string;
  usualStart: string;
  endgame: Tally & { usual: string };
  autoClimbTally: Tally;
  cards: number;
  breakdowns: number;
  noShows: number;
  prescout: {
    matches: number;
    auto: number | null;
    teleop: number | null;
  } | null;
  auto: number | null;
  teleop: number | null;
  climb: string;
  autoClimb: boolean;
  maxAuto: number | null;
  maxTeleop: number | null;
  iqmFuel: number | null;
  thisMatch: number | null;
  epa: number | null;
  comment: TeamComment | null;
  profile: Profile;
  roles: string;
  summary: CommentSummary;
}

const driveTrainCode = "drivetrainType";
const trenchFitCode = "trenchFit";
const launcherCode = "launcherType";
const driveCoachCode = "driveCoachName";
const driveCoachRoleCode = "driveCoachRole";
export const autoClimbCode = "auLow";
const cardTitle = /\bcards?\b/i;

export const isCardTitle = (title: string) => cardTitle.test(title);

export function robotType(entry: PitEntry | null, pitConfig: ScoutConfig) {
  if (!entry) return "";
  const values = entry.fieldValues;
  const field = allFields(pitConfig).find((f) => f.code === driveTrainCode);
  const raw = values[driveTrainCode];
  const driveTrain =
    raw === undefined || raw === null
      ? ""
      : field
        ? labelForStored(field, raw)
        : String(raw).trim();
  const fit = values[trenchFitCode];
  const trench =
    fit === undefined || fit === null
      ? ""
      : fit === true || String(fit).toLowerCase() === "true"
        ? "trench"
        : "bump";
  const launcher = String(values[launcherCode] ?? "").trim();
  return [driveTrain, trench, launcher].filter((p) => p !== "").join(" · ");
}

function coachRole(entry: PitEntry | null, pitConfig: ScoutConfig): string {
  const raw = entry?.fieldValues[driveCoachRoleCode];
  if (raw === undefined || raw === null || String(raw).trim() === "") return "";
  const field = allFields(pitConfig).find((f) => f.code === driveCoachRoleCode);
  return field ? labelForStored(field, raw) : String(raw).trim();
}

export function climbLabel(rates: RateRow[]): string {
  let best = 0;
  for (const rate of rates) {
    const level = /\bL(\d)\b/i.exec(rate.label);
    if (level && rate.successes > 0) best = Math.max(best, Number(level[1]));
  }
  return best > 0 ? `L${best}` : "";
}

export interface RobotInput {
  config: ScoutConfig;
  pitConfig: ScoutConfig;
  matchKey: string;
  red: number[];
  blue: number[];
  entries: EventEntry[];
  pit: PitEntry[];
  nicknames: Map<number, string>;
  epa: Record<number, number> | null;
  prescout?: { config: ScoutConfig; entries: PrescoutEntry[] };
}

const newest = (a: PitEntry, b: PitEntry) =>
  b.updatedAt.localeCompare(a.updatedAt);

export function usualStartOf(starts: Map<string, number>): string {
  let top = "";
  let most = 0;
  for (const [spot, count] of [...starts].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    if (count > most) {
      top = spot;
      most = count;
    }
  }
  return top;
}

export function endgameOf(climbs: LevelTally[]): RobotRow["endgame"] {
  let made = 0;
  let tries = 0;
  let usual = "";
  let most = 0;
  for (const c of [...climbs].sort((a, b) => a.level - b.level)) {
    made += c.made;
    tries += c.tries;
    if (c.made > 0 && c.made >= most) {
      usual = c.label;
      most = c.made;
    }
  }
  return { made, tries, usual };
}

const tally = (found: ReturnType<typeof outcomes>): Tally => {
  const made = found?.filter((o) => o.outcome === "positive").length ?? 0;
  const failed = found?.filter((o) => o.outcome === "failed").length ?? 0;
  return { made, tries: made + failed };
};

function cardMatches(config: ScoutConfig, groups: MatchGroup[]): number {
  const keys = new Set<string>();
  for (const field of allFields(config)) {
    if (!isCardTitle(field.title)) continue;
    for (const o of outcomes(field, groups) ?? []) {
      if (o.outcome === "positive") keys.add(o.key);
    }
  }
  return keys.size;
}

function prescoutOf(
  input: RobotInput["prescout"],
  team: number,
): RobotRow["prescout"] {
  if (!input) return null;
  const mine = input.entries.filter((e) => e.teamNumber === team);
  if (mine.length === 0) return null;
  const phases = phaseStats(
    input.config,
    mine.map((e) => ({ id: e.id, matchKey: e.id, fieldValues: e.fieldValues })),
  );
  return {
    matches: mine.length,
    auto: phases.auto?.iqm ?? null,
    teleop: phases.teleop?.iqm ?? null,
  };
}

export function buildRobots(input: RobotInput): RobotRow[] {
  const key = input.matchKey.toLowerCase();
  const roster = [
    ...input.red.map((team) => ({ team, side: "red" as const })),
    ...input.blue.map((team) => ({ team, side: "blue" as const })),
  ];
  const wanted = new Set(roster.map((r) => r.team));
  const byTeam = new Map<number, EventEntry[]>();
  for (const entry of input.entries) {
    if (!wanted.has(entry.teamNumber)) continue;
    byTeam.set(entry.teamNumber, [
      ...(byTeam.get(entry.teamNumber) ?? []),
      entry,
    ]);
  }
  return roster.map(({ team, side }) => {
    const mine = byTeam.get(team) ?? [];
    const inputs = mine.map((e) => ({
      id: e.id,
      matchKey: entryMatchKey(e),
      fieldValues: e.fieldValues,
    }));
    const groups = groupByMatch(inputs);
    const autoClimbField = climbField(input.config, autoClimbCode);
    const stats = computeStats(input.config, inputs);
    const phases = phaseStats(input.config, inputs);
    const fuel = fuelStats(mine);
    const profile = profileOf({
      config: input.config,
      team,
      entries: mine,
      inputs,
      stats,
      teleop: phases.teleop,
    });
    const pitEntry =
      input.pit.filter((e) => e.teamNumber === team).sort(newest)[0] ?? null;
    return {
      team,
      side,
      nickname: input.nicknames.get(team) ?? "",
      matches: stats.matches,
      robotType: robotType(pitEntry, input.pitConfig),
      driveCoach: String(pitEntry?.fieldValues[driveCoachCode] ?? "").trim(),
      driveCoachRole: coachRole(pitEntry, input.pitConfig),
      usualStart: usualStartOf(profile.starts),
      endgame: endgameOf(profile.climbs),
      autoClimbTally: autoClimbField
        ? tally(outcomes(autoClimbField, groups))
        : { made: 0, tries: 0 },
      cards: cardMatches(input.config, groups),
      breakdowns: breakdownKeys(input.config, groups).size,
      noShows: noShowKeys(input.config, groups).size,
      prescout: prescoutOf(input.prescout, team),
      auto: phases.auto?.iqm ?? null,
      teleop: phases.teleop?.iqm ?? null,
      climb: climbLabel(stats.rates),
      autoClimb: anyClimb(mine, autoClimbField),
      maxAuto: fuel.auto?.max ?? null,
      maxTeleop: fuel.teleop?.max ?? null,
      iqmFuel: fuel.teleop?.iqm ?? null,
      thisMatch: stats.series.find((p) => p.key === key)?.value ?? null,
      epa: input.epa?.[team] ?? null,
      comment: commentsFor(input.config, mine)[0] ?? null,
      profile,
      roles: rolesLine(profile),
      summary: buildSummary(input.config, groups, stats),
    };
  });
}

export function plansFor(
  config: ScoutConfig,
  rows: RobotRow[],
): Map<number, Plan> {
  return recommendPlans(
    config,
    (["red", "blue"] as const).map((side) =>
      rows.filter((r) => r.side === side).map((r) => r.profile),
    ),
  );
}

const onSide = (rows: RobotRow[], side: Side) =>
  rows.filter((r) => r.side === side);

export function epaTotal(rows: RobotRow[], side: Side): number | null {
  const known = onSide(rows, side).flatMap((r) =>
    r.epa === null ? [] : [r.epa],
  );
  return known.length === 0 ? null : known.reduce((a, b) => a + b, 0);
}

export function scoutedTotal(
  rows: RobotRow[],
  side: Side,
  k = 1,
): number | null {
  if (!rows.some((r) => r.matches > 0)) return null;
  return onSide(rows, side).reduce(
    (sum, r) => sum + ((r.auto ?? 0) + (r.teleop ?? 0)) * k,
    0,
  );
}

export interface ScoutedSide {
  total: number;
  robots: number;
  of: number;
}

export function scoutedInMatch(rows: RobotRow[], side: Side): ScoutedSide {
  const robots = onSide(rows, side);
  const seen = robots.flatMap((r) =>
    r.thisMatch === null ? [] : [r.thisMatch],
  );
  return {
    total: seen.reduce((a, b) => a + b, 0),
    robots: seen.length,
    of: robots.length,
  };
}
