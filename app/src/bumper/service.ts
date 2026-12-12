import { useEffect, useSyncExternalStore } from "react";
import { readCache, writeCache } from "../data/cache";
import { fetchPhoto } from "../photos/service";
import type { PhotoSource } from "../photos/useSrc";
import { type CheckJob, createChecker } from "./check";
import { type BumperLine, type BumperResult, bumperLine } from "./result";
import { createResultStore } from "./store";

const storeKey = "ss.device.bumper";

const store = createResultStore({
  load: () => readCache<Record<string, BumperResult>>(storeKey) ?? {},
  save: (table) => writeCache(storeKey, table),
});

const checker = createChecker({
  store,
  run: async (blob, team, teams) =>
    (await import("./engine")).runBumper(blob, team, teams),
  available: (teams) => typeof WebAssembly === "object" && teams.length >= 2,
});

export const startBumperCheck = (job: CheckJob) => checker.check(job);

if (typeof window !== "undefined") {
  window.addEventListener("online", () => checker.retryFailed());
}

async function blobOf(source: PhotoSource): Promise<Blob | null> {
  if ("blob" in source) return source.blob;
  const found = await fetchPhoto(source.key);
  if (found.type !== "ok") return null;
  return (await fetch(found.url)).blob();
}

export interface BumperTarget {
  ids: readonly string[];
  team: number;
  teams: readonly number[];
  source: PhotoSource;
  showsBumper: boolean;
}

export function useBumperLine(
  target: BumperTarget,
  check: boolean,
): BumperLine | null {
  useSyncExternalStore(store.subscribe, store.version);
  const { ids, team, teams, source } = target;
  const idKey = ids.join("|");
  const teamsKey = teams.join(",");
  const sourceKey = "blob" in source ? source.blob : source.key;
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed by value
  useEffect(() => {
    store.adopt(ids);
    if (check) {
      void startBumperCheck({ ids, team, teams, blob: () => blobOf(source) });
    }
  }, [check, idKey, team, teamsKey, sourceKey]);
  return bumperLine(store.get(ids), checker.busy(ids), target.showsBumper);
}
