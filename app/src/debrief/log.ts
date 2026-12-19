import { matchLabel, parseMatchKey } from "../data/matchKey";
import type { EventEntry } from "../data/parse";
import type { AllianceFuel } from "../data/tbaBreakdown";
import { climbFields, noClimb } from "../match/recommend";
import { achieved, type EffectiveRules } from "../ranks/limits";
import type { RobotReport } from "../robotreport/model";
import type { ScoutConfig } from "../scout/config";
import { entryMatchKey, numberOf, outcomes } from "../team/stats";
import {
  type BriefSnapshot,
  type Debrief,
  type QboxOutcome,
  type QboxReason,
  qboxReasons,
  type SnapshotRobot,
} from "./model";

const autoFuelCode = "autoFuelScored";
const teleopFuelCode = "teleopFuelScored";
const diedCode = "dieCard";

export type Result = "W" | "L" | "T";
export type ClimbCall = "made" | "failed" | "missed" | "kept" | "changed";

export interface Did {
  fuel: number | null;
  autoFuel: number | null;
  teleFuel: number | null;
  climb: string;
  died: boolean;
}

export interface LogRow {
  key: string;
  label: string;
  alliance: "red" | "blue";
  result: Result;
  ours: number;
  theirs: number;
  winBefore: number | null;
  note: string;
  rp: number;
  bonuses: { label: string; got: boolean | null }[];
  partners: number[];
  planned: SnapshotRobot | null;
  hasSnapshot: boolean;
  did: Did | null;
  climbCall: ClimbCall | null;
  debrief: Debrief | null;
  report: RobotReport | null;
}

export interface LogMatch {
  key: string;
  red: number[];
  blue: number[];
  redScore: number | null;
  blueScore: number | null;
}

const underdog = 0.4;
const favourite = 0.6;

export function climbOf(config: ScoutConfig, entry: EventEntry): string {
  let best = 0;
  let failed = false;
  const input = {
    id: entry.id,
    matchKey: entryMatchKey(entry),
    fieldValues: entry.fieldValues,
  };
  for (const { level, field } of climbFields(config)) {
    for (const o of outcomes(field, [
      { key: input.matchKey, entries: [input] },
    ]) ?? []) {
      if (o.outcome === "positive") best = Math.max(best, level);
      else if (o.outcome === "failed") failed = true;
    }
  }
  return best > 0 ? `L${best}` : failed ? "Failed" : "None";
}

export function didOf(
  config: ScoutConfig,
  entry: EventEntry | undefined,
): Did | null {
  if (!entry) return null;
  const auto = numberOf(entry.fieldValues[autoFuelCode]);
  const teleop = numberOf(entry.fieldValues[teleopFuelCode]);
  const died = entry.fieldValues[diedCode];
  return {
    fuel: auto === null && teleop === null ? null : (auto ?? 0) + (teleop ?? 0),
    autoFuel: auto,
    teleFuel: teleop,
    climb: climbOf(config, entry),
    died: died === true || died === "true",
  };
}

export function climbCall(planned: string, did: string): ClimbCall {
  if (planned === noClimb) return did === "None" ? "kept" : "changed";
  if (did === planned) return "made";
  return did === "Failed" ? "failed" : "missed";
}

export function decisionLog(input: {
  us: number;
  eventKey: string;
  config: ScoutConfig;
  matches: LogMatch[];
  official: AllianceFuel[];
  rules: EffectiveRules;
  snapshots: BriefSnapshot[];
  debriefs: Debrief[];
  reports: RobotReport[];
  entries: EventEntry[];
  redWin: Map<string, number>;
}): LogRow[] {
  const { us, eventKey, config } = input;
  const rows: LogRow[] = [];
  for (const m of input.matches) {
    if (parseMatchKey(m.key)?.level !== "qm") continue;
    if (m.redScore === null || m.blueScore === null) continue;
    const alliance = m.red.includes(us)
      ? "red"
      : m.blue.includes(us)
        ? "blue"
        : null;
    if (alliance === null) continue;
    const ours = alliance === "red" ? m.redScore : m.blueScore;
    const theirs = alliance === "red" ? m.blueScore : m.redScore;
    const result: Result = ours > theirs ? "W" : ours < theirs ? "L" : "T";
    const matchId = m.key.slice(m.key.indexOf("_") + 1).toLowerCase();
    const detail = input.official.find(
      (a) =>
        a.matchKey.toLowerCase() === m.key.toLowerCase() &&
        a.alliance === alliance,
    );
    const bonuses = input.rules.bonuses.map((b) => ({
      label: b.label,
      rp: b.rp,
      got: detail ? achieved(detail, b) : null,
    }));
    const red = input.redWin.get(m.key.toLowerCase());
    const winBefore =
      red === undefined ? null : alliance === "red" ? red : 1 - red;
    const snapshot = input.snapshots.find(
      (s) => s.eventKey === eventKey && s.matchId === matchId,
    );
    const planned = snapshot?.robots[us] ?? null;
    const entry = input.entries.find(
      (e) => e.teamNumber === us && entryMatchKey(e) === m.key.toLowerCase(),
    );
    const did = didOf(config, entry);
    rows.push({
      key: m.key,
      label: matchLabel(m.key),
      alliance,
      result,
      ours,
      theirs,
      winBefore,
      note:
        result === "W" && winBefore !== null && winBefore < underdog
          ? "won as an underdog"
          : result === "L" && winBefore !== null && winBefore > favourite
            ? "lost as a favourite"
            : "",
      rp:
        (result === "W"
          ? input.rules.win
          : result === "T"
            ? input.rules.tie
            : 0) + bonuses.reduce((sum, b) => sum + (b.got ? b.rp : 0), 0),
      bonuses: bonuses.map(({ label, got }) => ({ label, got })),
      partners: (alliance === "red" ? m.red : m.blue).filter((t) => t !== us),
      planned,
      hasSnapshot: snapshot !== undefined,
      did,
      climbCall: planned && did ? climbCall(planned.climb, did.climb) : null,
      debrief:
        input.debriefs.find(
          (d) => d.eventKey === eventKey && d.matchId === matchId,
        ) ?? null,
      report:
        input.reports.find(
          (r) => r.eventKey === eventKey && r.matchId === matchId,
        ) ?? null,
    });
  }
  return rows;
}

export interface Tally {
  record: { W: number; L: number; T: number };
  debriefed: number;
  plan: Record<"Yes" | "Partly" | "No", number>;
  blockers: [string, number][];
  climbCalls: [ClimbCall, number][];
}

const callOrder: ClimbCall[] = ["made", "failed", "missed", "kept", "changed"];

export function tally(rows: LogRow[]): Tally {
  const record = { W: 0, L: 0, T: 0 };
  const plan = { Yes: 0, Partly: 0, No: 0 };
  const blockers = new Map<string, number>();
  let debriefed = 0;
  for (const r of rows) {
    record[r.result]++;
    const d = r.debrief;
    if (!d) continue;
    if (d.plan !== "") {
      debriefed++;
      plan[d.plan]++;
    }
    for (const b of d.blockers) {
      if (b !== "Nothing") blockers.set(b, (blockers.get(b) ?? 0) + 1);
    }
  }
  return {
    record,
    debriefed,
    plan,
    blockers: [...blockers].sort((a, b) => b[1] - a[1]),
    climbCalls: callOrder
      .map((c): [ClimbCall, number] => [
        c,
        rows.filter((r) => r.climbCall === c).length,
      ])
      .filter(([, n]) => n > 0),
  };
}

export interface QboxVisit {
  key: string;
  label: string;
  about: QboxReason[];
  what: string;
  outcome: QboxOutcome | "";
}

export interface QboxSummary {
  visits: QboxVisit[];
  decided: number;
  changed: number;
  reasons: [QboxReason, number][];
}

export function qboxSummary(rows: LogRow[]): QboxSummary {
  const visits = rows.flatMap((r) =>
    r.debrief?.qbox?.went === "Yes"
      ? [
          {
            key: r.key,
            label: r.label,
            about: r.debrief.qbox.about,
            what: r.debrief.qbox.what,
            outcome: r.debrief.qbox.outcome,
          },
        ]
      : [],
  );
  const settled = visits.filter(
    (v) => v.outcome !== "" && v.outcome !== "Waiting",
  );
  return {
    visits,
    decided: settled.length,
    changed: settled.filter((v) => v.outcome === "Changed").length,
    reasons: qboxReasons
      .map((r): [QboxReason, number] => [
        r,
        visits.filter((v) => v.about.includes(r)).length,
      ])
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1]),
  };
}
