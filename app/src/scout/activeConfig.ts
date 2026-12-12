import bundled from "../../../assets/scout_config_default.json";
import { parseConfig, pickConfig, type ScoutConfig } from "./config";
import { configCache } from "./local";

export function cachedMatchConfig(): ScoutConfig {
  let active = parseConfig(bundled);
  const cached = configCache.get();
  if (cached) {
    try {
      active = pickConfig(active, parseConfig(cached));
    } catch {
    }
  }
  return active;
}
