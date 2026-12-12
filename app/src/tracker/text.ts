import type { PairIssue } from "./contacts";
import type { Field } from "./data";
import { zoneAt } from "./frame";

export const seconds = (s: number) => `${s.toFixed(1)} s`;

const list = (items: string[]) => items.join(", ");

export function issueText(issue: PairIssue, field?: Field): string {
  const times = issue.events.map((e) => seconds(e.t0));
  const where = field
    ? [...new Set(issue.events.map((e) => zoneAt(e.at, field)).filter(Boolean))]
    : [];
  const verb = issue.partners ? "may cross" : "may meet";
  const parts = [
    `${issue.a.team} and ${issue.b.team}`,
    issue.sameStart ? `both start in ${issue.sameStart}` : "",
    issue.sameStart && times.length > 0 ? "and" : "",
    times.length > 0 ? `${verb} at ${list(times)}` : "",
    where.length > 0 ? `(${list(where)})` : "",
  ];
  return parts.filter((p) => p !== "").join(" ");
}
