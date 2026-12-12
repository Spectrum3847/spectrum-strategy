import { useEffect, useState } from "react";
import { nexusKey } from "../data/nexusKey";
import { createStore, type Store, storeFor, useStore } from "../data/store";
import { useScoutData } from "../scout/ScoutData";
import { useTrainingView } from "../training/view";
import {
  fetchPits,
  fetchStatus,
  NexusError,
  type NexusFailure,
  type NexusSnapshot,
  pollDelay,
} from "./nexus";

export type LiveStatus = "none" | "ready" | "unset" | "failed";

export interface Live {
  status: LiveStatus;
  snapshot: NexusSnapshot | null;
  pits: Record<number, string>;
  failure: NexusFailure | null;
}

const idle: Live = { status: "none", snapshot: null, pits: {}, failure: null };
const pitsMs = 10 * 60_000;
const settleMs = 5_000;

const visible = () => document.visibilityState === "visible";

export function liveStore(eventKey: string): Store<Live> {
  return createStore(idle, (set, get) => {
    let open = true;
    let running = false;
    let key: string | null = null;
    let pitsAt = 0;
    let lastAsk = 0;
    let holdUntil = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const later = (ms: number) => {
      clearTimeout(timer);
      if (open && visible()) timer = setTimeout(() => void ask(), ms);
    };

    const ask = async () => {
      if (running || !open || !visible()) return;
      lastAsk = Date.now();
      running = true;
      let wait = pollDelay(null);
      try {
        if (!navigator.onLine) {
          wait = pollDelay("network");
          if (open && get().snapshot)
            set({ ...get(), status: "failed", failure: "network" });
          return;
        }
        key ??= await nexusKey();
        if (!key) {
          set({ ...get(), status: "unset", failure: null });
          wait = pollDelay("unset");
          holdUntil = Date.now() + wait;
          return;
        }
        const snapshot = await fetchStatus(eventKey, key);
        let pits = get().pits;
        if (Date.now() - pitsAt > pitsMs) {
          pitsAt = Date.now();
          pits = await fetchPits(eventKey, key).catch(() => pits);
        }
        holdUntil = 0;
        if (open) set({ status: "ready", snapshot, pits, failure: null });
      } catch (error) {
        const failure = error instanceof NexusError ? error.kind : "http";
        if (failure === "key") key = null;
        if (open) set({ ...get(), status: "failed", failure });
        wait = pollDelay(failure);
        if (failure !== "network") holdUntil = Date.now() + wait;
      } finally {
        running = false;
        later(wait);
      }
    };

    const wake = () => {
      if (!visible()) {
        clearTimeout(timer);
        return;
      }
      const due = Math.max(holdUntil, lastAsk + settleMs) - Date.now();
      if (due <= 0) void ask();
      else later(due);
    };

    void ask();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      open = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  });
}

export function useLive(): Live {
  const { eventKey } = useScoutData();
  const training = useTrainingView();
  const store =
    eventKey === "" || training
      ? null
      : storeFor(`nexus:${eventKey}`, () => liveStore(eventKey));
  return useStore(store, idle);
}

export function useClock(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => visible() && setNow(Date.now());
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}
