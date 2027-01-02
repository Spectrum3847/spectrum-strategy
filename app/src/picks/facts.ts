import { matchLabel } from "../data/matchKey";
import { findNoShows, type NoShowReason } from "../data/noShows";
import type { EventEntry, PitEntry } from "../data/parse";
import type { EventMatch, TeamRanking } from "../data/tbaEvent";
import type { SeasonStart } from "../match/outside";
import { season } from "../match/recommend";
import { autoClimbCode, robotType } from "../match/robots";
import { type TeamPhoto, teamPhotoList } from "../photos/views";
import { allFields, labelForStored, type ScoutConfig } from "../scout/config";
import { formatStat } from "../team/format";
import { climbField, fuelStats } from "../team/fuel";
import { tied } from "../team/spread";
import {
  computeStats,
  entryMatchKey,
  groupByMatch,
  mean,
  noShowKeys,
  numberOf,
  outcomes,
  phaseStats,
} from "../team/stats";
import { buildSummary, type CommentSummary } from "../team/summary";
import { type Incidents, incidentsByTeam } from "./incidents";

export interface TeamFacts {
  mean: number | null;
  fuel?: number | null;
  typical: number | null;
  se: number | null;
  n: number;
  rank: number | null;
  epa: number | null;
  robotType: string;
  photos: TeamPhoto[];
  incidents: Incidents | null;
  auto?: number | null;
  l3?: { attempts: number; successes: number };
  defender?: boolean;
  played?: number;
  matches?: number;
  autoIqm?: number | null;
  climb?: number | null;
  cv?: number | null;
  defenseShare?: number;
  fouls?: number | null;
  defenseFouls?: number | null;
  points?: { auto: number; teleop: number; endgame: number } | null;
  lostWithUs?: string[];
  seasonStart?: SeasonStart | null;
  earlierEvents?: string[] | null;
  drivetrain?: string;
  trench?: boolean | null;
  summary?: CommentSummary;
}

export interface FactsInput {
  config: ScoutConfig;
  pitConfig: ScoutConfig;
  entries: EventEntry[];
  pit: PitEntry[];
  rankings: TeamRanking[];
  epa: Record<number, number> | null;
  season?: Record<number, SeasonStart> | null;
  matches?: EventMatch[];
  us?: number | null;
  noPoints?: boolean;
  noShowReasons?: readonly NoShowReason[];
}

const drivetrainCode = "drivetrainType";
const trenchCode = "trenchFit";
const climbLevels = [
  ["eLow", 1],
  ["eMiddle", 2],
  ["eHigh", 3],
] as const;
const minSpreadMatches = 3;

function pitAnswers(entry: PitEntry | undefined, pitConfig: ScoutConfig) {
  const field = allFields(pitConfig).find((f) => f.code === drivetrainCode);
  const raw = entry?.fieldValues[drivetrainCode];
  const fit = entry?.fieldValues[trenchCode];
  return {
    drivetrain:
      raw === undefined || raw === null || raw === ""
        ? ""
        : field
          ? labelForStored(field, raw)
          : String(raw).trim(),
    trench:
      fit === undefined || fit === null || fit === ""
        ? null
        : fit === true || String(fit).toLowerCase() === "true",
  };
}

const newest = (a: PitEntry, b: PitEntry) =>
  b.updatedAt.localeCompare(a.updatedAt);

export function lostWithUs(
  matches: EventMatch[],
  us: number,
  team: number,
): string[] {
  return matches
    .filter((m) => {
      if (m.level !== "qm" || m.winner === null) return false;
      const side = m.red.includes(us)
        ? "red"
        : m.blue.includes(us)
          ? "blue"
          : null;
      return side !== null && m[side].includes(team) && m.winner !== side;
    })
    .map((m) => matchLabel(m.key));
}

export function buildFacts(input: FactsInput): Map<number, TeamFacts> {
  const byTeam = new Map<number, EventEntry[]>();
  for (const entry of input.entries) {
    byTeam.set(entry.teamNumber, [
      ...(byTeam.get(entry.teamNumber) ?? []),
      entry,
    ]);
  }
  const pitAll = new Map<number, PitEntry[]>();
  for (const entry of [...input.pit].sort(newest)) {
    pitAll.set(entry.teamNumber, [
      ...(pitAll.get(entry.teamNumber) ?? []),
      entry,
    ]);
  }
  const rank = new Map(input.rankings.map((r) => [r.team, r.rank]));
  const incidents = incidentsByTeam(
    input.entries,
    findNoShows(input.config, input.entries, input.noShowReasons ?? [], ""),
  );

  const out = new Map<number, TeamFacts>();
  const teams = new Set([
    ...byTeam.keys(),
    ...pitAll.keys(),
    ...rank.keys(),
    ...Object.keys(input.epa ?? {}).map(Number),
  ]);
  for (const team of teams) {
    const inputs = (byTeam.get(team) ?? []).map((e) => ({
      id: e.id,
      matchKey: entryMatchKey(e),
      fieldValues: e.fieldValues,
    }));
    const stats = computeStats(input.config, inputs);
    const groups = groupByMatch(inputs);
    const { auto: autoFuel, teleop: teleopFuel } = fuelStats(
      byTeam.get(team) ?? [],
    );
    const fields = allFields(input.config);
    const climb = fields.find((f) => f.code === "eHigh");
    const climbs = climb ? (outcomes(climb, groups) ?? []) : [];
    const defense = fields.filter((f) => /defen[cs]e/i.test(f.title));
    const defended = new Set(
      defense.flatMap((f) =>
        (outcomes(f, groups) ?? [])
          .filter((o) => o.outcome === "positive")
          .map((o) => o.key),
      ),
    );
    const best = new Map<string, number>();
    for (const [code, level] of climbLevels) {
      const field = fields.find((f) => f.code === code);
      if (!field) continue;
      for (const o of outcomes(field, groups) ?? []) {
        if (o.outcome === "positive") {
          best.set(o.key, Math.max(best.get(o.key) ?? 0, level));
        }
      }
    }
    const phases = phaseStats(input.config, inputs);
    const auto = phases.auto;
    const total = stats.total;
    const climbMean =
      groups.length === 0
        ? null
        : [...best.values()].reduce((a, b) => a + b, 0) / groups.length;
    const autoClimb = climbField(input.config, autoClimbCode);
    const autoClimbed = autoClimb
      ? (outcomes(autoClimb, groups) ?? []).filter(
          (o) => o.outcome === "positive",
        ).length
      : 0;
    const foulField = fields.find(
      (f) => f.type === "counter" && /foul/i.test(f.title),
    );
    const foulsOf = (only?: Set<string>) => {
      if (!foulField) return null;
      const perMatch = groups
        .filter((g) => !only || only.has(g.key))
        .flatMap((g) => {
          const v = g.entries
            .map((e) => numberOf(e.fieldValues[foulField.code]))
            .filter((n): n is number => n !== null);
          return v.length > 0 ? [mean(v)] : [];
        });
      return perMatch.length > 0 ? mean(perMatch) : null;
    };
    out.set(team, {
      auto: auto?.mean ?? null,
      autoIqm: auto?.iqm ?? null,
      matches: groups.length,
      played: groups.length - noShowKeys(input.config, groups).size,
      climb: climbMean,
      fouls: foulsOf(),
      defenseFouls: foulsOf(defended),
      points:
        !input.noPoints && (phases.auto || phases.teleop)
          ? {
              auto:
                (phases.auto?.typical ?? 0) * season.fuelPoints +
                (groups.length === 0
                  ? 0
                  : (autoClimbed / groups.length) * season.autoClimbPoints),
              teleop: (phases.teleop?.typical ?? 0) * season.fuelPoints,
              endgame: (climbMean ?? 0) * season.levelPoints,
            }
          : null,
      lostWithUs:
        input.matches && input.us != null && team !== input.us
          ? lostWithUs(input.matches, input.us, team)
          : [],
      cv:
        total &&
        total.n >= minSpreadMatches &&
        total.sd !== null &&
        total.mean > 0
          ? total.sd / total.mean
          : null,
      defenseShare: groups.length === 0 ? 0 : defended.size / groups.length,
      ...pitAnswers(pitAll.get(team)?.[0], input.pitConfig),
      summary: buildSummary(input.config, groups, stats),
      l3: {
        attempts: climbs.filter((c) => c.outcome !== "none").length,
        successes: climbs.filter((c) => c.outcome === "positive").length,
      },
      defender: defense.some((f) =>
        (outcomes(f, groups) ?? []).some((o) => o.outcome === "positive"),
      ),
      mean: stats.total?.mean ?? null,
      fuel: autoFuel && teleopFuel ? autoFuel.mean + teleopFuel.mean : null,
      typical: stats.total?.typical ?? null,
      se: stats.total?.se ?? null,
      n: stats.total?.typicalN ?? 0,
      rank: rank.get(team) ?? null,
      epa: input.epa?.[team] ?? null,
      seasonStart: input.season?.[team] ?? null,
      robotType: robotType(pitAll.get(team)?.[0] ?? null, input.pitConfig),
      photos: teamPhotoList(pitAll.get(team) ?? []),
      incidents: incidents.get(team) ?? null,
    });
  }
  return out;
}

export const noFacts: TeamFacts = {
  mean: null,
  typical: null,
  se: null,
  n: 0,
  rank: null,
  epa: null,
  robotType: "",
  photos: [],
  incidents: null,
};

export function tiedWithAbove(
  order: number[],
  facts: Map<number, TeamFacts>,
): Map<number, number> {
  const out = new Map<number, number>();
  const estimate = (team: number) => {
    const f = facts.get(team);
    return f && f.typical !== null ? { value: f.typical, se: f.se } : null;
  };
  for (let i = 1; i < order.length; i++) {
    const team = order[i];
    const above = order[i - 1];
    if (team === undefined || above === undefined) continue;
    if (tied(estimate(team), estimate(above))) out.set(team, above);
  }
  return out;
}

export function unusualTags(robotType: string): string[] {
  return robotType
    .split(" · ")
    .filter((tag) => !["", "swerve", "trench"].includes(tag.toLowerCase()));
}

export function statLine(f: TeamFacts): string {
  return [
    f.typical !== null
      ? `Score ${formatStat(f.typical)}${f.se !== null ? ` ±${formatStat(f.se)}` : ""} (n=${f.n})`
      : "Not scouted",
    f.rank !== null ? `Rank ${f.rank}` : "",
    f.epa !== null && f.epa > 0 ? `EPA ${formatStat(f.epa)}` : "",
  ]
    .filter((p) => p !== "")
    .join(" · ");
}
