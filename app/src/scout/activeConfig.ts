import { readCache } from "../data/cache";
import {
  bundledConfig,
  configCacheKey,
  resolveConfig,
} from "../data/formConfig";
import type { ScoutConfig } from "./config";

export function cachedMatchConfig(season: number): ScoutConfig {
  return resolveConfig(bundledConfig("scout", season), [
    readCache<string>(configCacheKey("scout", season)),
  ]);
}
