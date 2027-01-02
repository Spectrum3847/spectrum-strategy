import { type FuelScale, scaleNote } from "../accuracy/scale";
import { carry } from "../bracket/model";
import type { TeamFacts } from "./facts";
import { describe } from "./incidents";

const scaledMean = (team: TeamFacts, k: number) =>
  team.mean === null ? null : team.mean + (k - 1) * (team.fuel ?? 0);
const playoffPoints = (teams: TeamFacts[], k: number) =>
  Math.round(
    teams
      .map((t) => scaledMean(t, k))
      .filter((n): n is number => n !== null)
      .sort((a, b) => b - a)
      .slice(0, 3)
      .reduce((a, b, i) => a + b * (carry[i] ?? 0), 0),
  );
const reliable = (team: TeamFacts) =>
  !!team.l3 &&
  team.l3.attempts >= 3 &&
  team.l3.successes * 3 >= team.l3.attempts * 2;

export function allianceFit(
  ours: TeamFacts[],
  candidate: TeamFacts,
  scale: FuelScale | null = null,
): string[] {
  const k = scale?.k ?? 1;
  const note = scaleNote(scale);
  const label = note ? `, ${note}` : "";
  const swap = ours.length >= 3;
  const before = playoffPoints(swap ? ours.slice(0, 3) : ours, k);
  const after = playoffPoints(
    swap ? [...ours.slice(0, 2), candidate] : [...ours, candidate],
    k,
  );
  const change = after - before;
  const points =
    candidate.mean === null
      ? null
      : swap
        ? `If it plays instead of our second pick: ${change === 0 ? "no change" : `${change > 0 ? "+" : ""}${change} playoff pts`} (now ${before}, would be ${after}${label})`
        : after > before
          ? `+${change} playoff pts (now ${before}, would be ${after}${label})`
          : `No change to our playoff pts (now ${before}${label})`;
  const lines: string[] = [];
  if (points && change > 0) lines.push(points);
  if (candidate.incidents)
    lines.push(`${describe(candidate.incidents)}: check before picking`);
  if (reliable(candidate) && candidate.l3) {
    const have = ours.filter(reliable).length;
    lines.push(
      `Reliable L3 climb (${candidate.l3.successes} of ${candidate.l3.attempts}); we have ${have} L3 ${have === 1 ? "climber" : "climbers"}`,
    );
  } else if (
    candidate.l3 &&
    candidate.l3.attempts > 0 &&
    candidate.l3.successes === 0
  ) {
    lines.push(`No successful L3 climb (0 of ${candidate.l3.attempts})`);
  }
  if (candidate.defender)
    lines.push(
      ours.some((t) => t.defender)
        ? "Plays defense (we already have a defender)"
        : "Plays defense: none of ours does",
    );
  const bestAuto = Math.max(0, ...ours.map((t) => t.auto ?? 0));
  if (candidate.auto && candidate.auto > bestAuto)
    lines.push(
      `Best auto on the alliance (${candidate.auto.toFixed(1)} vs our best ${bestAuto.toFixed(1)})`,
    );
  return points && change <= 0
    ? [...lines.slice(0, 3), points]
    : lines.slice(0, 4);
}
