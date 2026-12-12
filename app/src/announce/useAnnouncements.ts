import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  type Query,
  query,
  where,
} from "firebase/firestore";
import { useMemo, useSyncExternalStore } from "react";
import { useAuth } from "../auth/AuthProvider";
import { useRoles } from "../auth/rolesContext";
import { createStore, storeFor, useStore } from "../data/store";
import { db } from "../firebase/client";
import {
  type Announcement,
  loadRead,
  parseAnnouncement,
  readStorageKey,
  receive,
  unread,
  withRead,
} from "./model";

export const recentMine = 40;
export const recentGeneral = 40;

interface Feed {
  items: Announcement[];
  ready: boolean;
  settled: boolean;
}

interface Part {
  items: Announcement[];
  ready: boolean;
  settled: boolean;
}

const idle: Feed = { items: [], ready: false, settled: false };
const none: string[] = [];

const parse = (docs: { id: string; data(): Record<string, unknown> }[]) =>
  docs.flatMap((d) => {
    const item = parseAnnouncement(d.id, d.data());
    return item ? [item] : [];
  });

const makeStore = (accounts: string[]) =>
  createStore<Feed>(idle, (set) => {
    const parts: Part[] = [
      { items: [], ready: false, settled: false },
      { items: [], ready: false, settled: false },
    ];
    const publish = () =>
      set({
        items: parts.flatMap((p) => p.items),
        ready: parts.every((p) => p.ready),
        settled: parts.every((p) => p.settled),
      });
    const watch = (index: number, q: Query) =>
      onSnapshot(
        q,
        { includeMetadataChanges: true },
        (snap) => {
          parts[index] = {
            items: parse(snap.docs),
            ready: true,
            settled: !snap.metadata.fromCache,
          };
          publish();
        },
        (error) => {
          console.warn("Could not read announcements", error);
          parts[index] = {
            items: parts[index]?.items ?? [],
            ready: true,
            settled: true,
          };
          publish();
        },
      );
    const collectionRef = collection(db, "announcements");
    const stops = [
      watch(
        0,
        query(
          collectionRef,
          where("audience", "==", "all"),
          orderBy("updatedAtTs", "desc"),
          limit(recentGeneral),
        ),
      ),
    ];
    if (accounts.length > 0) {
      stops.push(
        watch(
          1,
          query(
            collectionRef,
            where("uids", "array-contains-any", accounts),
            orderBy("updatedAtTs", "desc"),
            limit(recentMine),
          ),
        ),
      );
    } else {
      parts[1] = { items: [], ready: true, settled: true };
    }
    return () => {
      for (const stop of stops) stop();
    };
  });

let read: string[] = [];
let loaded = false;
const listeners = new Set<() => void>();

function readNow(): string[] {
  if (!loaded) {
    loaded = true;
    try {
      read = loadRead(localStorage.getItem(readStorageKey));
    } catch {
      read = [];
    }
  }
  return read;
}

export function markRead(batches: string[]) {
  read = withRead(readNow(), batches);
  try {
    localStorage.setItem(readStorageKey, JSON.stringify(read));
  } catch {
  }
  for (const notify of listeners) notify();
}

const subscribeRead = (notify: () => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

export function useInbox() {
  const signedIn = useAuth().status === "signed-in";
  const roles = useRoles();
  const readList = useSyncExternalStore(subscribeRead, readNow, () => none);
  const accounts = roles.status === "ready" ? roles.identityUids : [];
  const held = roles.status === "ready" ? roles.roles : [];
  const key = accounts.join(",");
  const heldKey = held.join(",");
  const feed = useStore(
    signedIn
      ? storeFor(`announcements:${key}`, () => makeStore(accounts))
      : null,
    idle,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: key and heldKey stand for accounts and held
  const received = useMemo(
    () => receive(feed.items, accounts, held),
    [feed.items, key, heldKey],
  );
  const fresh = useMemo(
    () => unread(received, readList, Date.now()),
    [received, readList],
  );
  return {
    received,
    unread: fresh,
    ready: feed.ready,
    settled: feed.settled,
  };
}
