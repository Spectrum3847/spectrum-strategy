import type { Facts } from "./facts";
import { goods, issues } from "./model";

export interface Tally {
  name: string;
  matches: string[];
}

export interface Summary {
  played: number;
  filed: Facts[];
  wrong: Tally[];
  well: Tally[];
  recurring: Tally[];
  autoKnown: number;
  autoFull: number;
  autoMissed: string[];
  fuel: Facts[];
}

export const recent = 4;
export const repeats = 2;

function count<T extends string>(
  names: readonly T[],
  filed: Facts[],
  of: (f: Facts) => readonly string[],
): Tally[] {
  return names
    .map((name) => ({
      name,
      matches: filed.filter((f) => of(f).includes(name)).map((f) => f.label),
    }))
    .filter((t) => t.matches.length > 0)
    .sort((a, b) => b.matches.length - a.matches.length);
}

export function summarise(facts: Facts[]): Summary {
  const filed = facts
    .filter((f) => f.filed)
    .sort((a, b) => a.number - b.number);
  const lastFew = filed.slice(-recent);
  const auto = filed.filter((f) => f.autoDone !== "");
  return {
    played: facts.length,
    filed,
    wrong: count(issues, filed, (f) => f.issues),
    well: count(goods, filed, (f) => f.good),
    recurring: count(issues, lastFew, (f) => f.issues).filter(
      (t) => t.matches.length >= repeats,
    ),
    autoKnown: auto.length,
    autoFull: auto.filter((f) => f.autoDone === "Full").length,
    autoMissed: auto.filter((f) => f.autoDone !== "Full").map((f) => f.label),
    fuel: filed.filter((f) => f.autoFuel !== null || f.teleFuel !== null),
  };
}

const list = (t: Tally) =>
  `${t.name} ${t.matches.length}x (${t.matches.join(", ")})`;

export function summaryText(us: number, eventName: string, s: Summary): string {
  const n = s.filed.length;
  const lines = [
    `${us} at ${eventName}: ${n} robot ${n === 1 ? "report" : "reports"} of ${s.played} played`,
  ];
  if (s.autoKnown > 0) {
    lines.push(
      `Auto finished ${s.autoFull} of ${s.autoKnown}${s.autoMissed.length > 0 ? ` (not in ${s.autoMissed.join(", ")})` : ""}`,
    );
  }
  if (s.wrong.length > 0)
    lines.push(`Went wrong: ${s.wrong.map(list).join("; ")}`);
  if (s.recurring.length > 0) {
    lines.push(
      `Keeps happening (${repeats} or more of the last ${recent}): ${s.recurring.map((t) => t.name).join(", ")}`,
    );
  }
  if (s.well.length > 0) {
    lines.push(
      `Went well: ${s.well.map((t) => `${t.name} ${t.matches.length}x`).join(", ")}`,
    );
  }
  if (s.fuel.length > 0) {
    lines.push(
      `Fuel by match (auto + teleop): ${s.fuel.map((f) => `${f.label} ${f.autoFuel ?? "unknown"} + ${f.teleFuel ?? "unknown"}`).join(", ")}`,
    );
  }
  return lines.join("\n");
}
