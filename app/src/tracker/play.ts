import type { TeamData, TrackerData, ZoneShare } from "./data";

export const zonePhases = [
  { key: "auto", label: "Auto" },
  { key: "transition", label: "Transition" },
  { key: "hub active", label: "Own hub on" },
  { key: "hub inactive", label: "Own hub off" },
  { key: "endgame", label: "Endgame" },
] as const;

export interface ZoneRow {
  label: string;
  own: number;
  neutral: number;
  opp: number;
}

export function zoneRows(team: TeamData): ZoneRow[] {
  return zonePhases.flatMap(({ key, label }) => {
    const share: ZoneShare | undefined = team.zoneTime[key];
    return share
      ? [{ label, own: share[0], neutral: share[1], opp: share[2] }]
      : [];
  });
}

export function rankOf(
  data: TrackerData,
  team: number,
  figure: (t: TeamData) => number | null,
): { rank: number; of: number } | null {
  const mine = data.teams.get(team);
  const value = mine ? figure(mine) : null;
  if (value === null) return null;
  const all = [...data.teams.values()].flatMap((t) => figure(t) ?? []);
  return { rank: all.filter((v) => v > value).length + 1, of: all.length };
}
