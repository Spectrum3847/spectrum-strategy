import { type PairIssue, pairIssues } from "./contacts";
import type { TrackerData } from "./data";
import { bestPlans } from "./finder";
import type { Alliance } from "./frame";
import { type MatchTeams, matchRobots, type Picks } from "./plan";

export interface AutoCheck {
  issues: PairIssue[];
  missing: number[];
  cleanPlan: boolean;
}

export function autoCheck(
  data: TrackerData,
  match: MatchTeams,
  ours: Alliance,
  picks: Picks,
): AutoCheck {
  const robots = matchRobots(data, match, picks).filter(
    (r) => r.alliance === ours,
  );
  const issues = pairIssues(data, robots);
  const cleanPlan =
    issues.length > 0 &&
    bestPlans(data, match, ours, 1)[0]?.issues.length === 0;
  return {
    issues,
    missing: robots.filter((r) => r.path === null).map((r) => r.team),
    cleanPlan,
  };
}
