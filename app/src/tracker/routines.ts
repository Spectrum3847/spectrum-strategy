import { matchLabel } from "../data/matchKey";
import type { Routine, Run, Side, TeamData, TrackerData } from "./data";

export interface Choice {
  routine: string;
  side: Side;
}

export const teamData = (data: TrackerData, team: number): TeamData | null =>
  data.teams.get(team) ?? null;

export const routinesOf = (data: TrackerData, team: number): Routine[] =>
  teamData(data, team)?.routines ?? [];

export const seenOnce = (r: Routine) => r.runs === 1;

export function routineName(name: string): string {
  const once = /^one-off\s+(\S+)$/i.exec(name.trim());
  return once?.[1]
    ? `One-off (${matchLabel(`_${once[1].toLowerCase()}`)})`
    : `Routine ${name}`;
}

export function runFor(
  routine: Routine | undefined,
  side: Side | "",
): Run | null {
  const runs = (routine?.list ?? []).filter(
    (r) => side === "" || r.side === side,
  );
  return runs.find((r) => r.outcome === "completed") ?? runs[0] ?? null;
}

export const routineNamed = (
  data: TrackerData,
  team: number,
  name: string,
): Routine | undefined => routinesOf(data, team).find((r) => r.name === name);

export const runOf = (data: TrackerData, team: number, c: Choice): Run | null =>
  runFor(routineNamed(data, team, c.routine), c.side);

export function optionsOf(data: TrackerData, team: number): Choice[] {
  return routinesOf(data, team)
    .slice()
    .sort((a, b) => b.runs - a.runs)
    .flatMap((r) => {
      const order = [r.list[0]?.side, ...r.sides].filter(
        (s, i, all): s is Side =>
          s !== undefined && s !== "" && all.indexOf(s) === i,
      );
      return order.map((side) => ({ routine: r.name, side }));
    });
}

export const sameChoice = (
  a: Choice | null | undefined,
  b: Choice | null | undefined,
) => a?.routine === b?.routine && a?.side === b?.side;
