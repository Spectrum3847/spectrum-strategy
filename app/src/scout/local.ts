import { useSyncExternalStore } from "react";
import { clearCache, readCache, writeCache } from "../data/cache";
import { useTrainingEntries } from "../training/entries";
import {
  getSession,
  isTraining,
  trainingKey,
  useTrainingSession,
} from "../training/session";
import type { Values } from "./config";
import type { StandIn } from "./credit";
import type { SavedRef, ScheduledMatch } from "./schedule";

const keys = {
  station: "ss.scout.station",
  lockedStation: "ss.device.station",
  standIn: "ss.scout.standin",
  event: "ss.event.key",
  tbaKey: "ss.tba.key",
  saved: "ss.scout.saved",
  draft: "ss.scout.draft",
  schedule: (event: string) => `ss.schedule.${event}`,
};

function deviceValue<T>(key: string) {
  let value = readCache<T>(key);
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T | null) {
      value = next;
      if (next === null) clearCache(key);
      else writeCache(key, next);
      for (const notify of listeners) notify();
    },
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
  };
}

export const lockedStationStore = deviceValue<string>(keys.lockedStation);
export const standInStore = deviceValue<StandIn>(keys.standIn);

export const useLockedStation = () =>
  useSyncExternalStore(lockedStationStore.subscribe, lockedStationStore.get);
export const useStandIn = () =>
  useSyncExternalStore(standInStore.subscribe, standInStore.get);

const slot = (key: string) =>
  isTraining() ? trainingKey(key.replace(/^ss\./, "")) : key;

export const stationStore = {
  get: () => readCache<string>(slot(keys.station)),
  set: (station: string) => writeCache(slot(keys.station), station),
};

export const eventKeyStore = {
  get: () => readCache<string>(keys.event) ?? "",
  set: (key: string) => writeCache(keys.event, key),
};

export const tbaKeyCache = {
  get: () => readCache<string>(keys.tbaKey),
  set: (key: string) => writeCache(keys.tbaKey, key),
  clear: () => clearCache(keys.tbaKey),
};

export interface CachedSchedule {
  fetchedAt: string;
  matches: ScheduledMatch[];
}

export const scheduleCache = {
  get: (event: string) => readCache<CachedSchedule>(keys.schedule(event)),
  set: (event: string, value: CachedSchedule) =>
    writeCache(keys.schedule(event), value),
};

export interface DraftRescout {
  id: string;
  matchKey: string;
  station: string;
  replaceEntryId?: string;
  scoutUid?: string;
  scoutName?: string;
}

export interface Draft {
  fingerprint: string;
  values: Values;
  strokes?: unknown;
  rescout?: DraftRescout;
  filled?: boolean;
  matchUnset?: boolean;
}

const draftEventLimit = 4;

function readDrafts(): Record<string, Draft> {
  const raw = readCache<Record<string, Draft> | Draft>(slot(keys.draft));
  if (!raw || typeof raw !== "object") return {};
  if (typeof raw.fingerprint !== "string") {
    return raw as Record<string, Draft>;
  }
  const event = getSession()?.eventKey ?? eventKeyStore.get();
  return { [event]: { filled: true, ...(raw as Draft) } };
}

export const draftStore = {
  get(event: string, fingerprint: string): Draft | null {
    const drafts = readDrafts();
    const own = drafts[event];
    const loose = drafts[""]?.filled ? drafts[""] : undefined;
    const draft = own?.filled ? own : (loose ?? own);
    return draft?.fingerprint === fingerprint ? draft : null;
  },
  set(event: string, draft: Draft) {
    const drafts = readDrafts();
    delete drafts[event];
    delete drafts[""];
    const kept = Object.keys(drafts);
    while (kept.length >= draftEventLimit) {
      const at = Math.max(
        0,
        kept.findIndex((key) => !drafts[key]?.filled),
      );
      delete drafts[kept.splice(at, 1)[0] as string];
    }
    writeCache(slot(keys.draft), { ...drafts, [event]: draft });
  },
  clear(event: string) {
    const drafts = readDrafts();
    delete drafts[event];
    delete drafts[""];
    writeCache(slot(keys.draft), drafts);
  },
  otherEvents: (event: string, fingerprint: string): string[] =>
    Object.entries(readDrafts())
      .filter(
        ([key, d]) =>
          key !== "" &&
          key !== event &&
          d.filled &&
          d.fingerprint === fingerprint,
      )
      .map(([key]) => key),
};

export interface SavedEntry extends SavedRef {
  id: string;
  matchId: string;
  matchRef: string;
  matchNumber: string;
  team: number;
  createdAt: string;
  savedAt: string;
  qr?: string;
  meantStation?: string;
  rescoutOf?: string;
  replacesEntryId?: string;
}

const savedLimit = 400;
const qrKept = 60;
let saved: SavedEntry[] = readCache<SavedEntry[]>(keys.saved) ?? [];
const listeners = new Set<() => void>();

const withoutQr = ({ qr: _qr, ...rest }: SavedEntry): SavedEntry => rest;

const trimmed = (list: SavedEntry[]) =>
  list
    .slice(0, savedLimit)
    .map((e, i) => (i >= qrKept && e.qr !== undefined ? withoutQr(e) : e));

function persist(dropped?: string) {
  const mine = new Set(saved.map((e) => e.id));
  const others = (readCache<SavedEntry[]>(keys.saved) ?? []).filter(
    (e) => !mine.has(e.id) && e.id !== dropped,
  );
  const all = [...saved, ...others].sort((a, b) =>
    (b.savedAt ?? "").localeCompare(a.savedAt ?? ""),
  );
  writeCache(keys.saved, trimmed(all));
  for (const notify of listeners) notify();
}

export const savedEntries = {
  get: () => saved,
  add(entry: SavedEntry) {
    saved = trimmed([entry, ...saved.filter((e) => e.id !== entry.id)]);
    persist();
  },
  remove(id: string) {
    saved = saved.filter((e) => e.id !== id);
    persist(id);
  },
  find: (matchRef: string, team: number) =>
    saved.find((e) => e.matchRef === matchRef && e.team === team),
  subscribe(notify: () => void) {
    listeners.add(notify);
    return () => listeners.delete(notify);
  },
  reload() {
    saved = readCache<SavedEntry[]>(keys.saved) ?? [];
    for (const notify of listeners) notify();
  },
};

export function useSavedEntries(): SavedEntry[] {
  const live = useSyncExternalStore(savedEntries.subscribe, savedEntries.get);
  const training = useTrainingEntries().saved;
  return useTrainingSession() ? training : live;
}

export const matchRefOf = (
  tbaMatchKey: string | null,
  eventKey: string,
  typedMatch: string,
) => tbaMatchKey ?? `typed:${eventKey}:${typedMatch.trim()}`;
