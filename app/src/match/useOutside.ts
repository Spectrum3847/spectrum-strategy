import { useMemo } from "react";
import { readCache, writeCache } from "../data/cache";
import { registerRefresh } from "../data/refresh";
import { createStore, type Store, storeFor, useStore } from "../data/store";
import { teamKey } from "../data/tbaKey";
import {
  type EventTeams,
  type Forecast,
  fetchEventTeams,
  fetchForecasts,
  type SeasonStart,
} from "./outside";

export interface Outside<T> {
  status: "none" | "loading" | "ready" | "failed";
  data: T | null;
  fetchedAt?: string | null;
}

const refreshMs = 10 * 60_000;

function outsideStore<T>(
  cacheKey: string,
  load: () => Promise<T>,
): Store<Outside<T>> {
  const cached = readCache<T>(cacheKey);
  const stampKey = `${cacheKey}.at`;
  const initial: Outside<T> = cached
    ? { status: "ready", data: cached, fetchedAt: readCache<string>(stampKey) }
    : { status: "none", data: null };
  return createStore(initial, (set, get) => {
    let live = true;
    let running = false;
    const refresh = async () => {
      if (running) return;
      running = true;
      if (get().status !== "ready") set({ ...get(), status: "loading" });
      try {
        const data = await load();
        const fetchedAt = new Date().toISOString();
        writeCache(cacheKey, data);
        writeCache(stampKey, fetchedAt);
        if (live) set({ status: "ready", data, fetchedAt });
      } catch {
        if (live) {
          const ready = get().status === "ready";
          set({ ...get(), status: ready ? "ready" : "failed" });
        }
      } finally {
        running = false;
      }
    };
    void refresh();
    const again = () => void refresh();
    window.addEventListener("online", again);
    const timer = setInterval(again, refreshMs);
    const unregister = registerRefresh(refresh);
    return () => {
      live = false;
      unregister();
      window.removeEventListener("online", again);
      clearInterval(timer);
    };
  });
}

const idle: Outside<never> = { status: "none", data: null };

function useEventTeams(eventKey: string): Outside<EventTeams> {
  const store =
    eventKey === ""
      ? null
      : storeFor(`statbotics:${eventKey}`, () =>
          outsideStore(`ss.statbotics.${eventKey}`, () =>
            fetchEventTeams(eventKey),
          ),
        );
  return useStore(store, idle);
}

function usePart<T>(
  eventKey: string,
  pick: (teams: EventTeams) => T,
): Outside<T> {
  const teams = useEventTeams(eventKey);
  // biome-ignore lint/correctness/useExhaustiveDependencies: pick is a fixed field reader
  return useMemo(
    () => ({ ...teams, data: teams.data ? pick(teams.data) : null }),
    [teams],
  );
}

const epaOf = (t: EventTeams) => t.epa;
const seasonOf = (t: EventTeams) => t.season;

export const useEpa = (eventKey: string): Outside<Record<number, number>> =>
  usePart(eventKey, epaOf);

export const useSeasonStart = (
  eventKey: string,
): Outside<Record<number, SeasonStart>> => usePart(eventKey, seasonOf);

export function useForecasts(
  eventKey: string,
): Outside<Record<string, Forecast>> {
  const store =
    eventKey === ""
      ? null
      : storeFor(`forecasts:${eventKey}`, () =>
          outsideStore(`ss.forecasts.${eventKey}`, async () => {
            const apiKey = await teamKey();
            if (!apiKey) throw new Error("No TBA key available");
            return fetchForecasts(eventKey, apiKey);
          }),
        );
  return useStore(store, idle);
}
