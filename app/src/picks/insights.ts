import { formatStat } from "../team/format";
import type { TeamFacts } from "./facts";
import { describe as describeIncidents } from "./incidents";
import { type Layout, type PickTier, placeTeam, tierOf } from "./pickList";

export const scoreWeights = {
  points: 0.5,
  climb: 0.2,
  auto: 0.15,
  consistency: 0.15,
} as const;

export const minMatches = 3;
export const defenderShare = 0.3;
export const spotSlack = 2;
const firstTier = 6;
const secondTier = 8;
const extraDefenders = 6;

export const listSize = (rounds: number) => (rounds === 3 ? 32 : 24);

const roleName = /defen|role/i;

function zscore(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / (values.length || 1);
  const sd =
    Math.sqrt(
      values.reduce((a, v) => a + (v - mean) ** 2, 0) / (values.length || 1),
    ) || 1;
  return (v: number | null | undefined) =>
    v === null || v === undefined ? 0 : (v - mean) / sd;
}

export function pickScores(facts: Map<number, TeamFacts>): Map<number, number> {
  const scored = [...facts].filter(
    ([, f]) => (f.matches ?? 0) >= minMatches && f.typical !== null,
  );
  const points = zscore(scored.map(([, f]) => f.typical ?? 0));
  const climb = zscore(scored.flatMap(([, f]) => f.climb ?? []));
  const auto = zscore(scored.flatMap(([, f]) => f.autoIqm ?? []));
  const steady = zscore(
    scored.flatMap(([, f]) => (f.cv == null ? [] : [-f.cv])),
  );
  return new Map(
    scored.map(([team, f]) => [
      team,
      scoreWeights.points * points(f.typical) +
        scoreWeights.climb * climb(f.climb) +
        scoreWeights.auto * auto(f.autoIqm) +
        scoreWeights.consistency * steady(f.cv == null ? null : -f.cv),
    ]),
  );
}

export const defends = (f: TeamFacts | undefined) =>
  (f?.defenseShare ?? 0) >= defenderShare;

export interface Suggestion {
  team: number;
  tier: number;
  pos: number;
  rank: number;
  defends: boolean;
  reason: string;
}

export function reasonOf(f: TeamFacts, rank: number): string {
  const climbs = f.l3 && f.l3.attempts > 0 ? f.l3 : null;
  return [
    `#${rank} by pick score`,
    f.typical !== null
      ? `Score ${formatStat(f.typical)}${f.se !== null ? ` ±${formatStat(f.se)}` : ""} (n=${f.n})`
      : "",
    f.autoIqm != null ? `auto ${formatStat(f.autoIqm)}` : "",
    climbs ? `L3 ${climbs.successes} of ${climbs.attempts}` : "",
    defends(f) ? "plays defense" : "",
    f.incidents ? describeIncidents(f.incidents) : "",
  ]
    .filter((p) => p !== "")
    .join(" · ");
}

export interface SuggestInput {
  facts: Map<number, TeamFacts>;
  tiers: PickTier[];
  skip: Set<number>;
  us: number | null;
  rounds: number;
}

export function suggest(input: SuggestInput): Suggestion[] {
  const { facts, tiers, skip, us } = input;
  if (tiers.length === 0) return [];
  const roleTier = tiers.findIndex((t) => roleName.test(t.name));
  const third = tiers.findIndex((_, i) => i >= 2 && i !== roleTier);
  const rest = third >= 0 ? third : tiers.length - 1;
  const ranked = [...pickScores(facts)]
    .filter(([team]) => !skip.has(team) && team !== us)
    .sort(([ta, a], [tb, b]) => b - a || ta - tb);
  const size = listSize(input.rounds);
  const order = [
    ...ranked.slice(0, size),
    ...(roleTier >= 0
      ? ranked
          .slice(size)
          .filter(([team]) => defends(facts.get(team)))
          .slice(0, extraDefenders)
      : []),
  ];
  const seen = new Map<number, number>();
  return order.flatMap(([team], i) => {
    const f = facts.get(team);
    if (!f) return [];
    const defender = defends(f);
    let tier = i < firstTier ? 0 : i < firstTier + secondTier ? 1 : rest;
    if (i >= firstTier + secondTier && roleTier >= 0 && defender) {
      tier = roleTier;
    }
    tier = Math.min(tier, tiers.length - 1);
    const pos = (seen.get(tier) ?? 0) + 1;
    seen.set(tier, pos);
    return [
      {
        team,
        tier,
        pos,
        rank: i + 1,
        defends: defender,
        reason: reasonOf(f, i + 1),
      },
    ];
  });
}

export interface Current {
  tier: number;
  spot: number;
}

export function currentOf(layout: Layout, team: number): Current | null {
  const tier = tierOf(layout, team);
  if (tier === null) return null;
  return { tier, spot: (layout.tiers[tier]?.teams.indexOf(team) ?? 0) + 1 };
}

export const needsLook = (s: Suggestion, now: Current | null) =>
  now === null || now.tier !== s.tier || Math.abs(now.spot - s.pos) > spotSlack;

export type Filter = "look" | "unranked" | "all";

export function shown(
  list: Suggestion[],
  layout: Layout,
  filter: Filter,
): Suggestion[] {
  if (filter === "all") return list;
  return list.filter((s) => {
    const now = currentOf(layout, s.team);
    return filter === "unranked" ? now === null : needsLook(s, now);
  });
}

export function moveToSuggestion(
  layout: Layout,
  list: Suggestion[],
  s: Suggestion,
): Layout {
  const posOf = new Map(
    list.filter((x) => x.tier === s.tier).map((x) => [x.team, x.pos]),
  );
  const teams = (layout.tiers[s.tier]?.teams ?? []).filter((t) => t !== s.team);
  const lower = teams.findIndex((t) => (posOf.get(t) ?? 0) > s.pos);
  const lastSuggested = teams.findLastIndex((t) => posOf.has(t));
  const after =
    lastSuggested >= 0 ? lastSuggested + 1 : Math.min(s.pos - 1, teams.length);
  return placeTeam(layout, s.team, s.tier, lower >= 0 ? lower : after);
}

export function applySuggestions(layout: Layout, list: Suggestion[]): Layout {
  return {
    dnp: layout.dnp,
    tiers: layout.tiers.map((t, i) => ({
      name: t.name,
      teams: list.filter((s) => s.tier === i).map((s) => s.team),
      gaps: [],
    })),
  };
}
