import type { TeamData, TrackerData } from "./data";
import { overlapOf } from "./heat";
import { mapOf } from "./overlap";

export const trackerKeys = [
  "cycles",
  "neutral",
  "trench",
  "near",
  "dead",
  "overlap",
  "autoDone",
] as const;
export type TrackerKey = (typeof trackerKeys)[number];

export const isTrackerKey = (key: string): key is TrackerKey =>
  (trackerKeys as readonly string[]).includes(key);

export interface TrackerDef {
  label: string;
  help: string;
  descending: boolean;
  format: (v: number) => string;
}

const percent = (v: number) => `${Math.round(v * 100)}%`;

export const trackerDefs: Record<TrackerKey, TrackerDef> = {
  cycles: {
    label: "Cycles per match (tracker)",
    help: "Trips back to the own hub per match, from the robot's tracked paths.",
    descending: true,
    format: (v) => v.toFixed(1),
  },
  neutral: {
    label: "Neutral zone time (tracker)",
    help: "Share of the match spent in the neutral zone.",
    descending: true,
    format: percent,
  },
  trench: {
    label: "Trench use (tracker)",
    help: "Share of field crossings through the trench, the rest go over the bump.",
    descending: true,
    format: percent,
  },
  near: {
    label: "Near opponents (tracker)",
    help: "Share of tracked matches where the robot stayed near one opponent for long stretches. Possible defense only: it does not say whether it worked.",
    descending: true,
    format: percent,
  },
  dead: {
    label: "Stuck or dead (tracker)",
    help: "Matches where the robot sat still for a long time while seen. Fewer is better.",
    descending: false,
    format: (v) => String(v),
  },
  overlap: {
    label: "Teleop overlap with us (tracker)",
    help: "Share of teleop time in the same 0.5 m squares as our robot. Lower means it plays other areas.",
    descending: false,
    format: percent,
  },
  autoDone: {
    label: "Auto completed (tracker)",
    help: "Share of judged autos the tracker saw completed, over every routine.",
    descending: true,
    format: percent,
  },
};

const share = (part: number, whole: number) =>
  whole > 0 ? part / whole : null;

const ofTeam: Record<
  Exclude<TrackerKey, "overlap">,
  (t: TeamData) => number | null
> = {
  cycles: (t) => t.move?.cyclesPerMatch ?? null,
  neutral: (t) => t.neutralShare,
  trench: (t) =>
    t.lanes ? share(t.lanes.trench, t.lanes.trench + t.lanes.bump) : null,
  near: (t) => share(t.nearOpp.length, t.matches ?? 0),
  dead: (t) => t.dead.length,
  autoDone: (t) =>
    share(
      t.routines.reduce((n, r) => n + r.completed, 0),
      t.routines.reduce((n, r) => n + r.judged, 0),
    ),
};

export function keyAvailable(
  data: TrackerData,
  key: TrackerKey,
  us: number | null,
): boolean {
  return (
    key !== "overlap" || (us !== null && mapOf(data, us, "teleop") !== null)
  );
}

export const availableKeys = (
  data: TrackerData,
  us: number | null,
): TrackerKey[] => trackerKeys.filter((k) => keyAvailable(data, k, us));

export function trackerFigure(
  data: TrackerData,
  key: TrackerKey,
  us: number | null,
): (team: number) => number | null {
  if (key === "overlap") {
    const mine = us === null ? null : mapOf(data, us, "teleop");
    return (team) => {
      const theirs = mine && team !== us ? mapOf(data, team, "teleop") : null;
      return mine && theirs ? overlapOf(mine, theirs) : null;
    };
  }
  const read = ofTeam[key];
  return (team) => {
    const info = data.teams.get(team);
    return info ? read(info) : null;
  };
}

export function orderTeams(
  teams: number[],
  key: TrackerKey,
  figure: (team: number) => number | null,
  reversed: boolean,
): number[] {
  const flip = trackerDefs[key].descending !== reversed;
  return teams
    .map((team, at) => ({ team, at, value: figure(team) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) {
        return a.value === b.value ? a.at - b.at : a.value === null ? 1 : -1;
      }
      return (flip ? b.value - a.value : a.value - b.value) || a.at - b.at;
    })
    .map((x) => x.team);
}
