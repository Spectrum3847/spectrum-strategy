import { type Debrief, partnerRecord } from "../debrief/model";
import type { BonusStake, OurMatch } from "../ranks/simulate";
import { bonusGain, percent } from "../ranks/stakes";
import { chanceText } from "../team/format";
import { season } from "./recommend";
import type { RobotRow } from "./robots";

const minMatches = 3;
const riskyShare = 0.15;
const reachFrom = 0.2;
const reachTo = 0.8;
const reachToWhenAhead = 0.9;
const aheadFrom = 0.75;
const behindTo = 0.25;
export const maxLines = 2;

export interface PlanLine {
  when: string;
  action: string;
  why: string;
}

export interface PlanB {
  lines: PlanLine[];
  checks: string[];
}

export interface PlanInput {
  us: number;
  rows: RobotRow[];
  matchNumber: number;
  eventKey: string;
  jobOf(team: number): string;
  stake: OurMatch | null;
  debriefs: Debrief[];
}

const round = (n: number) => Math.round(n);

function risky(rows: RobotRow[], us: number): RobotRow | null {
  const ranked = rows
    .filter((r) => r.team !== us && r.matches >= minMatches)
    .map((r) => ({ r, share: r.breakdowns / r.matches }))
    .filter((x) => x.share >= riskyShare)
    .sort((a, b) => b.share - a.share);
  return ranked[0]?.r ?? null;
}

function coverLine(
  rows: RobotRow[],
  bad: RobotRow,
  jobOf: (t: number) => string,
) {
  const others = rows.filter((r) => r.team !== bad.team);
  const scorer = others.find((r) => jobOf(r.team) === "Score") ?? others[0];
  const cover = others.find((r) => r !== scorer) ?? scorer;
  if (!scorer || !cover) return null;
  return {
    when: `If ${bad.team} dies (${bad.noShows > 0 ? "died or no-show" : "died"} in ${bad.breakdowns} of ${bad.matches} matches)`,
    action: `${cover.team} takes its job (${jobOf(bad.team)}), and ${scorer.team} keeps scoring.`,
    why: "the died rate in scouting",
  };
}

function usualClimb(rows: RobotRow[]): number {
  return rows.reduce((sum, r) => {
    const level = Number(r.endgame.usual.slice(1));
    return sum + (Number.isFinite(level) ? level * season.levelPoints : 0);
  }, 0);
}

function reach(stake: OurMatch): BonusStake | null {
  const hi = stake.pWin >= aheadFrom ? reachToWhenAhead : reachTo;
  return (
    stake.bonuses
      .filter((b) => b.p >= reachFrom && b.p <= hi)
      .sort(
        (a, b) =>
          (bonusGain(b) ?? 0) - (bonusGain(a) ?? 0) ||
          Math.abs(a.p - 0.5) - Math.abs(b.p - 0.5),
      )[0] ?? null
  );
}

function bonusLine(
  rows: RobotRow[],
  stake: OurMatch,
  bonus: BonusStake,
): PlanLine | null {
  const gain = bonusGain(bonus);
  const added =
    gain !== null && gain > 0.005
      ? `, ${round(gain * 100)} points more top-8 chance with it`
      : "";
  const usual = rows.reduce((s, r) => s + (r.auto ?? 0) + (r.teleop ?? 0), 0);
  const how =
    bonus.kind === "fuel"
      ? `it needs ${bonus.threshold} fuel and we usually score about ${round(usual)}`
      : `it needs ${bonus.threshold} tower points`;
  if (stake.pWin >= aheadFrom) {
    return {
      when: `If we are clearly ahead by mid-teleop (${chanceText(stake.pWin)} win)`,
      action: `make sure of the ${bonus.label} bonus, ${percent(bonus.p)} in reach: ${how}${added}.`,
      why: "the win chance and the bonus odds",
    };
  }
  if (stake.pWin <= behindTo) {
    return {
      when: `If the win is out of reach late (${chanceText(stake.pWin)} win)`,
      action: `chase the ${bonus.label} bonus, ${percent(bonus.p)} in reach. A bonus point still counts${added}.`,
      why: "the win chance and the bonus odds",
    };
  }
  return null;
}

function climbLine(
  rows: RobotRow[],
  stake: OurMatch | null,
  bonus: BonusStake | null,
): PlanLine | null {
  const points = usualClimb(rows);
  if (points <= 0) return null;
  const tower = stake?.bonuses.find((b) => b.kind === "tower");
  const action =
    bonus?.kind === "fuel"
      ? `climbing cannot close it, so keep scoring and chase the ${bonus.label} bonus.`
      : tower
        ? `climbing cannot win it, so climb only if it gets the ${tower.label} bonus, and otherwise keep scoring.`
        : "climbing cannot win it, so keep scoring.";
  return {
    when: `If we are behind by more than ${points} points at the climb call`,
    action,
    why: "the usual climbs of our three robots",
  };
}

export function planB(input: PlanInput): PlanB {
  const { rows, us, stake } = input;
  const lines: PlanLine[] = [];
  const bad = risky(rows, us);
  const cover = bad ? coverLine(rows, bad, input.jobOf) : null;
  if (cover) lines.push(cover);
  const bonus = stake ? reach(stake) : null;
  const second =
    (stake && bonus ? bonusLine(rows, stake, bonus) : null) ??
    climbLine(rows, stake, bonus);
  if (second) lines.push(second);

  const checks: string[] = [];
  for (const r of rows) {
    if (r.team === us) continue;
    const record = partnerRecord(
      input.debriefs,
      input.eventKey,
      r.team,
      input.matchNumber,
    );
    if (record.partly + record.no === 0) continue;
    const where = record.list
      .map((x) => `Q${x.matchId.replace(/^qm/i, "")}`)
      .join(", ");
    checks.push(
      `${r.team} did not fully follow the plan in ${where}. Confirm the plan with their drive coach.`,
    );
  }
  return { lines: lines.slice(0, maxLines), checks };
}

export const noPlanB: PlanB = { lines: [], checks: [] };
