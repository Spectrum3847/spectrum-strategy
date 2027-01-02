import type { AllianceFuel } from "../data/tbaBreakdown";
import type { TeamRanking } from "../data/tbaEvent";
import { achieved, type EffectiveRules } from "./limits";

export interface QualMatch {
  key: string;
  number: number;
  red: number[];
  blue: number[];
  redScore: number | null;
  blueScore: number | null;
  surrogates?: number[];
  dq?: number[];
}

export const isPlayed = (m: QualMatch) =>
  m.redScore !== null && m.blueScore !== null;

export interface CurrentRp {
  rp: Map<number, number>;
  games: Map<number, number>;
  source: "tba" | "counted";
  unknownBonus: string[];
}

const sides = ["red", "blue"] as const;

export function playedCounts(matches: QualMatch[]): Map<number, number> {
  const games = new Map<number, number>();
  for (const m of matches) {
    if (!isPlayed(m)) continue;
    for (const team of [...m.red, ...m.blue]) {
      if (m.surrogates?.includes(team)) continue;
      games.set(team, (games.get(team) ?? 0) + 1);
    }
  }
  return games;
}

export function currentRp(
  teams: number[],
  matches: QualMatch[],
  rankings: TeamRanking[],
  official: AllianceFuel[],
  rules: EffectiveRules,
): CurrentRp {
  const games = playedCounts(matches);
  const rp = new Map<number, number>(teams.map((t) => [t, 0]));
  const byTeam = new Map(rankings.map((r) => [r.team, r]));
  const tbaCurrent =
    rankings.some((r) => r.rankScore !== undefined) &&
    rankings.every((r) => (r.played ?? 0) >= (games.get(r.team) ?? 0));
  if (tbaCurrent) {
    for (const team of teams) {
      const r = byTeam.get(team);
      rp.set(team, (r?.rankScore ?? 0) * (r?.played ?? games.get(team) ?? 0));
    }
    return { rp, games, source: "tba", unknownBonus: [] };
  }
  const byAlliance = new Map(
    official.map((a) => [`${a.matchKey.toLowerCase()}:${a.alliance}`, a]),
  );
  const unknown = new Set<string>();
  for (const m of matches) {
    if (m.redScore === null || m.blueScore === null) continue;
    for (const side of sides) {
      const mine = side === "red" ? m.redScore : m.blueScore;
      const theirs = side === "red" ? m.blueScore : m.redScore;
      let gain = mine > theirs ? rules.win : mine === theirs ? rules.tie : 0;
      const detail = byAlliance.get(`${m.key.toLowerCase()}:${side}`);
      for (const bonus of rules.bonuses) {
        const got = detail ? achieved(detail, bonus) : null;
        if (got === null) unknown.add(bonus.id);
        else if (got) gain += bonus.rp;
      }
      for (const team of m[side]) {
        if (m.surrogates?.includes(team) || m.dq?.includes(team)) continue;
        rp.set(team, (rp.get(team) ?? 0) + gain);
      }
    }
  }
  return { rp, games, source: "counted", unknownBonus: [...unknown] };
}
