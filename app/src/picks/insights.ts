import { formatStat } from "../team/format";
import { cleanDefender, defends } from "./defense";
import type { TeamFacts } from "./facts";
import { describe as describeIncidents } from "./incidents";
import { type Layout, type PickTier, placeTeam, tierOf } from "./pickList";
import { type Slot, slotValue } from "./value";

export const spotSlack = 2;
const firstTier = 6;
const secondTier = 8;
const extraDefenders = 6;

export const listSize = (rounds: number) => (rounds === 3 ? 32 : 24);

const roleName = /defen|role/i;

export interface Suggestion {
  team: number;
  tier: number;
  pos: number;
  slot: Slot;
  rank: number;
  defends: boolean;
  reason: string;
}

const slotName: Record<Slot, string> = { first: "1st", second: "2nd" };

export function reasonOf(
  f: TeamFacts,
  slot: Slot,
  rank: number,
  value: number,
): string {
  const climbs = f.l3 && f.l3.attempts > 0 ? f.l3 : null;
  return [
    `#${rank} by ${slotName[slot]}-pick value ${formatStat(value)}`,
    f.typical !== null
      ? `Score ${formatStat(f.typical)}${f.se !== null ? ` ±${formatStat(f.se)}` : ""} (n=${f.n})`
      : "",
    f.autoIqm != null ? `auto ${formatStat(f.autoIqm)}` : "",
    climbs ? `L3 ${climbs.successes} of ${climbs.attempts}` : "",
    cleanDefender(f) ? "clean defender" : defends(f) ? "plays defense" : "",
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
  season: number | null;
}

export function suggest(input: SuggestInput): Suggestion[] {
  const { facts, tiers, skip, us, season } = input;
  if (tiers.length === 0) return [];
  const roleTier = tiers.findIndex((t) => roleName.test(t.name));
  const third = tiers.findIndex((_, i) => i >= 2 && i !== roleTier);
  const rest = third >= 0 ? third : tiers.length - 1;
  const by = (slot: Slot) =>
    [...facts]
      .flatMap(([team, f]) => {
        const value = slotValue(f, slot, season);
        return value === null || skip.has(team) || team === us
          ? []
          : [{ team, value, slot }];
      })
      .sort((a, b) => b.value - a.value || a.team - b.team);
  const firsts = by("first").slice(0, firstTier);
  const taken = new Set(firsts.map((x) => x.team));
  const ranked = [
    ...firsts.map((x, i) => ({ ...x, rank: i + 1 })),
    ...by("second")
      .filter((x) => !taken.has(x.team))
      .map((x, i) => ({ ...x, rank: i + 1 })),
  ];
  const size = listSize(input.rounds);
  const order = [
    ...ranked.slice(0, size),
    ...(roleTier >= 0
      ? ranked
          .slice(size)
          .filter((x) => cleanDefender(facts.get(x.team)))
          .slice(0, extraDefenders)
      : []),
  ];
  const seen = new Map<number, number>();
  return order.flatMap((x, i) => {
    const f = facts.get(x.team);
    if (!f) return [];
    const defender = cleanDefender(f);
    let tier = i < firstTier ? 0 : i < firstTier + secondTier ? 1 : rest;
    if (i >= firstTier + secondTier && roleTier >= 0 && defender) {
      tier = roleTier;
    }
    tier = Math.min(tier, tiers.length - 1);
    const pos = (seen.get(tier) ?? 0) + 1;
    seen.set(tier, pos);
    return [
      {
        team: x.team,
        tier,
        pos,
        slot: x.slot,
        rank: x.rank,
        defends: defender,
        reason: reasonOf(f, x.slot, x.rank, x.value),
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
