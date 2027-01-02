import type { TrackerData } from "./data";
import { bestPlans } from "./finder";
import type { Alliance } from "./frame";
import { type MatchTeams, matchRobots, type Picks, type Robot } from "./plan";
import { routineName, routineNamed, seenOnce } from "./routines";

export interface StartHint {
  start: string;
  text: string;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function startHints(
  data: TrackerData,
  match: MatchTeams,
  ours: Alliance,
  picks: Picks,
  options: string[],
): Map<number, StartHint> {
  const saved = match[ours].some((t) => picks[t]);
  const plan = saved ? null : bestPlans(data, match, ours, 1)[0];
  const robots: Robot[] = plan
    ? plan.robots
    : matchRobots(data, match, picks).filter((r) => r.alliance === ours);
  const source = plan
    ? plan.issues.length > 0
      ? "fewest clashes"
      : "no clashes"
    : "from the Auto preview";
  const out = new Map<number, StartHint>();
  for (const r of robots) {
    const zone = r.run?.startZone ?? "";
    const start = options.find((o) => same(o, zone));
    if (!r.choice || !start) continue;
    const once = routineNamed(data, r.team, r.choice.routine);
    out.set(r.team, {
      start,
      text: `Tracker plan: ${start} (${routineName(r.choice.routine)}${once && seenOnce(once) ? ", seen once" : ""}, ${r.choice.side} side, ${source}).`,
    });
  }
  return out;
}
