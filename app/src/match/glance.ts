import { type NoShow, noShowText } from "../data/noShows";
import type { SummaryLine } from "../team/summary";
import type { TraitRating } from "../trex/ratings";
import { ratingText } from "../trex/ratings";
import type { RobotRow } from "./robots";

const one = (n: number) => n.toFixed(1);
const part = (n: number | null) => (n === null ? "--" : one(n));

export function summaryLines(row: RobotRow): SummaryLine[] {
  const { trend, strengths, concerns } = row.summary;
  return [...(trend ? [trend.line] : []), ...strengths, ...concerns];
}

export interface Expected {
  value: number;
  source: "EPA" | "scouted";
}

export function expectedPoints(row: RobotRow): Expected | null {
  if (row.epa !== null) return { value: row.epa, source: "EPA" };
  if (row.matches > 0 && (row.auto !== null || row.teleop !== null)) {
    return { value: (row.auto ?? 0) + (row.teleop ?? 0), source: "scouted" };
  }
  return null;
}

export function climbText(row: RobotRow): string {
  const { made, tries, usual } = row.endgame;
  if (tries === 0) return row.climb === "" ? "--" : row.climb;
  return `${usual === "" ? "none" : usual} ${made}/${tries}`;
}

export function biggestThreat(
  rows: RobotRow[],
): { team: number; points: number; source: Expected["source"] } | null {
  const all = rows.flatMap((row) => {
    const e = expectedPoints(row);
    return e ? [{ team: row.team, points: e.value, source: e.source }] : [];
  });
  const pool = all.some((p) => p.source === "EPA")
    ? all.filter((p) => p.source === "EPA")
    : all;
  let top: (typeof pool)[number] | null = null;
  for (const p of pool) {
    if (top === null || p.points > top.points) top = p;
  }
  return top;
}

export function expectedLine(row: RobotRow): string {
  const e = expectedPoints(row);
  if (e === null) return "Not scouted yet";
  return e.source === "EPA"
    ? `Expected ${one(e.value)} points (Statbotics EPA)`
    : `Expected ${one(e.value)} points (scouted typical score)`;
}

export function glanceLine(row: RobotRow): string {
  if (row.matches === 0) return "Not scouted yet";
  return [
    `Auto ${part(row.auto)}`,
    `teleop ${part(row.teleop)}`,
    `climb ${climbText(row)}`,
    row.usualStart === "" ? "no start data" : `starts ${row.usualStart}`,
  ].join(", ");
}

export interface InfoRow {
  label: string;
  value: string;
}

const withPrescout = (text: string, prescout: number | null | undefined) =>
  prescout === null || prescout === undefined
    ? text
    : `${text}, prescout ${one(prescout)}`;

const matchCount = (n: number) => `${n} ${n === 1 ? "match" : "matches"}`;

export function matchInfoRows(
  row: RobotRow,
  ratings: TraitRating[],
  noShows: readonly NoShow[] = [],
): InfoRow[] {
  const rows: InfoRow[] = [];
  rows.push({ label: "Robot", value: row.robotType || "Not recorded in pit" });
  const coach = [
    row.driveCoach,
    row.driveCoachRole === "" ? "" : `(${row.driveCoachRole.toLowerCase()})`,
  ]
    .filter((p) => p !== "")
    .join(" ");
  rows.push({ label: "Drive coach", value: coach || "Not recorded in pit" });
  const scouted = row.matches > 0;
  rows.push({
    label: "Auto",
    value: withPrescout(
      scouted
        ? `Typical ${part(row.auto)}, max ${part(row.maxAuto)}`
        : "Not scouted yet",
      row.prescout?.auto,
    ),
  });
  rows.push({
    label: "Teleop",
    value: withPrescout(
      scouted
        ? `Typical ${part(row.teleop)}, max ${part(row.maxTeleop)}`
        : "Not scouted yet",
      row.prescout?.teleop,
    ),
  });
  rows.push({
    label: "Auto climb",
    value:
      row.autoClimbTally.tries === 0
        ? "None tried"
        : `${row.autoClimbTally.made} of ${row.autoClimbTally.tries}`,
  });
  const { made, tries, usual } = row.endgame;
  rows.push({
    label: "Endgame",
    value:
      tries === 0
        ? "None tried"
        : `${usual === "" ? "No successful climbs" : `Usually ${usual}`}, ${made} of ${tries} climbs`,
  });
  rows.push({ label: "Roles", value: row.roles || "None recorded" });
  if (ratings.length > 0) {
    rows.push({
      label: "T-REx",
      value: ratings.map((r) => `${r.label} ${ratingText(r)}`).join("; "),
    });
  }
  const died = row.breakdowns - row.noShows;
  const why = [
    ...new Set(noShows.flatMap((n) => (n.why ? [noShowText(n.why)] : []))),
  ];
  const watch = [
    row.cards > 0
      ? `a card in ${row.cards} ${row.cards === 1 ? "match" : "matches"}`
      : "",
    died > 0 ? `died in ${matchCount(died)}` : "",
    row.noShows > 0
      ? `no-show in ${matchCount(row.noShows)}${why.length > 0 ? `: ${why.join(", ")}` : ""}`
      : "",
  ].filter((p) => p !== "");
  if (watch.length > 0) {
    rows.push({ label: "Watch out", value: watch.join(", ") });
  }
  return rows;
}
