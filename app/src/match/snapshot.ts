import type { BriefSnapshot, SnapshotRobot } from "../debrief/model";
import type { OurMatch } from "../ranks/simulate";
import type { ScoutConfig } from "../scout/config";
import type { Brief } from "./brief";
import type { PlanLine } from "./planB";
import { type Plan, resolve } from "./recommend";
import type { RobotRow, Side } from "./robots";

export function snapshotFields(input: {
  eventKey: string;
  matchId: string;
  ours: Side;
  rows: RobotRow[];
  plans: Map<number, Plan>;
  brief: Brief;
  config: ScoutConfig;
  winChance: number | null;
  lines: PlanLine[];
  stake: OurMatch | null;
}): Omit<
  BriefSnapshot,
  "id" | "authorUid" | "authorDisplayName" | "updatedMs"
> {
  const robots: Record<number, SnapshotRobot> = {};
  for (const row of input.rows.filter((r) => r.side === input.ours)) {
    const plan = input.plans.get(row.team);
    if (!plan) continue;
    const roles = input.brief.robotRoles[row.team] ?? {};
    const job = resolve(input.config, "job", plan.job, roles);
    const start = plan.start
      ? resolve(input.config, "start", plan.start, roles)
      : null;
    const climb = plan.climb
      ? resolve(input.config, "climb", plan.climb, roles)
      : null;
    robots[row.team] = {
      job: job.value,
      start: start?.value ?? "",
      climb: climb?.value ?? "",
      changed: [job, start, climb].some((r) => r?.changed === true),
    };
  }
  return {
    eventKey: input.eventKey,
    matchId: input.matchId,
    alliance: input.ours,
    winChance: input.stake?.pWin ?? input.winChance,
    robots,
    plan: input.lines.map((l) => `${l.when}, ${l.action}`),
    top8Win: input.stake?.top8Win ?? null,
    top8Loss: input.stake?.top8Loss ?? null,
  };
}
