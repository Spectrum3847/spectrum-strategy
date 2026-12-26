import { useAuth } from "../auth/AuthProvider";
import type { ScoutConfig } from "../scout/config";
import { useScoutData } from "../scout/ScoutData";
import { configSeason, type FormKind } from "./formConfig";
import type { PitEntry, PrescoutEntry, TrexReport } from "./parse";
import {
  watchPitEntries,
  watchPrescoutEntries,
  watchTrexReports,
} from "./remote";
import { useSeasonConfig } from "./seasonConfig";
import { type Feed, feedStore, idleFeed, storeFor, useStore } from "./store";

function useSignedIn() {
  return useAuth().status === "signed-in";
}

export function usePitEntries(): Feed<PitEntry> {
  const store = useSignedIn()
    ? storeFor("pit", () => feedStore<PitEntry>(watchPitEntries))
    : null;
  return useStore(store, idleFeed);
}

export function usePrescoutEntries(): Feed<PrescoutEntry> {
  const store = useSignedIn()
    ? storeFor("prescout", () => feedStore<PrescoutEntry>(watchPrescoutEntries))
    : null;
  return useStore(store, idleFeed);
}

export function useTrexReports(): Feed<TrexReport> {
  const store = useSignedIn()
    ? storeFor("trex", () => feedStore<TrexReport>(watchTrexReports))
    : null;
  return useStore(store, idleFeed);
}

export function useFormConfig(kind: FormKind, season?: number): ScoutConfig {
  const { eventKey } = useScoutData();
  return useSeasonConfig(kind, season ?? configSeason(eventKey));
}
