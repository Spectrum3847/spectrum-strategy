import { defends } from "./defense";
import type { TeamFacts } from "./facts";
import { slotValue, stepOf, weightsFor } from "./value";

export type PickNumber = 1 | 2 | 3;

export const pickNumber = (robots: number): PickNumber =>
  robots <= 1 ? 1 : robots === 2 ? 2 : 3;

export const valueSlot = (pick: PickNumber) =>
  pick === 1 ? ("first" as const) : ("second" as const);

export function slotNote(
  pick: PickNumber,
  season: number | null,
  secondPick: number | null,
): string {
  if (pick === 1) {
    return "First pick: its value (auto, teleop and part of the endgame) comes first, then breakdowns in its last 3 matches. Ignore qualification rank.";
  }
  if (pick === 2) {
    return `Second pick: start from the best 2nd-pick value left. ${weightsFor(season).note} Choose for the job it will play. If that job is defense, take a clean defender.`;
  }
  return `Third pick: it usually replaces ${secondPick === null ? "the second pick" : `team ${secondPick}`}. Take the same job at its level or better. Its own rating matters little.`;
}

const deepTeams = 65;
const shallowTeams = 40;

export interface Depth {
  level: "deep" | "middle" | "shallow";
  text: string;
}

export function depthOf(teams: number, rounds: number): Depth {
  if (teams >= deepTeams || rounds === 3) {
    return {
      level: "deep",
      text: "Deep event: a second pick's value matters little here. Use it for the shortlist, then choose on the job scouts saw.",
    };
  }
  if (teams <= shallowTeams) {
    return {
      level: "shallow",
      text: "Small event: a second pick's value matters a lot here. Take the best value left unless scouts saw a reason not to.",
    };
  }
  return {
    level: "middle",
    text: "Mid-size event: a second pick's value matters some. Pass the best value left only for a reason scouts saw.",
  };
}

const passedSteps = 0.25;

export interface Passed {
  team: number;
  steps: number;
}

export function passed(
  listed: number[],
  facts: Map<number, TeamFacts>,
  pick: PickNumber,
  season: number | null,
): Passed | null {
  const slot = valueSlot(pick);
  const valued = listed.flatMap((team) => {
    const value = slotValue(facts.get(team), slot, season);
    return value === null ? [] : [{ team, value }];
  });
  const next = listed[0];
  const nextValue =
    next === undefined ? null : slotValue(facts.get(next), slot, season);
  const best = valued.reduce<(typeof valued)[number] | null>(
    (top, x) => (top === null || x.value > top.value ? x : top),
    null,
  );
  if (!best || nextValue === null || best.team === next) return null;
  const steps = (best.value - nextValue) / stepOf(facts, slot, season);
  return steps >= passedSteps ? { team: best.team, steps } : null;
}

const job = (f: TeamFacts | undefined) => (defends(f) ? "defense" : "scoring");

export function standIns(
  second: number,
  candidates: number[],
  facts: Map<number, TeamFacts>,
  season: number | null,
): number[] {
  const wanted = facts.get(second);
  const target = slotValue(wanted, "second", season);
  if (!wanted || target === null) return candidates;
  const key = (team: number) => {
    const f = facts.get(team);
    const value = slotValue(f, "second", season);
    if (value === null) return 1e9;
    const gap = value >= target ? (value - target) * 0.5 : (target - value) * 2;
    return (job(f) === job(wanted) ? 0 : 1e6) + gap;
  };
  return [...candidates].sort((a, b) => key(a) - key(b));
}
