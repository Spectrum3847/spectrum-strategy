import { parseMatchKey } from "../data/matchKey";
import type { LogRow, Result } from "../debrief/log";
import {
  type AutoDone,
  type Climb,
  climbs,
  type Good,
  type Issue,
  type RobotReport,
} from "./model";

export interface Facts {
  key: string;
  label: string;
  number: number;
  us: number;
  alliance: "red" | "blue";
  result: Result;
  ours: number;
  theirs: number;
  rp: number;
  bonuses: string[];
  bonusesKnown: boolean;
  partners: number[];
  autoPath: string;
  autoDone: AutoDone | "";
  autoFuel: number | null;
  teleFuel: number | null;
  climb: Climb | "";
  fromScouting: { auto: boolean; tele: boolean; climb: boolean };
  issues: Issue[];
  when: string;
  good: Good[];
  notes: string;
  partnerNotes: Record<number, string>;
  filed: boolean;
}

const isClimb = (v: string): v is Climb => climbs.some((c) => c === v);

export function reportFacts(
  row: LogRow,
  us: number,
  r: RobotReport | null = row.report,
): Facts {
  const scouted = row.did;
  const scoutedClimb = scouted && isClimb(scouted.climb) ? scouted.climb : "";
  return {
    key: row.key,
    label: row.label,
    number: parseMatchKey(row.key)?.number ?? 0,
    us,
    alliance: row.alliance,
    result: row.result,
    ours: row.ours,
    theirs: row.theirs,
    rp: row.rp,
    bonuses: row.bonuses.filter((b) => b.got).map((b) => b.label),
    bonusesKnown: row.bonuses.every((b) => b.got !== null),
    partners: row.partners,
    autoPath: r?.autoPath ?? "",
    autoDone: r?.autoDone ?? "",
    autoFuel: r?.autoFuel ?? scouted?.autoFuel ?? null,
    teleFuel: r?.teleFuel ?? scouted?.teleFuel ?? null,
    climb: r?.climb || scoutedClimb,
    fromScouting: {
      auto: r?.autoFuel == null && scouted?.autoFuel != null,
      tele: r?.teleFuel == null && scouted?.teleFuel != null,
      climb: !r?.climb && scoutedClimb !== "",
    },
    issues: r?.issues ?? [],
    when: r?.when ?? "",
    good: r?.good ?? [],
    notes: r?.notes ?? "",
    partnerNotes: r?.partnerNotes ?? {},
    filed: r !== null,
  };
}

export const resultName = { W: "Won", L: "Lost", T: "Tied" } as const;
const doneName = {
  Full: "sequence finished",
  Partly: "sequence partly finished",
  No: "sequence not finished",
} as const;

export interface Line {
  label?: string;
  text: string;
}

const fuelText = (n: number | null) => (n === null ? "" : `${n} fuel`);

export const bonusNote = (f: Facts) =>
  f.bonuses.length > 0
    ? ` (${f.bonuses.join(", ")})`
    : f.bonusesKnown
      ? ""
      : " (bonuses not known yet)";

export function reportLines(f: Facts): Line[] {
  const bonus = bonusNote(f);
  const team =
    f.partners.length > 0
      ? `${f.us} with ${f.partners.join(" and ")}`
      : String(f.us);
  const lines: Line[] = [
    {
      text: `${f.label}: ${resultName[f.result]} ${f.ours} to ${f.theirs}, ${f.rp} ranking ${f.rp === 1 ? "point" : "points"}${bonus}. ${team}`,
    },
    {
      label: "Auto",
      text:
        [
          f.autoPath,
          fuelText(f.autoFuel),
          f.autoDone === "" ? "" : doneName[f.autoDone],
        ]
          .filter((p) => p !== "")
          .join(", ") || "not reported",
    },
    { label: "Teleop", text: fuelText(f.teleFuel) || "not reported" },
    {
      label: "Endgame",
      text:
        f.climb === ""
          ? "not reported"
          : f.climb === "None"
            ? "no climb"
            : f.climb,
    },
  ];
  if (f.issues.length > 0) {
    lines.push({
      label: "Went wrong",
      text: `${f.issues.join(", ")}${f.when.trim() !== "" ? ` (${f.when.trim()})` : ""}`,
    });
  }
  if (f.good.length > 0)
    lines.push({ label: "Went well", text: f.good.join(", ") });
  if (f.notes.trim() !== "")
    lines.push({ label: "Notes", text: f.notes.trim() });
  for (const team of f.partners) {
    const note = f.partnerNotes[team]?.trim();
    if (note) lines.push({ label: String(team), text: note });
  }
  return lines;
}

export const plainText = (lines: Line[]) =>
  lines.map((l) => (l.label ? `${l.label}: ${l.text}` : l.text)).join("\n");

const titleIssues = 2;

export function reportTitle(f: Facts): string {
  const head = `${f.label}: ${resultName[f.result]} ${f.ours} to ${f.theirs}`;
  if (f.issues.length === 0) return head;
  const more = f.issues.length - titleIssues;
  return `${head}, ${f.issues.slice(0, titleIssues).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
}
