import { matchOrder } from "../data/matchKey";
import type { EventEntry } from "../data/parse";
import type { EventMatch } from "../data/tbaEvent";
import type { ScoutConfig } from "../scout/config";
import {
  breakdownKeys,
  computeStats,
  entryMatchKey,
  groupByMatch,
  type StatInput,
} from "../team/stats";
import type { NearedRecord, NearRecord, TeamData } from "./data";

export interface Effect {
  got: number;
  usual: number;
  diff: number;
}

export const minUsualMatches = 3;

export type ScoutedInputs = Map<number, StatInput[]>;

export function inputsByTeam(entries: EventEntry[]): ScoutedInputs {
  const out: ScoutedInputs = new Map();
  for (const e of entries) {
    const input = {
      id: e.id,
      matchKey: entryMatchKey(e),
      fieldValues: e.fieldValues,
    };
    const list = out.get(e.teamNumber);
    if (list) list.push(input);
    else out.set(e.teamNumber, [input]);
  }
  return out;
}

export interface Scouting {
  config: ScoutConfig;
  eventKey: string;
  matches: EventMatch[];
  inputs: ScoutedInputs;
}

const opponents = (m: EventMatch, team: number): number[] | null =>
  m.red.includes(team) ? m.blue : m.blue.includes(team) ? m.red : null;

export function effectOn(
  s: Scouting,
  target: number,
  matchId: string,
  other: number,
): Effect | null {
  const key = `${s.eventKey}_${matchId}`.toLowerCase();
  const match = s.matches.find((m) => m.key.toLowerCase() === key);
  if (!match || !opponents(match, target)?.includes(other)) return null;
  const all = s.inputs.get(target) ?? [];
  const here = all.filter((i) => i.matchKey === key);
  if (here.length === 0) return null;
  if (breakdownKeys(s.config, groupByMatch(here)).has(key)) return null;
  const got = computeStats(s.config, here).series[0]?.value;
  const others = all.filter((i) => i.matchKey !== key);
  const broken = breakdownKeys(s.config, groupByMatch(others));
  const usual = computeStats(
    s.config,
    others.filter((i) => !broken.has(i.matchKey)),
  ).total;
  if (got === undefined || !usual || usual.typicalN < minUsualMatches) {
    return null;
  }
  return { got, usual: usual.typical, diff: got - usual.typical };
}

export function meanDiff(
  effects: (Effect | null)[],
): { diff: number; n: number } | null {
  const found = effects.flatMap((e) => e ?? []);
  return found.length === 0
    ? null
    : {
        diff: found.reduce((sum, e) => sum + e.diff, 0) / found.length,
        n: found.length,
      };
}

const inPlayOrder = <T extends { match: string }>(records: T[]): T[] =>
  [...records].sort(
    (a, b) => matchOrder(`_${a.match}`) - matchOrder(`_${b.match}`),
  );

export interface NearLine {
  record: NearRecord;
  effect: Effect | null;
}

export function nearLines(
  s: Scouting,
  team: TeamData,
  self: number,
): NearLine[] {
  return inPlayOrder(team.nearOpp).map((record) => ({
    record,
    effect: effectOn(s, record.target, record.match, self),
  }));
}

export interface NearedLine {
  record: NearedRecord;
  effect: Effect | null;
}

export function nearedLines(
  s: Scouting,
  team: TeamData,
  self: number,
): NearedLine[] {
  return inPlayOrder(team.nearedBy).map((record) => ({
    record,
    effect:
      record.by
        .map((other) => effectOn(s, self, record.match, other))
        .find((e) => e !== null) ?? null,
  }));
}

export function mostOften(
  records: NearedRecord[],
  top = 4,
): [number, number][] {
  const counts = new Map<number, number>();
  for (const r of records) {
    for (const t of r.by) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, top);
}
