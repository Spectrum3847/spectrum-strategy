import type { AllianceFuel } from "../data/tbaBreakdown";
import { type Bonus, type RankRules, rankRules } from "./rules";

export const minEachWay = 4;

export interface RuleBonus extends Bonus {
  learned: boolean;
  sample: number;
}

export interface EffectiveRules extends Omit<RankRules, "bonuses"> {
  bonuses: RuleBonus[];
  allConfirmed: boolean;
  level: string;
}

const levelNames: Record<number, string> = {
  0: "a regional",
  1: "a district event",
  2: "a district championship",
  3: "a Championship division",
  5: "a district championship",
};

function flagOf(alliance: AllianceFuel, bonus: Bonus): boolean | null {
  const name = Object.keys(alliance.flags ?? {}).find((k) => bonus.tba.test(k));
  return name === undefined ? null : (alliance.flags?.[name] ?? null);
}

function valueFor(alliance: AllianceFuel, bonus: Bonus): number | null {
  return bonus.kind === "fuel"
    ? alliance.count
    : (alliance.climbPoints ?? null);
}

export function achieved(alliance: AllianceFuel, bonus: Bonus): boolean | null {
  const flag = flagOf(alliance, bonus);
  if (flag !== null) return flag;
  const value = valueFor(alliance, bonus);
  return value === null ? null : value >= bonus.threshold;
}

export function learnLimit(
  official: AllianceFuel[],
  bonus: Bonus,
): { threshold: number; highestMiss: number; sample: number } | null {
  const got: number[] = [];
  const missed: number[] = [];
  for (const alliance of official) {
    const flag = flagOf(alliance, bonus);
    const value = valueFor(alliance, bonus);
    if (flag === null || value === null) continue;
    (flag ? got : missed).push(value);
  }
  if (got.length < minEachWay || missed.length < minEachWay) return null;
  const lowest = Math.min(...got);
  const highestMiss = Math.max(...missed);
  return lowest > highestMiss
    ? { threshold: lowest, highestMiss, sample: got.length + missed.length }
    : null;
}

export function effectiveRules(
  official: AllianceFuel[],
  eventType: number | null = null,
  base: RankRules = rankRules,
): EffectiveRules {
  const level = eventType === null ? undefined : base.byEventType[eventType];
  const bonuses = base.bonuses.map((given): RuleBonus => {
    const bonus = { ...given, threshold: level?.[given.id] ?? given.threshold };
    const found = learnLimit(official, bonus);
    const fits =
      found !== null &&
      bonus.threshold > found.highestMiss &&
      bonus.threshold <= found.threshold;
    return found
      ? {
          ...bonus,
          threshold: fits ? bonus.threshold : found.threshold,
          learned: true,
          sample: found.sample,
        }
      : { ...bonus, learned: false, sample: 0 };
  });
  return {
    ...base,
    bonuses,
    allConfirmed: base.confirmed || bonuses.every((b) => b.learned),
    level: eventType === null ? "" : (levelNames[eventType] ?? "a regional"),
  };
}
