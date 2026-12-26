import type { TrexReport } from "../data/parse";
import { defaultTraits, type TraitDef, traitLabel } from "./traits";

export interface TraitRating {
  key: string;
  label: string;
  average: number;
  count: number;
}

export function traitRatings(
  reports: TrexReport[],
  defs: readonly TraitDef[] = defaultTraits,
): TraitRating[] {
  const sums = new Map<string, { total: number; count: number }>();
  for (const r of reports) {
    if (r.rating === null) continue;
    const sum = sums.get(r.trait) ?? { total: 0, count: 0 };
    sum.total += r.rating;
    sum.count += 1;
    sums.set(r.trait, sum);
  }
  const order = (key: string) => {
    const at = defs.findIndex((t) => t.key === key);
    return at === -1 ? defs.length : at;
  };
  return [...sums.entries()]
    .sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b))
    .map(([key, { total, count }]) => ({
      key,
      label: traitLabel(key, defs),
      average: total / count,
      count,
    }));
}

export const ratingText = (r: TraitRating) =>
  `${r.average.toFixed(1)} from ${r.count} ${r.count === 1 ? "rating" : "ratings"}`;

export function ratingsByTeam(
  reports: TrexReport[],
  defs: readonly TraitDef[] = defaultTraits,
): Map<number, TraitRating[]> {
  const byTeam = new Map<number, TrexReport[]>();
  for (const r of reports) {
    const list = byTeam.get(r.teamNumber) ?? [];
    list.push(r);
    byTeam.set(r.teamNumber, list);
  }
  return new Map(
    [...byTeam.entries()].map(([team, list]) => [
      team,
      traitRatings(list, defs),
    ]),
  );
}
