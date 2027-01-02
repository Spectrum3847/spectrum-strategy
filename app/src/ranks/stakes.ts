import { chanceText } from "../team/format";
import type { BonusStake, OurMatch, Projection } from "./simulate";

export const highStakesSwing = 0.1;
export const highStakesMax = 3;
export const captainTagFrom = 0.25;
const reachFrom = 0.05;
const reachTo = 0.95;

export const percent = (p: number | null): string =>
  p === null ? "--" : chanceText(p);

export const stakesOf = (
  projection: Projection | null,
  matchKey: string,
): OurMatch | null =>
  projection?.ours.find(
    (m) => m.key.toLowerCase() === matchKey.toLowerCase(),
  ) ?? null;

export function biggestStakes(projection: Projection): OurMatch[] {
  return projection.ours
    .filter((m) => m.swing !== null)
    .sort((a, b) => (b.swing ?? 0) - (a.swing ?? 0));
}

export function highStakes(
  projection: Projection | null,
): Map<string, OurMatch> {
  if (!projection) return new Map();
  return new Map(
    biggestStakes(projection)
      .filter((m) => (m.swing ?? 0) >= highStakesSwing)
      .slice(0, highStakesMax)
      .map((m) => [m.key.toLowerCase(), m]),
  );
}

export const highStakesTitle = (m: OurMatch) =>
  `A win puts us top 8 in ${percent(m.top8Win)} of runs, a loss in ${percent(m.top8Loss)}`;

export const bonusesInReach = (match: OurMatch): BonusStake[] =>
  match.bonuses.filter((b) => b.p >= reachFrom && b.p <= reachTo);

export function bonusGain(bonus: BonusStake): number | null {
  return bonus.top8If !== null && bonus.top8IfNot !== null
    ? Math.max(0, bonus.top8If - bonus.top8IfNot)
    : null;
}

const rank = (n: number | null) =>
  n === null ? "" : ` (about rank ${Math.round(n)})`;

export function winLossLine(match: OurMatch): string {
  return `A win: top 8 in ${percent(match.top8Win)}${rank(match.rankWin)}. A loss: ${percent(match.top8Loss)}${rank(match.rankLoss)}.`;
}

export function bonusLine(bonus: BonusStake): string {
  const gain = bonusGain(bonus);
  const added =
    gain === null
      ? ""
      : `, adds ${Math.round(gain * 100)} points of top-8 chance`;
  return `${bonus.label} (${bonus.threshold}): ${percent(bonus.p)} in reach${added}`;
}

export const tieNote =
  "A tie on ranking points goes to the higher average match score.";

export function projectionNotes(projection: Projection): string[] {
  const notes: string[] = [];
  if (projection.notStarted) {
    notes.push(
      "No match is played yet, so this is the schedule and scouting only.",
    );
  } else if (projection.early) {
    notes.push(
      `Only ${projection.played} matches are played, so the ranges are wide.`,
    );
  }
  if (!projection.rules.allConfirmed) {
    const assumed =
      projection.rules.level === ""
        ? "The event's level is not known yet, so they are a regional's."
        : `They are for ${projection.rules.level}.`;
    notes.push(
      `Bonus limits are not confirmed. ${assumed} They switch to The Blue Alliance's once enough matches show them.`,
    );
  }
  if (projection.unknownBonus.length > 0) {
    notes.push(
      "Some played matches have no bonus data, so those bonuses count as missed.",
    );
  }
  return notes;
}
