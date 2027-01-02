import { matchOrder } from "../data/matchKey";
import type { AllianceFuel } from "../data/tbaBreakdown";
import { isOpen, type RescoutRequest } from "../rescout/model";
import { scoutClimb } from "../review/suggest";
import type { ScoutConfig, Values } from "../scout/config";
import { slotOf } from "../scout/review";
import type { RemoteEntry } from "../scout/schedule";
import { type AccuracyEntry, scoutOf } from "./opr";
import { season } from "./season";

export const priorOff = 0.08;
export const nameAt = 0.6;
export const minAlliances = 8;
const fallback = { k: 1.15, r: 0.25 };

export type Parts = [number, number];
const parts = [0, 1] as const;

export interface Scale {
  k: number;
  r: number;
}

export interface CheckScale {
  alliances: number;
  ready: boolean;
  parts: [Scale, Scale];
}

export interface Scouted {
  official: Parts;
  robots: Parts[];
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

function median(list: number[]): number {
  const s = [...list].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2
    ? (s[mid] as number)
    : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

export function calibrate(alliances: Scouted[]): CheckScale {
  const counts = (a: Scouted, p: 0 | 1) => a.robots.map((robot) => robot[p]);
  const usable = (p: 0 | 1) =>
    alliances.filter((a) => a.official[p] > 0 && sum(counts(a, p)) > 0);
  const of = (p: 0 | 1): Scale => {
    const ok = usable(p);
    if (ok.length < minAlliances) return fallback;
    const k = median(ok.map((a) => a.official[p] / sum(counts(a, p))));
    const misses = ok.map((a) => {
      const size = Math.hypot(...counts(a, p).map((s) => Math.max(k * s, 10)));
      return Math.abs(a.official[p] - k * sum(counts(a, p))) / size;
    });
    return { k, r: Math.min(0.45, Math.max(0.08, median(misses) / 0.6745)) };
  };
  const ready = usable(1).length >= minAlliances;
  return { alliances: alliances.length, ready, parts: [of(0), of(1)] };
}

export interface Usual {
  mu: number;
  sd: number;
}

export function usual(others: number[], avg: number): Usual {
  const n = others.length;
  const mu = (sum(others) + 2 * avg) / (n + 2);
  const mean = sum(others) / Math.max(1, n);
  const spread =
    n > 1
      ? Math.sqrt(sum(others.map((v) => (v - mean) ** 2)) / (n - 1))
      : 0.6 * avg;
  const sd = Math.max(
    6,
    0.25 * mu,
    Math.hypot(spread, spread / Math.sqrt(Math.max(1, n))),
  );
  return { mu, sd: n < 3 ? sd * 1.4 : sd };
}

const lnNormal = (x: number, mu: number, v: number) =>
  -0.5 * Math.log(2 * Math.PI * v) - (x - mu) ** 2 / (2 * v);

export interface AllianceCheck {
  pOk: number;
  p: number[];
  estimates: number[];
}

export function checkAlliance(
  alliance: Scouted,
  usuals: [Usual, Usual][],
  scale: CheckScale,
): AllianceCheck {
  const stories = [-1, 0, 1, 2].map((bad) => {
    let like = Math.log(bad < 0 ? 1 - 3 * priorOff : priorOff);
    const estimates = alliance.robots.map(() => 0);
    for (const p of parts) {
      const { k, r } = scale.parts[p];
      let total = 0;
      let variance = 2;
      const robots = alliance.robots.map((robot, i) => {
        const { mu, sd } = (usuals[i] as [Usual, Usual])[p];
        const x = robot[p] * k;
        const size = Math.max(mu, Math.sqrt(Math.max(1, mu) * x), 5);
        const s2 = sd * sd;
        const t2 =
          i === bad
            ? Math.max(0.6 * size, 3 * r * size, 8) ** 2
            : Math.max(r * size, 2) ** 2;
        like += lnNormal(x, mu, s2 + t2);
        const v = 1 / (1 / s2 + 1 / t2);
        const m = v * (mu / s2 + x / t2);
        total += m;
        variance += v;
        return { m, v };
      });
      like += lnNormal(alliance.official[p], total, variance);
      robots.forEach(({ m, v }, i) => {
        const shared = (v / variance) * (alliance.official[p] - total);
        estimates[i] = (estimates[i] as number) + Math.max(0, m + shared);
      });
    }
    return { like, estimates };
  });
  const top = Math.max(...stories.map((s) => s.like));
  const weights = stories.map((s) => Math.exp(s.like - top));
  const all = sum(weights);
  const chance = weights.map((w) => w / all);
  return {
    pOk: chance[0] as number,
    p: chance.slice(1),
    estimates: alliance.robots.map((_, i) =>
      sum(stories.map((s, j) => (s.estimates[i] as number) * (chance[j] ?? 0))),
    ),
  };
}

export type Status = "ok" | "off" | "maybe" | "cant";

export const gapMin = 20;

export function allianceOff(scouted: Scouted, scale: CheckScale): boolean {
  const part = (p: 0 | 1) => sum(scouted.robots.map((r) => r[p]));
  const raw = part(0) + part(1);
  const fits = scale.parts[0].k * part(0) + scale.parts[1].k * part(1);
  const real = scouted.official[0] + scouted.official[1];
  return (
    (real - fits >= gapMin && fits < (2 / 3) * real) ||
    (raw - real >= gapMin && raw > 1.25 * real)
  );
}

export function statusOf(
  check: AllianceCheck,
  i: number,
  scouted: Scouted,
  scale: CheckScale,
): Status {
  if (check.p.length === 0 || !allianceOff(scouted, scale)) return "ok";
  const top = check.p.indexOf(Math.max(...check.p));
  const robot = scouted.robots[top] as Parts;
  const sure =
    (check.p[top] as number) >= nameAt &&
    Math.abs(robot[0] + robot[1] - (check.estimates[top] as number)) >= gapMin;
  if (!sure) return "maybe";
  return i === top ? "off" : "ok";
}

export const accuracyOf = (count: number, estimate: number) =>
  count < 5 && estimate < 5
    ? 1
    : Math.min(count, estimate) / Math.max(count, estimate);

export type CheckEntry = AccuracyEntry &
  RemoteEntry & {
    id: string;
    fieldValues: Values;
    scoutName: string;
  };

export interface EntryCheck<E extends CheckEntry = CheckEntry> {
  entry: E;
  matchKey: string;
  alliance: "red" | "blue";
  position: number;
  scout: string;
  status: Status;
  likeliest: boolean;
  chance: number;
  count: number | null;
  estimate: number | null;
  usual: number | null;
  accuracy: number | null;
  official: number | null;
  scouted: number | null;
  climb: { scout: number; official: number } | null;
}

function partsOf(values: Values): Parts | null {
  const raw = season.scoutCodes.map((code) => values[code]);
  if (raw.every((v) => v === null || v === undefined || v === "")) return null;
  const [auto, teleop] = raw.map((v) => Number(v ?? 0));
  return Number.isFinite(auto) && Number.isFinite(teleop)
    ? [auto as number, teleop as number]
    : null;
}

const officialParts = (a: AllianceFuel): Parts | null =>
  a.autoCount === undefined || a.teleopCount === undefined
    ? null
    : [a.autoCount, a.teleopCount];

export function checkEntries<E extends CheckEntry>(
  entries: E[],
  official: AllianceFuel[],
  config: ScoutConfig,
): { scale: CheckScale; checks: EntryCheck<E>[] } {
  const slots = new Map<string, number>();
  const robotMatches = new Map<string, E[]>();
  const atRobot = (match: string, team: number) => `${match}|${team}`;
  for (const entry of entries) {
    const match = entry.tbaMatchKey?.toLowerCase();
    if (!match) continue;
    const slot = slotOf(entry) as string;
    slots.set(slot, (slots.get(slot) ?? 0) + 1);
    const key = atRobot(match, entry.teamNumber);
    robotMatches.set(key, [...(robotMatches.get(key) ?? []), entry]);
  }

  const history = new Map<number, Map<string, Parts>>();
  for (const [key, copies] of robotMatches) {
    const counts = copies.flatMap((e) => {
      const own = partsOf(e.fieldValues);
      return own ? [own] : [];
    });
    if (counts.length === 0) continue;
    const mean = (p: 0 | 1) => sum(counts.map((c) => c[p])) / counts.length;
    const team = (copies[0] as E).teamNumber;
    const match = key.slice(0, key.lastIndexOf("|"));
    const own = history.get(team) ?? new Map<string, Parts>();
    own.set(match, [mean(0), mean(1)]);
    history.set(team, own);
  }

  const alliances = official.map((a) => {
    const match = a.matchKey.toLowerCase();
    const robots = a.teams.map(
      (t) => robotMatches.get(atRobot(match, t)) ?? [],
    );
    const counts = robots.map((copies) => {
      const [only, ...more] = copies;
      return only && more.length === 0 && slots.get(slotOf(only) ?? "") === 1
        ? partsOf(only.fieldValues)
        : null;
    });
    const truth = officialParts(a);
    const scouted: Scouted | null =
      truth && a.teams.length === 3 && counts.every((c) => c !== null)
        ? { official: truth, robots: counts as Parts[] }
        : null;
    return { a, match, robots, scouted, truth };
  });

  const scale = calibrate(alliances.flatMap((x) => x.scouted ?? []));
  const every = [...history.values()].flatMap((own) => [...own.values()]);
  const average = (p: 0 | 1) =>
    (sum(every.map((c) => c[p])) / Math.max(1, every.length)) *
    scale.parts[p].k;
  const avg: Parts = [average(0), average(1)];

  const checks = alliances.flatMap(({ a, match, robots, scouted, truth }) => {
    const usuals = a.teams.map((team): [Usual, Usual] => {
      const others = [...(history.get(team) ?? [])].filter(
        ([key]) => key !== match,
      );
      const of = (p: 0 | 1) =>
        usual(
          others.map(([, c]) => c[p] * scale.parts[p].k),
          avg[p],
        );
      return [of(0), of(1)];
    });
    const check =
      scouted && scale.ready ? checkAlliance(scouted, usuals, scale) : null;
    const likeliest = check ? check.p.indexOf(Math.max(...check.p)) : -1;
    const scoutedTotal = scouted ? sum(scouted.robots.flat()) : null;
    return robots.flatMap((copies, i) =>
      copies.map((entry): EntryCheck<E> => {
        const own = partsOf(entry.fieldValues);
        const count = own ? own[0] + own[1] : null;
        const estimate = check ? (check.estimates[i] as number) : null;
        const [auto, teleop] = usuals[i] as [Usual, Usual];
        const climbed = scoutClimb(config, entry.fieldValues);
        const climb = a.robotClimbs?.[i];
        return {
          entry,
          matchKey: a.matchKey,
          alliance: a.alliance,
          position: i + 1,
          scout: scoutOf(entry) ?? "Unnamed scout",
          status:
            !check || !scouted || entry.addedManually
              ? "cant"
              : statusOf(check, i, scouted, scale),
          likeliest: i === likeliest,
          chance: check ? (check.p[i] as number) : 0,
          count,
          estimate,
          usual: check ? auto.mu + teleop.mu : null,
          accuracy:
            count !== null && estimate !== null
              ? accuracyOf(count, estimate)
              : null,
          official: truth ? truth[0] + truth[1] : null,
          scouted: scoutedTotal,
          climb:
            copies.length === 1 &&
            typeof climb === "number" &&
            climbed !== null &&
            climbed !== climb
              ? { scout: climbed, official: climb }
              : null,
        };
      }),
    );
  });
  return { scale, checks };
}

export const countFlagged = (c: EntryCheck) =>
  c.likeliest && (c.status === "off" || c.status === "maybe");

export function looksFineKey(c: EntryCheck): string {
  const base = `${c.matchKey.toLowerCase()}|${c.alliance}`;
  return countFlagged(c)
    ? `${base}|${c.scouted}`
    : `${base}|climb|${c.entry.teamNumber}|${c.climb?.scout}|${c.climb?.official}`;
}

export function toCheck<E extends CheckEntry>(
  checks: EntryCheck<E>[],
  requests: RescoutRequest[],
  entries: RemoteEntry[],
  fine: ReadonlySet<string>,
): { open: EntryCheck<E>[]; asked: EntryCheck<E>[] } {
  const redo = new Set(
    requests.flatMap((r) =>
      r.reason === "redo" && r.replaceEntryId && isOpen(r, entries)
        ? [r.replaceEntryId]
        : [],
    ),
  );
  const rows = checks
    .filter((c) => countFlagged(c) || c.climb)
    .sort(
      (a, b) =>
        Number(countFlagged(b)) - Number(countFlagged(a)) ||
        Number(b.status === "off") - Number(a.status === "off") ||
        b.chance - a.chance ||
        matchOrder(a.matchKey) - matchOrder(b.matchKey),
    );
  return {
    open: rows.filter(
      (c) => !redo.has(c.entry.id) && !fine.has(looksFineKey(c)),
    ),
    asked: rows.filter((c) => redo.has(c.entry.id)),
  };
}
