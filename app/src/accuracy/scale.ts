import { matchOrder, parseMatchKey } from "../data/matchKey";
import type { AllianceFuel } from "../data/tbaBreakdown";
import type { Values } from "../scout/config";
import { season } from "./season";

export const minAlliances = 10;
export const minScale = 0.8;
export const maxScale = 1.4;
export const lowCapture = 0.75;
export const recentMatches = 10;

export interface ScaleEntry {
  tbaMatchKey: string | null;
  teamNumber: number;
  fieldValues: Values;
}

export interface AllianceCapture {
  matchKey: string;
  scouted: number;
  official: number;
}

export interface FuelScale {
  k: number;
  alliances: number;
}

function countOf(values: Values): number | null {
  let sum = 0;
  let seen = false;
  for (const code of season.scoutCodes) {
    const raw = values[code];
    const n =
      typeof raw === "number"
        ? raw
        : typeof raw === "string" && raw.trim() !== ""
          ? Number(raw)
          : Number.NaN;
    if (!Number.isFinite(n)) continue;
    sum += n;
    seen = true;
  }
  return seen ? sum : null;
}

export function allianceCaptures(
  official: AllianceFuel[],
  entries: ScaleEntry[],
): AllianceCapture[] {
  const byMatch = new Map<string, Map<number, number[]>>();
  for (const entry of entries) {
    const key = entry.tbaMatchKey?.trim().toLowerCase() ?? "";
    const count = countOf(entry.fieldValues);
    if (key === "" || count === null) continue;
    const teams = byMatch.get(key) ?? new Map<number, number[]>();
    teams.set(entry.teamNumber, [
      ...(teams.get(entry.teamNumber) ?? []),
      count,
    ]);
    byMatch.set(key, teams);
  }
  const out: AllianceCapture[] = [];
  for (const alliance of official) {
    const teams = byMatch.get(alliance.matchKey.toLowerCase());
    if (!teams || alliance.teams.length !== 3) continue;
    let scouted = 0;
    let complete = true;
    for (const team of alliance.teams) {
      const counts = teams.get(team);
      if (!counts) {
        complete = false;
        break;
      }
      scouted += counts.reduce((a, b) => a + b, 0) / counts.length;
    }
    if (complete) {
      out.push({
        matchKey: alliance.matchKey,
        scouted,
        official: alliance.count,
      });
    }
  }
  return out;
}

export function fuelScale(captures: AllianceCapture[]): FuelScale | null {
  if (captures.length < minAlliances) return null;
  const official = captures.reduce((sum, c) => sum + c.official, 0);
  const scouted = captures.reduce((sum, c) => sum + c.scouted, 0);
  if (scouted <= 0 || official <= 0) return null;
  return {
    k: Math.min(maxScale, Math.max(minScale, official / scouted)),
    alliances: captures.length,
  };
}

export function scaleBefore(
  captures: AllianceCapture[],
  matchKey: string,
): FuelScale | null {
  const at = matchOrder(matchKey);
  return fuelScale(captures.filter((c) => matchOrder(c.matchKey) < at));
}

export function scaleNote(scale: FuelScale | null): string | null {
  if (!scale || Math.abs(scale.k - 1) < 0.01) return null;
  return `scaled x${scale.k.toFixed(2)} from ${scale.alliances} alliances`;
}

const qualNumber = (key: string) => {
  const ref = parseMatchKey(key);
  return ref?.level === "qm" ? ref.number : null;
};

export function lowCaptureCount(
  captures: AllianceCapture[],
  official: AllianceFuel[],
): number {
  const last = Math.max(0, ...official.map((a) => qualNumber(a.matchKey) ?? 0));
  return captures.filter((c) => {
    const n = qualNumber(c.matchKey);
    return (
      n !== null &&
      n > last - recentMatches &&
      c.official > 0 &&
      c.scouted / c.official < lowCapture
    );
  }).length;
}
