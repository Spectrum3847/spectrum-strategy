import { season } from "../match/recommend";
import type { RobotRow } from "../match/robots";

export interface PhaseSplit {
  auto: number;
  teleop: number;
  climb: number;
}

export const phases = [
  { key: "auto", label: "Auto", color: "var(--phase-auto)" },
  { key: "teleop", label: "Teleop", color: "var(--phase-teleop)" },
  { key: "climb", label: "Climb", color: "var(--phase-endgame)" },
] as const;

export const phaseTotal = (p: PhaseSplit) => p.auto + p.teleop + p.climb;

export function climbPoints(row: RobotRow): number {
  const { climbs, matches } = row.profile;
  if (matches === 0) return 0;
  const made = climbs.reduce(
    (sum, c) => sum + c.made * c.level * season.levelPoints,
    0,
  );
  return made / matches;
}

export function autoClimbPoints(row: RobotRow): number {
  if (row.matches === 0) return 0;
  return (row.autoClimbTally.made / row.matches) * season.autoClimbPoints;
}

export function phaseSplit(rows: RobotRow[], k = 1): PhaseSplit {
  const split: PhaseSplit = { auto: 0, teleop: 0, climb: 0 };
  for (const row of rows) {
    split.auto +=
      (row.auto ?? 0) * season.fuelPoints * k + autoClimbPoints(row);
    split.teleop += (row.teleop ?? 0) * season.fuelPoints * k;
    split.climb += climbPoints(row);
  }
  return split;
}

export interface PhaseEdge {
  key: keyof PhaseSplit;
  label: string;
  diff: number;
}

export function phaseEdges(ours: PhaseSplit, theirs: PhaseSplit): PhaseEdge[] {
  return phases.map(({ key, label }) => ({
    key,
    label,
    diff: Math.round(ours[key]) - Math.round(theirs[key]),
  }));
}

export function edgeText(diff: number): string {
  if (diff === 0) return "even";
  return `${Math.abs(diff)} ${diff > 0 ? "ahead" : "behind"}`;
}
