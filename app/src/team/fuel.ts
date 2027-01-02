import type { EventEntry } from "../data/parse";
import {
  allFields,
  flatten,
  labelForStored,
  type ScoutConfig,
  type ScoutField,
} from "../scout/config";
import {
  entryMatchKey,
  groupByMatch,
  iqm,
  type MatchGroup,
  mean,
  numberOf,
  perMatch,
  sd,
} from "./stats";

const autoFuelCode = "autoFuelScored";
const teleopFuelCode = "teleopFuelScored";

export interface Samples {
  n: number;
  mean: number;
  iqm: number;
  max: number;
  sd: number | null;
}

export interface FuelStats {
  auto: Samples | null;
  teleop: Samples | null;
}

const matchGroups = (entries: EventEntry[]) =>
  groupByMatch(
    entries.map((e) => ({
      id: e.id,
      matchKey: entryMatchKey(e),
      fieldValues: e.fieldValues,
    })),
  );

function samples(groups: MatchGroup[], code: string): Samples | null {
  const values = [...perMatch(code, groups).values()];
  if (values.length === 0) return null;
  return {
    n: values.length,
    mean: mean(values),
    iqm: iqm(values),
    max: Math.max(...values),
    sd: values.length < 2 ? null : sd(values),
  };
}

export function fuelStats(entries: EventEntry[]): FuelStats {
  const groups = matchGroups(entries);
  return {
    auto: samples(groups, autoFuelCode),
    teleop: samples(groups, teleopFuelCode),
  };
}

export function playedMatches(entries: EventEntry[]): number {
  const groups = matchGroups(entries);
  const auto = perMatch(autoFuelCode, groups);
  const teleop = perMatch(teleopFuelCode, groups);
  const absent = ({ fieldValues }: MatchGroup["entries"][number]) =>
    !numberOf(fieldValues[autoFuelCode]) &&
    !numberOf(fieldValues[teleopFuelCode]) &&
    Object.values(fieldValues).some(
      (v) => typeof v === "string" && flatten(v) === "noshow",
    );
  return groups.filter(
    (g) =>
      auto.has(g.key) &&
      teleop.has(g.key) &&
      g.entries.filter(absent).length * 2 <= g.entries.length,
  ).length;
}

export const successLabels = new Set([
  "Outpost",
  "Middle",
  "Depot",
  "Successful",
]);

export const climbField = (
  config: ScoutConfig,
  code: string,
): ScoutField | null => allFields(config).find((f) => f.code === code) ?? null;

export function anyClimb(
  entries: EventEntry[],
  field: ScoutField | null,
): boolean {
  if (!field) return false;
  return entries.some((e) => {
    const raw = e.fieldValues[field.code];
    return (
      raw !== undefined &&
      raw !== null &&
      successLabels.has(labelForStored(field, raw))
    );
  });
}
