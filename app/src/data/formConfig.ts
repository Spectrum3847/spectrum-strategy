import bundledPit from "../../../assets/pit_scout_config_default.json";
import bundledPrescout from "../../../assets/prescout_config_default.json";
import bundledScout from "../../../assets/scout_config_default.json";
import { parseConfig, pickConfig, type ScoutConfig } from "../scout/config";
import { seasonOf } from "../settings/events";

export type FormKind = "pit" | "prescout";
export type ConfigKind = "scout" | FormKind;

const unsuffixedSeason = 2026;

export const bundledDocs: Partial<
  Record<number, Record<ConfigKind, Record<string, unknown>>>
> = {
  2026: { scout: bundledScout, pit: bundledPit, prescout: bundledPrescout },
};

const shipped = Object.keys(bundledDocs).map(Number);
const newestSeason = Math.max(...shipped);
const firstSeason = Math.min(...shipped);
const formSeason = (season: number) => Math.max(season, firstSeason);

export const configSeason = (eventKey: string) =>
  formSeason(seasonOf(eventKey) ?? newestSeason);

export const recordSeason = (eventKey: string) =>
  formSeason(seasonOf(eventKey) ?? unsuffixedSeason);

export const ofSeason = <T extends { eventKey: string }>(
  records: T[],
  eventKey: string,
) => {
  const season = configSeason(eventKey);
  return records.filter((r) => recordSeason(r.eventKey) === season);
};

const docNames = {
  scout: "scoutConfig",
  pit: "pitScoutConfig",
  prescout: "prescoutConfig",
} as const;

const cacheNames = {
  scout: "ss.scout.config",
  pit: "ss.config.pit",
  prescout: "ss.config.prescout",
} as const;

const suffix = (season: number) =>
  season === unsuffixedSeason ? "" : `-${season}`;

export const configDocId = (kind: ConfigKind, season: number) =>
  `${docNames[kind]}${suffix(season)}`;

export const configCacheKey = (kind: ConfigKind, season: number) =>
  `${cacheNames[kind]}${suffix(season)}`;

export function bundledConfig(kind: ConfigKind, season: number): ScoutConfig {
  const doc = bundledDocs[season]?.[kind];
  return parseConfig(doc ?? { sections: [] });
}

export const hasForm = (config: ScoutConfig) => config.sections.length > 0;

export function resolveConfig(
  bundled: ScoutConfig,
  copies: (string | null)[],
): ScoutConfig {
  let active = bundled;
  for (const json of copies) {
    if (!json) continue;
    try {
      active = pickConfig(active, parseConfig(json));
    } catch {
    }
  }
  return active;
}

export function replacesCached(cached: string | null, incoming: string) {
  let next: ScoutConfig;
  try {
    next = parseConfig(incoming);
  } catch {
    return false;
  }
  if (!cached) return true;
  try {
    return pickConfig(parseConfig(cached), next) === next;
  } catch {
    return true;
  }
}
