import { useSyncExternalStore } from "react";

export interface NotStored {
  writes: boolean;
  photos: number;
}

let current: NotStored = { writes: false, photos: 0 };
const listeners = new Set<() => void>();

export function reportNotStored(patch: Partial<NotStored>) {
  const next = { ...current, ...patch };
  if (next.writes === current.writes && next.photos === current.photos) return;
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useNotStored = (): NotStored =>
  useSyncExternalStore(subscribe, () => current);
