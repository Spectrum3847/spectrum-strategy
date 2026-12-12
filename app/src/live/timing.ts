import type { ScheduledMatch } from "../scout/schedule";
import type { NexusSnapshot, NexusStatus } from "./nexus";

export type Checkpoint = "prep" | "queue" | "onDeck" | "onField" | "start";

export const checkpoints: { key: Checkpoint; label: string }[] = [
  { key: "prep", label: "Start prep" },
  { key: "queue", label: "Queue" },
  { key: "onDeck", label: "On deck" },
  { key: "onField", label: "On field" },
  { key: "start", label: "Start" },
];

export interface MatchTiming {
  source: "nexus" | "tba";
  status: NexusStatus | null;
  times: Record<Checkpoint, number | null>;
  behindMin: number | null;
  asOf: number | null;
  started: boolean;
}

const minute = 60_000;
const defaultCycle = 7 * minute;
const cycleMin = 3 * minute;
const cycleMax = 20 * minute;
const cycleSample = 11;

export const PREP_AHEAD = 5;

export function cycleMs(schedule: ScheduledMatch[]): number {
  const starts = schedule
    .filter((m) => typeof m.actualTime === "number")
    .map((m) => (m.actualTime as number) * 1000)
    .sort((a, b) => a - b)
    .slice(-cycleSample);
  const gaps = starts
    .slice(1)
    .map((t, i) => t - (starts[i] as number))
    .filter((g) => g >= cycleMin && g <= cycleMax)
    .sort((a, b) => a - b);
  return gaps.length >= 3
    ? (gaps[Math.floor(gaps.length / 2)] as number)
    : defaultCycle;
}

const offsets = { queue: 3, onDeck: 1.5, onField: 0.5 };

const seconds = (v: number | null | undefined) =>
  typeof v === "number" ? v * 1000 : null;

function prepTime(
  match: ScheduledMatch,
  start: number | null,
  schedule: ScheduledMatch[],
  nexus: NexusSnapshot | null,
): number | null {
  if (match.compLevel === "qm") {
    const n = match.matchNumber - PREP_AHEAD;
    const fromFeed = nexus?.matches.find((m) => m.qual === n)?.times.start;
    if (typeof fromFeed === "number") return fromFeed;
    const earlier = schedule.find(
      (m) => m.compLevel === "qm" && m.matchNumber === n,
    );
    const tba = seconds(earlier?.actualTime ?? earlier?.predictedTime);
    if (tba !== null) return tba;
  }
  return start === null ? null : start - PREP_AHEAD * cycleMs(schedule);
}

function fromNexus(
  match: ScheduledMatch,
  nexus: NexusSnapshot,
  schedule: ScheduledMatch[],
): MatchTiming | null {
  if (match.compLevel !== "qm") return null;
  const found = nexus.matches.find((m) => m.qual === match.matchNumber);
  if (!found || (found.times.start === null && found.times.queue === null)) {
    return null;
  }
  const t = found.times;
  const published = t.scheduledStart ?? seconds(match.time);
  return {
    source: "nexus",
    status: found.status,
    times: {
      prep: prepTime(match, t.start, schedule, nexus),
      queue: t.queue,
      onDeck: t.onDeck,
      onField: t.onField,
      start: t.start,
    },
    behindMin:
      published !== null && t.start !== null
        ? (t.start - published) / minute
        : null,
    asOf: nexus.asOf,
    started: t.actualStart !== null,
  };
}

export function matchTiming(
  match: ScheduledMatch,
  schedule: ScheduledMatch[],
  nexus: NexusSnapshot | null,
): MatchTiming | null {
  const live = nexus ? fromNexus(match, nexus, schedule) : null;
  if (live) return live;
  const start = seconds(match.predictedTime ?? match.time);
  if (start === null) return null;
  const cycle = cycleMs(schedule);
  const predicted = seconds(match.predictedTime);
  const published = seconds(match.time);
  return {
    source: "tba",
    status: null,
    times: {
      prep: prepTime(match, start, schedule, null),
      queue: start - offsets.queue * cycle,
      onDeck: start - offsets.onDeck * cycle,
      onField: start - offsets.onField * cycle,
      start,
    },
    behindMin:
      predicted !== null && published !== null
        ? (predicted - published) / minute
        : null,
    asOf: null,
    started: typeof match.actualTime === "number",
  };
}

const statusStep: Record<NexusStatus, number> = {
  "Queuing soon": -1,
  "Now queuing": 1,
  "On deck": 2,
  "On field": 3,
};

export const startedStep = checkpoints.length - 1;

export const inPrepWindow = (step: number) => step >= 0 && step < startedStep;

export interface Phase {
  step: number;
  next: Checkpoint | null;
  until: number | null;
}

export function phase(t: MatchTiming, now: number): Phase {
  let step = -1;
  if (t.started) step = startedStep;
  else if (t.status) {
    const prep = t.times.prep;
    const prepared = prep !== null && now >= prep ? 0 : -1;
    step = Math.max(prepared, statusStep[t.status]);
  } else {
    checkpoints.forEach((c, i) => {
      const at = t.times[c.key];
      if (c.key !== "start" && at !== null && now >= at) step = i;
    });
  }
  const next = checkpoints[step + 1]?.key ?? null;
  const at = next === null ? null : t.times[next];
  return { step, next, until: at === null ? null : at - now };
}

export function countdown(ms: number | null): string {
  if (ms === null) return "unknown";
  if (ms <= 0) return "now";
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function fieldLine(behindMin: number | null): string | null {
  if (behindMin === null) return null;
  const minutes = Math.round(Math.abs(behindMin));
  if (Math.abs(behindMin) < 1.5) return "Field on schedule";
  return `Field ${minutes} minutes ${behindMin > 0 ? "behind" : "ahead of"} schedule`;
}
