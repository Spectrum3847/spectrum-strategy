import type { AttachPhoto } from "./keys";
import {
  due,
  isStale,
  newItem,
  type Outcome,
  type PhotoItem,
  retried,
  type Shooting,
  settle,
  waitingEntry,
} from "./state";
import type { PhotoStore } from "./store";

export interface QueueDeps {
  store: PhotoStore;
  upload(blob: Blob): Promise<Outcome>;
  deleteRemote(key: string): Promise<boolean>;
  attach(entryId: string, photos: AttachPhoto[]): Promise<string[]>;
  now(): number;
}

export function createQueue(deps: QueueDeps) {
  let items: PhotoItem[] = [];
  let started: Promise<void> | undefined;
  let chain: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();
  const memoryOnly = new Set<string>();
  let lost = 0;

  function notify() {
    lost = items.filter(
      (i) => memoryOnly.has(i.id) && i.state !== "attached",
    ).length;
    for (const listener of listeners) listener();
  }

  function commit(next: PhotoItem[]) {
    items = next;
    notify();
  }

  function store(item: PhotoItem): Promise<void> {
    return deps.store.put(item).then(
      () => {
        if (memoryOnly.delete(item.id)) notify();
      },
      (error: unknown) => {
        console.error("Photo could not be stored", error);
        memoryOnly.add(item.id);
        notify();
      },
    );
  }

  function save(item: PhotoItem) {
    void store(item);
  }

  function patch(id: string, change: (item: PhotoItem) => PhotoItem) {
    const found = items.find((i) => i.id === id);
    if (!found) return undefined;
    const next = change(found);
    commit(items.map((i) => (i.id === id ? next : i)));
    save(next);
    return next;
  }

  function drop(id: string) {
    memoryOnly.delete(id);
    commit(items.filter((i) => i.id !== id));
    deps.store.remove(id).catch(() => undefined);
  }

  function start(): Promise<void> {
    started ??= (async () => {
      try {
        const saved = await deps.store.load();
        const loaded = saved.map(
          (i): PhotoItem =>
            i.state === "uploading" ? { ...i, state: "waiting" } : i,
        );
        const known = new Set(items.map((i) => i.id));
        commit([...loaded.filter((i) => !known.has(i.id)), ...items]);
      } catch (error) {
        console.error("Photo queue could not be read", error);
      }
    })();
    return started;
  }

  async function uploadOne(id: string) {
    const item = patch(id, (i) => ({ ...i, state: "uploading" }));
    if (!item) return;
    let outcome: Outcome;
    try {
      outcome = await deps.upload(item.blob);
    } catch {
      outcome = { type: "network" };
    }
    patch(id, (i) => settle(i, outcome, deps.now()));
  }

  async function attachAll() {
    const byEntry = new Map<string, PhotoItem[]>();
    for (const item of items) {
      if (item.state !== "uploaded" || !item.key) continue;
      if (item.entryId === waitingEntry) continue;
      byEntry.set(item.entryId, [...(byEntry.get(item.entryId) ?? []), item]);
    }
    for (const [entryId, group] of byEntry) {
      let on: string[] = [];
      try {
        on = await deps.attach(
          entryId,
          group.flatMap((i) =>
            i.key
              ? [
                  {
                    key: i.key,
                    ...(i.view && { view: i.view }),
                    ...(i.issues && { issues: i.issues }),
                    ...(i.tag && { tag: i.tag }),
                  },
                ]
              : [],
          ),
        );
      } catch {
      }
      for (const item of group) {
        if (item.key && on.includes(item.key)) {
          patch(item.id, (i) =>
            i.state === "uploaded" ? { ...i, state: "attached" } : i,
          );
        }
      }
    }
  }

  async function sweep() {
    for (const item of items.filter((i) => isStale(i, deps.now()))) {
      if (item.state === "uploaded" && item.key)
        void deps.deleteRemote(item.key);
      drop(item.id);
    }
  }

  async function run() {
    await start();
    for (const item of items.filter((i) => due(i, deps.now()))) {
      await uploadOne(item.id);
    }
    await attachAll();
    await sweep();
  }

  function pass(): Promise<void> {
    chain = chain.then(run, run).catch((error: unknown) => {
      console.error("Photo pass failed", error);
    });
    return chain;
  }

  function after(work: () => Promise<void> | void): Promise<void> {
    chain = chain.then(work, work).catch(() => undefined);
    return chain;
  }

  return {
    items: () => items,
    notStored: () => lost,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start,
    pass,

    async add(
      entryId: string,
      team: number,
      blob: Blob,
      eventKey?: string,
      shooting?: Shooting,
    ): Promise<PhotoItem> {
      await start();
      const item = newItem(
        crypto.randomUUID(),
        entryId,
        team,
        blob,
        new Date(deps.now()),
        eventKey,
        shooting,
      );
      commit([...items, item]);
      await store(item);
      void pass();
      return item;
    },

    retry(id: string) {
      patch(id, retried);
      void pass();
    },

    tag(id: string, tag: string) {
      patch(id, (i) => ({ ...i, tag }));
    },

    place(moves: ReadonlyMap<string, string>) {
      let moved = false;
      for (const [id, entryId] of moves) {
        const item = items.find((i) => i.id === id);
        if (item?.entryId !== waitingEntry) continue;
        patch(id, (i) => ({ ...i, entryId }));
        moved = true;
      }
      if (moved) void pass();
    },

    discard(id: string): Promise<void> {
      return after(() => {
        const item = items.find((i) => i.id === id);
        if (!item) return;
        if (item.key && item.state !== "attached")
          void deps.deleteRemote(item.key);
        drop(id);
      });
    },

    release(keys: readonly string[]): Promise<void> {
      return after(async () => {
        for (const key of keys) {
          for (const item of items.filter((i) => i.key === key)) drop(item.id);
          await deps.deleteRemote(key);
        }
      });
    },
  };
}
