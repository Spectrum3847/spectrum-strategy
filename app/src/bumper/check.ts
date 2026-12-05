import { type BumperResult, isCurrent } from "./result";
import type { ResultStore } from "./store";

export interface CheckJob {
  ids: readonly string[];
  team: number;
  teams: readonly number[];
  blob(): Promise<Blob | null> | Blob | null;
}

export interface CheckerDeps {
  store: ResultStore;
  run(
    blob: Blob,
    team: number,
    teams: readonly number[],
  ): Promise<BumperResult>;
  available(teams: readonly number[]): boolean;
  now?: () => number;
}

export const retryAfterMs = 60_000;

export function createChecker(deps: CheckerDeps) {
  const now = deps.now ?? Date.now;
  const pending = new Set<string>();
  const failed = new Map<string, number>();
  let chain: Promise<void> = Promise.resolve();
  const any = (set: Set<string>, ids: readonly string[]) =>
    ids.some((i) => set.has(i));
  const failedRecently = (ids: readonly string[]) =>
    ids.some(
      (i) => now() - (failed.get(i) ?? Number.NEGATIVE_INFINITY) < retryAfterMs,
    );

  return {
    check(job: CheckJob): Promise<void> {
      const { ids } = job;
      const id = ids[0];
      if (id === undefined) return Promise.resolve();
      if (any(pending, ids) || failedRecently(ids)) return chain;
      if (!deps.available(job.teams)) return Promise.resolve();
      deps.store.adopt(ids);
      if (isCurrent(deps.store.get(ids))) return Promise.resolve();
      for (const i of ids) pending.add(i);
      deps.store.changed();
      const work = async () => {
        try {
          const blob = await job.blob();
          if (!blob) return;
          deps.store.put(id, await deps.run(blob, job.team, job.teams));
        } catch (error) {
          for (const i of ids) failed.set(i, now());
          console.warn("Bumper check failed", error);
        } finally {
          for (const i of ids) pending.delete(i);
          deps.store.changed();
        }
      };
      chain = chain.then(work, work);
      return chain;
    },
    busy: (ids: readonly string[]) => any(pending, ids),
    retryFailed: () => failed.clear(),
  };
}

export type Checker = ReturnType<typeof createChecker>;
