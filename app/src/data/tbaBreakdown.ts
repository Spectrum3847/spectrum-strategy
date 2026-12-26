import { tbaGet } from "../scout/tba";
import { isRecord } from "./raw";

export interface AllianceFuel {
  matchKey: string;
  alliance: "red" | "blue";
  teams: number[];
  count: number;
  autoCount?: number;
  teleopCount?: number;
  climbPoints?: number;
  foulPoints?: number;
  foulCount?: number;
  techFoulCount?: number;
  robotClimbs?: Array<number | null>;
  flags?: Record<string, boolean>;
}

const teamNumber = (key: unknown) => {
  const n = Number(String(key).replace(/^frc/, ""));
  return Number.isInteger(n) && n > 0 ? n : null;
};

function pick(root: unknown, path: readonly string[]): unknown {
  let at = root;
  for (const step of path) {
    if (!isRecord(at)) return undefined;
    at = at[step];
  }
  return at;
}

const finite = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

function climbPoints(breakdown: unknown): number | null {
  if (!isRecord(breakdown)) return null;
  const found = Object.entries(breakdown).flatMap(([key, value]) =>
    /tower|climb|endgame/i.test(key) &&
    /points/i.test(key) &&
    finite(value) !== null
      ? [{ key, value: value as number }]
      : [],
  );
  if (found.length === 0) return null;
  const total = found.find((f) => /^total/i.test(f.key));
  return total ? total.value : found.reduce((sum, f) => sum + f.value, 0);
}

function climbLevel(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (/^(none|no|failed|park|parked)$/i.test(text)) return 0;
  const level = /^(?:level|l)?\s*([0-3])$/i.exec(text);
  return level ? Number(level[1]) : null;
}

function robotClimbs(breakdown: unknown): Array<number | null> | null {
  if (!isRecord(breakdown)) return null;
  const found = [1, 2, 3].map((robot) => {
    const levels = new Set(
      Object.entries(breakdown).flatMap(([key, value]) => {
        const named =
          key.toLowerCase().endsWith(`robot${robot}`) &&
          /endgame|tower|climb/i.test(key) &&
          !/auto/i.test(key);
        const level = named ? climbLevel(value) : null;
        return level === null ? [] : [level];
      }),
    );
    return levels.size === 1 ? ([...levels][0] ?? null) : null;
  });
  return found.some((level) => level !== null) ? found : null;
}

function flagsOf(breakdown: unknown): Record<string, boolean> | null {
  if (!isRecord(breakdown)) return null;
  const flags = Object.entries(breakdown).filter(
    (entry): entry is [string, boolean] => typeof entry[1] === "boolean",
  );
  return flags.length === 0 ? null : Object.fromEntries(flags);
}

export interface PartPaths {
  auto?: readonly string[];
  teleop?: readonly string[];
}

const whole = (v: unknown) => {
  const n = finite(v);
  return n === null ? null : Math.trunc(n);
};

export function parseAllianceCounts(
  raw: unknown,
  path: readonly string[],
  parts: PartPaths = {},
): AllianceFuel[] {
  if (!Array.isArray(raw)) return [];
  const out: AllianceFuel[] = [];
  for (const m of raw) {
    if (!isRecord(m) || typeof m.key !== "string") continue;
    const alliances = isRecord(m.alliances) ? m.alliances : {};
    const breakdown = isRecord(m.score_breakdown) ? m.score_breakdown : {};
    for (const side of ["red", "blue"] as const) {
      const count = pick(breakdown[side], path);
      if (typeof count !== "number" || !Number.isFinite(count)) continue;
      const alliance = alliances[side];
      const keys =
        isRecord(alliance) && Array.isArray(alliance.team_keys)
          ? alliance.team_keys
          : [];
      const own = breakdown[side];
      const detail = isRecord(own) ? own : {};
      const extra = {
        autoCount: parts.auto ? whole(pick(own, parts.auto)) : null,
        teleopCount: parts.teleop ? whole(pick(own, parts.teleop)) : null,
        climbPoints: climbPoints(own),
        foulPoints: finite(detail.foulPoints),
        foulCount: finite(detail.foulCount),
        techFoulCount: finite(detail.techFoulCount),
        flags: flagsOf(own),
        robotClimbs: robotClimbs(own),
      };
      out.push({
        matchKey: m.key,
        alliance: side,
        teams: keys.map(teamNumber).filter((n): n is number => n !== null),
        count: Math.trunc(count),
        ...Object.fromEntries(
          Object.entries(extra).filter(([, value]) => value !== null),
        ),
      });
    }
  }
  return out;
}

export async function fetchAllianceCounts(
  eventKey: string,
  apiKey: string,
  path: readonly string[],
  parts: PartPaths = {},
  fetcher: typeof fetch = fetch,
): Promise<AllianceFuel[]> {
  const raw = await tbaGet(
    `/event/${encodeURIComponent(eventKey)}/matches`,
    apiKey,
    fetcher,
  );
  return parseAllianceCounts(raw, path, parts);
}
