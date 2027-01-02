import { useMemo } from "react";
import { useAuth } from "../auth/AuthProvider";
import type { ScoutConfig } from "../scout/config";
import { watchScoutConfig } from "../scout/remote";
import { readCache, writeCache } from "./cache";
import {
  bundledConfig,
  type ConfigKind,
  configCacheKey,
  configDocId,
  replacesCached,
  resolveConfig,
} from "./formConfig";
import { watchFormConfig } from "./remote";
import { createStore, storeFor, useStore } from "./store";

export function useSeasonConfig(kind: ConfigKind, season: number): ScoutConfig {
  const signedIn = useAuth().status === "signed-in";
  const docId = configDocId(kind, season);
  const cacheKey = configCacheKey(kind, season);
  const watch = kind === "scout" ? watchScoutConfig : watchFormConfig;
  const store = signedIn
    ? storeFor(`config:${docId}`, () =>
        createStore<string | null>(null, (set) =>
          watch(docId, (json) => {
            if (replacesCached(readCache<string>(cacheKey), json)) {
              writeCache(cacheKey, json);
            }
            set(json);
          }),
        ),
      )
    : null;
  const remote = useStore(store, null);
  return useMemo(
    () =>
      resolveConfig(bundledConfig(kind, season), [
        readCache<string>(cacheKey),
        remote,
      ]),
    [kind, season, cacheKey, remote],
  );
}
