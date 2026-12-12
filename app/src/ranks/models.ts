import type { EventEntry } from "../data/parse";
import { climbFields, season } from "../match/recommend";
import { autoClimbCode } from "../match/robots";
import { teamForecast } from "../match/whatIf";
import type { ScoutConfig } from "../scout/config";
import { climbField } from "../team/fuel";
import {
  entryMatchKey,
  groupByMatch,
  type MatchGroup,
  outcomes,
} from "../team/stats";
import type { RobotModel } from "./simulate";

export const defaultFuel = 20;
export const fullWeightEntries = 6;
const towerPrior = 2;

export function towerPerMatch(
  config: ScoutConfig,
  groups: MatchGroup[],
): number[] {
  const made = new Map<string, number>(groups.map((g) => [g.key, 0]));
  const addMade = (field: Parameters<typeof outcomes>[0], points: number) => {
    for (const o of outcomes(field, groups) ?? []) {
      if (o.outcome === "positive") {
        made.set(o.key, Math.max(made.get(o.key) ?? 0, points));
      }
    }
  };
  for (const { level, field } of climbFields(config)) {
    addMade(field, level * season.levelPoints);
  }
  const auto = climbField(config, autoClimbCode);
  const autoMade = new Set<string>();
  if (auto) {
    for (const o of outcomes(auto, groups) ?? []) {
      if (o.outcome === "positive") autoMade.add(o.key);
    }
  }
  return groups.map(
    (g) =>
      (made.get(g.key) ?? 0) +
      (autoMade.has(g.key) ? season.autoClimbPoints : 0),
  );
}

function distribution(values: number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return counts;
}

export function buildModels(
  config: ScoutConfig,
  entries: EventEntry[],
  teams: number[],
  k = 1,
): Map<number, RobotModel> {
  const byTeam = new Map<number, EventEntry[]>(teams.map((t) => [t, []]));
  for (const entry of entries) byTeam.get(entry.teamNumber)?.push(entry);
  const forecasts = new Map(
    teams.map((t) => [t, teamForecast(t, byTeam.get(t) ?? [], k)]),
  );
  const known = [...forecasts.values()].flatMap((f) => (f ? [f.mean] : []));
  const average = known.length
    ? known.reduce((a, b) => a + b, 0) / known.length
    : defaultFuel;

  const towers = new Map(
    teams.map((t) => {
      const inputs = (byTeam.get(t) ?? []).map((e) => ({
        id: e.id,
        matchKey: entryMatchKey(e),
        fieldValues: e.fieldValues,
      }));
      return [t, towerPerMatch(config, groupByMatch(inputs))] as const;
    }),
  );
  const event = distribution([...towers.values()].flat());
  const eventN = [...event.values()].reduce((a, b) => a + b, 0);

  return new Map(
    teams.map((team): [number, RobotModel] => {
      const forecast = forecasts.get(team);
      const weight = forecast
        ? Math.min(1, forecast.entries / fullWeightEntries)
        : 0;
      const fuelMean = forecast
        ? weight * forecast.mean + (1 - weight) * average
        : average;
      const fuelSd = forecast
        ? Math.max(4, forecast.sd)
        : Math.max(8, average * 0.5);
      const strengthSd = forecast
        ? fuelSd / Math.sqrt(forecast.entries)
        : fuelSd * 0.7;
      const own = towers.get(team) ?? [];
      const counts = distribution(own);
      if (eventN > 0) {
        for (const [value, n] of event) {
          counts.set(
            value,
            (counts.get(value) ?? 0) + (towerPrior * n) / eventN,
          );
        }
      }
      const total = own.length + (eventN > 0 ? towerPrior : 0);
      const tower: [number, number][] =
        total > 0
          ? [...counts]
              .sort((a, b) => a[0] - b[0])
              .map(([v, n]) => [v, n / total])
          : [[0, 1]];
      return [team, { fuelMean, fuelSd, strengthSd, tower }];
    }),
  );
}
