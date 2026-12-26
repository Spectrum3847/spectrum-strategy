import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

const set = (next: boolean) => {
  open = next;
  for (const notify of listeners) notify();
};

export const openInbox = () => set(true);
export const closeInbox = () => set(false);

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

export const useInboxOpen = () =>
  useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
