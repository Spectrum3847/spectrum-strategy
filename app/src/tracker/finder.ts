import { type PairIssue, pairIssues, touchMetres } from "./contacts";
import type { TrackerData } from "./data";
import type { Alliance } from "./frame";
import { type MatchTeams, type Picks, type Robot, robotOf } from "./plan";
import { type Choice, optionsOf, routineNamed } from "./routines";

const triedPerRobot = 5;

const sharedStart = 100;
const perCrossing = 20;
const closenessWeight = 10;
const seenOnceCost = 6;
const failureWeight = 8;

export interface Plan {
  picks: Picks;
  robots: Robot[];
  cost: number;
  issues: PairIssue[];
}

function costOf(data: TrackerData, robots: Robot[]) {
  const issues = pairIssues(data, robots);
  let cost = 0;
  for (const p of issues) {
    cost += p.sameStart ? sharedStart : 0;
    for (const e of p.events) {
      cost += perCrossing + (touchMetres - e.min) * closenessWeight;
    }
  }
  for (const r of robots) {
    const routine = r.choice && routineNamed(data, r.team, r.choice.routine);
    if (!routine) continue;
    if (routine.runs === 1) cost += seenOnceCost;
    if (routine.judged > 0) {
      cost += (1 - routine.completed / routine.judged) * failureWeight;
    }
  }
  return { cost, issues };
}

export function bestPlans(
  data: TrackerData,
  match: MatchTeams,
  alliance: Alliance,
  top = 2,
): Plan[] {
  const teams = match[alliance];
  const options: (Choice | null)[][] = teams.map((t) => {
    const tried = optionsOf(data, t).slice(0, triedPerRobot);
    return tried.length > 0 ? tried : [null];
  });
  const plans: Plan[] = [];
  const walk = (i: number, chosen: (Choice | null)[]) => {
    if (i === teams.length) {
      const robots = teams.map((t, k) =>
        robotOf(data, t, alliance, chosen[k] ?? null),
      );
      const { cost, issues } = costOf(data, robots);
      const picks: Picks = {};
      robots.forEach((r) => {
        if (r.choice) picks[r.team] = r.choice;
      });
      plans.push({ picks, robots, cost, issues });
      return;
    }
    for (const o of options[i] ?? []) walk(i + 1, [...chosen, o]);
  };
  walk(0, []);
  return plans.sort((a, b) => a.cost - b.cost).slice(0, top);
}
