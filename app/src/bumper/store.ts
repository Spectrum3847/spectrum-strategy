import type { BumperResult } from "./result";

type Table = Record<string, BumperResult>;

export interface Persist {
  load(): Table;
  save(table: Table): void;
}

const keepNewest = 300;

export function createResultStore(persist: Persist) {
  let table = persist.load();
  let version = 0;
  const listeners = new Set<() => void>();
  const notify = () => {
    version++;
    for (const l of listeners) l();
  };

  return {
    get(ids: readonly string[]): BumperResult | null {
      for (const id of ids) {
        const found = table[id];
        if (found) return found;
      }
      return null;
    },
    adopt(ids: readonly string[]) {
      const first = ids[0];
      if (first === undefined || table[first]) return;
      const found = ids
        .slice(1)
        .map((id) => table[id])
        .find((r) => r !== undefined);
      if (!found) return;
      table = { ...table, [first]: found };
      persist.save(table);
    },
    put(id: string, result: BumperResult) {
      const merged = { ...table, [id]: result };
      const ids = Object.keys(merged);
      if (ids.length > keepNewest) {
        ids.sort((a, b) => (merged[b]?.at ?? 0) - (merged[a]?.at ?? 0));
        table = Object.fromEntries(
          ids.slice(0, keepNewest).flatMap((k) => {
            const r = merged[k];
            return r ? [[k, r]] : [];
          }),
        );
      } else {
        table = merged;
      }
      persist.save(table);
      notify();
    },
    changed: notify,
    version: () => version,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type ResultStore = ReturnType<typeof createResultStore>;
