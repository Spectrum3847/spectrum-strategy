import { lowCapture } from "../accuracy/scale";
import type { Counts } from "../pit/status";
import { coverageWindow } from "./lead";

export interface AttentionLine {
  id: "unsent" | "refused" | "report" | "gaps" | "capture" | "pit";
  text: string;
  label: string;
  to: string;
  here?: boolean;
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export function pitText(c: Counts): string {
  const left = c.total - c.both;
  const parts = [
    c.none > 0 ? `${c.none} not started` : "",
    c.questions > 0 ? `${c.questions} need photos` : "",
    c.photos > 0 ? `${c.photos} need questions` : "",
  ].filter((p) => p !== "");
  const later = c.away > 0 ? ` (${c.away} marked try later)` : "";
  return `Pit: ${plural(left, "team", "teams")} not finished${parts.length > 0 ? `: ${parts.join(", ")}` : ""}${later}`;
}

export interface AttentionInput {
  unsent: number;
  refused: number;
  gaps: { robots: number; matches: string[] } | null;
  lowCapture: number;
  pit: Counts | null;
  report?: { label: string; key: string; filed: boolean } | null;
}

export function attentionLines(input: AttentionInput): AttentionLine[] {
  const lines: AttentionLine[] = [];
  if (input.unsent > 0) {
    lines.push({
      id: "unsent",
      text: `${plural(input.unsent, "scout entry", "scout entries")} not in the database yet`,
      label: "Open Scout",
      to: "/scout",
    });
  }
  if (input.refused > 0) {
    lines.push({
      id: "refused",
      text: `${plural(input.refused, "scout entry", "scout entries")} refused by the database`,
      label: "Open Scout",
      to: "/scout",
    });
  }
  if (input.report) {
    lines.push({
      id: "report",
      text: input.report.filed
        ? `Send the robot report for ${input.report.label} to the mentors`
        : `Write the robot report for ${input.report.label}, then send it to the mentors`,
      label: "Open report",
      to: `/matches/${input.report.key}`,
    });
  }
  if (input.gaps !== null && input.gaps.robots > 0) {
    lines.push({
      id: "gaps",
      text: `${plural(input.gaps.robots, "robot", "robots")} unscouted in the last ${coverageWindow} matches (${input.gaps.matches.join(", ")})`,
      label: "See coverage",
      to: "#coverage-h",
      here: true,
    });
  }
  if (input.lowCapture > 0) {
    lines.push({
      id: "capture",
      text: `${plural(input.lowCapture, "recent alliance", "recent alliances")} captured under ${Math.round(lowCapture * 100)}% of official fuel`,
      label: "See accuracy",
      to: "/scout/accuracy",
    });
  }
  if (input.pit !== null && input.pit.both < input.pit.total) {
    lines.push({
      id: "pit",
      text: pitText(input.pit),
      label: "Open Pit",
      to: "/scout/pit",
    });
  }
  return lines;
}
