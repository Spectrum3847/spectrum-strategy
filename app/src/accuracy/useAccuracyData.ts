import { doc, onSnapshot } from "firebase/firestore";
import { useCallback, useEffect, useRef, useState } from "react";
import { readCache, writeCache } from "../data/cache";
import { type AllianceFuel, fetchAllianceCounts } from "../data/tbaBreakdown";
import { teamKey } from "../data/tbaKey";
import { db } from "../firebase/client";
import { enqueueWrite } from "../outbox/outbox";
import { type MappingDoc, mappingPath, readMapping } from "./mapping";
import { season } from "./season";

export type OfficialStatus = "none" | "loading" | "ready" | "failed";
export type OfficialProblem =
  "no-key" | "rejected" | "not-found" | "unreachable";

interface Stored {
  fetchedAt: string;
  alliances: AllianceFuel[];
}

const cacheKey = (event: string) => `ss.tba.official.${event}`;

export interface Official {
  status: OfficialStatus;
  alliances: AllianceFuel[];
  fetchedAt: string | null;
  problem: OfficialProblem | null;
  refresh(): void;
}

function problemOf(error: unknown): OfficialProblem {
  const text = error instanceof Error ? error.message : "";
  if (/\b40[13]\b/.test(text)) return "rejected";
  if (/\b404\b/.test(text)) return "not-found";
  return "unreachable";
}

const idle: Omit<Official, "refresh"> = {
  status: "none",
  alliances: [],
  fetchedAt: null,
  problem: null,
};

export function useOfficialCounts(
  eventKey: string,
  enabled: boolean,
  staleMs = 0,
): Official {
  const [state, setState] = useState<Omit<Official, "refresh">>(idle);

  const run = useRef(0);
  const active = useRef(false);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (eventKey === "" || !active.current || inFlight.current) return;
    const id = run.current;
    const stale = () => run.current !== id;
    inFlight.current = true;
    setState((s) => ({ ...s, status: "loading", problem: null }));
    try {
      const apiKey = await teamKey();
      if (stale()) return;
      if (!apiKey) {
        setState((s) => ({ ...s, status: "failed", problem: "no-key" }));
        return;
      }
      const alliances = await fetchAllianceCounts(
        eventKey,
        apiKey,
        season.breakdownPath,
        season.partPaths,
      );
      const fetchedAt = new Date().toISOString();
      const stored: Stored = { fetchedAt, alliances };
      writeCache(cacheKey(eventKey), stored);
      if (stale()) return;
      setState({ status: "ready", alliances, fetchedAt, problem: null });
    } catch (error) {
      console.warn("Official counts refresh failed", error);
      if (stale()) return;
      setState((s) => ({ ...s, status: "failed", problem: problemOf(error) }));
    } finally {
      if (!stale()) inFlight.current = false;
    }
  }, [eventKey]);

  useEffect(() => {
    if (!enabled || eventKey === "") {
      setState(idle);
      return;
    }
    active.current = true;
    const cached = readCache<Stored>(cacheKey(eventKey));
    setState({
      status: cached ? "ready" : "none",
      alliances: cached?.alliances ?? [],
      fetchedAt: cached?.fetchedAt ?? null,
      problem: null,
    });
    const loadIfStale = () => {
      const saved = readCache<Stored>(cacheKey(eventKey));
      const age = Date.now() - Date.parse(saved?.fetchedAt ?? "");
      if (staleMs > 0 && age < staleMs) return;
      void load();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") loadIfStale();
    };
    loadIfStale();
    window.addEventListener("online", loadIfStale);
    if (staleMs > 0) document.addEventListener("visibilitychange", onVisible);
    return () => {
      run.current += 1;
      active.current = false;
      inFlight.current = false;
      window.removeEventListener("online", loadIfStale);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, eventKey, load, staleMs]);

  const refresh = useCallback(() => void load(), [load]);
  return { ...state, refresh };
}

export type MappingStatus = "loading" | "ready" | "failed";

export function useAccuracyMapping(enabled: boolean): {
  status: MappingStatus;
  mapping: MappingDoc | null;
} {
  const [state, setState] = useState<{
    status: MappingStatus;
    mapping: MappingDoc | null;
  }>({ status: "loading", mapping: null });
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      doc(db, mappingPath),
      (snap) =>
        setState({ status: "ready", mapping: readMapping(snap.data()) }),
      (error) => {
        console.warn("Could not read the accuracy mapping", error);
        setState((s) => ({ ...s, status: "failed" }));
      },
    );
  }, [enabled]);
  return state;
}

export const saveMapping = (mapping: MappingDoc) =>
  enqueueWrite(mappingPath, mapping, "Accuracy mapping");
