import type { Path, Run, TrackerData } from "./data";
import type { Alliance } from "./frame";
import { type Choice, optionsOf, routineNamed, runOf } from "./routines";

export interface Robot {
  team: number;
  alliance: Alliance;
  choice: Choice | null;
  run: Run | null;
  path: Path | null;
}

export interface MatchTeams {
  red: number[];
  blue: number[];
}

export type Picks = Record<number, Choice>;

export const robotOf = (
  data: TrackerData,
  team: number,
  alliance: Alliance,
  choice: Choice | null,
): Robot => {
  const run = choice ? runOf(data, team, choice) : null;
  return {
    team,
    alliance,
    choice: run ? choice : null,
    run,
    path: run?.path ?? null,
  };
};

function preferred(data: TrackerData, team: number): Choice[] {
  const all = optionsOf(data, team);
  const repeated = all.filter(
    (c) => (routineNamed(data, team, c.routine)?.runs ?? 0) > 1,
  );
  return repeated.length > 0 ? repeated : all;
}

function allianceRobots(
  data: TrackerData,
  teams: number[],
  alliance: Alliance,
  picks: Picks,
): Robot[] {
  const used = new Set<string>();
  const robots = new Map<number, Robot>();
  const take = (team: number, choice: Choice | null) => {
    const robot = robotOf(data, team, alliance, choice);
    if (robot.run?.startZone) used.add(robot.run.startZone);
    robots.set(team, robot);
  };
  const handPicked = (team: number) => {
    const pick = picks[team];
    return pick && runOf(data, team, pick) ? pick : null;
  };
  for (const team of teams) {
    const pick = handPicked(team);
    if (pick) take(team, pick);
  }
  const rest = teams
    .filter((t) => !robots.has(t))
    .map((team) => ({ team, options: preferred(data, team) }))
    .sort((a, b) => a.options.length - b.options.length);
  for (const { team, options } of rest) {
    const free = options.find((c) => {
      const zone = runOf(data, team, c)?.startZone;
      return !zone || !used.has(zone);
    });
    take(team, free ?? options[0] ?? null);
  }
  return teams.map((t) => robots.get(t) as Robot);
}

export function matchRobots(
  data: TrackerData,
  match: MatchTeams,
  picks: Picks = {},
): Robot[] {
  return [
    ...allianceRobots(data, match.red, "red", picks),
    ...allianceRobots(data, match.blue, "blue", picks),
  ];
}

export function sideOf(
  match: MatchTeams,
  team: number | null,
): Alliance | null {
  if (team === null) return null;
  return match.red.includes(team)
    ? "red"
    : match.blue.includes(team)
      ? "blue"
      : null;
}
