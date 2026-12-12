import { pairIssues } from "./contacts";
import type { TrackerData } from "./data";
import { robotOf } from "./plan";
import { trackerFigure } from "./rankBy";
import { optionsOf } from "./routines";

export interface WithUs {
  overlap: number | null;
  lowerThan: number | null;
  of: number;
  autos: { ok: number; of: number } | null;
}

export function autoFit(
  data: TrackerData,
  team: number,
  us: number,
): { ok: number; of: number } | null {
  if (team === us) return null;
  const mine = optionsOf(data, us);
  const theirs = optionsOf(data, team);
  if (mine.length === 0 || theirs.length === 0) return null;
  const clean = (a: (typeof mine)[number], b: (typeof mine)[number]) =>
    pairIssues(data, [
      robotOf(data, us, "blue", a),
      robotOf(data, team, "blue", b),
    ]).length === 0;
  const ok = theirs.filter((o) => mine.some((m) => clean(m, o))).length;
  return { ok, of: theirs.length };
}

export function withUs(
  data: TrackerData,
  team: number,
  us: number | null,
): WithUs | null {
  if (us === null || team === us) return null;
  const figure = trackerFigure(data, "overlap", us);
  const others = [...data.teams.keys()]
    .filter((t) => t !== team)
    .flatMap((t) => figure(t) ?? []);
  if (others.length === 0 || !data.teams.has(team)) return null;
  const mine = figure(team);
  return {
    overlap: mine,
    lowerThan:
      mine === null
        ? null
        : others.filter((v) => v > mine).length / others.length,
    of: others.length,
    autos: autoFit(data, team, us),
  };
}
