import { createContext, type ReactNode, useContext, useMemo } from "react";
import { useAuth } from "../auth/AuthProvider";
import { readsLeadPages } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { useCorrectedEntries } from "../corrections/useCorrectedEntries";
import type { AllianceFuel } from "../data/tbaBreakdown";
import { useScoutData } from "../scout/ScoutData";
import { hasGameRules } from "../settings/events";
import { useTrainingSession } from "../training/session";
import {
  type AllianceCapture,
  allianceCaptures,
  type FuelScale,
  fuelScale,
} from "./scale";
import { type OfficialStatus, useOfficialCounts } from "./useAccuracyData";

export const officialStaleMs = 5 * 60 * 1000;

export interface Calibration {
  official: AllianceFuel[];
  captures: AllianceCapture[];
  scale: FuelScale | null;
  status: OfficialStatus;
  refresh(): void;
}

const none: Calibration = {
  official: [],
  captures: [],
  scale: null,
  status: "none",
  refresh: () => undefined,
};
const Ctx = createContext<Calibration>(none);

export function OfficialProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const roles = useRoles();
  const training = useTrainingSession() !== null;
  const { eventKey } = useScoutData();
  const enabled =
    auth.status === "signed-in" &&
    !training &&
    hasGameRules(eventKey) &&
    roles.status === "ready" &&
    readsLeadPages(roles.roles);
  const official = useOfficialCounts(eventKey, enabled, officialStaleMs);
  const entries = useCorrectedEntries(enabled ? eventKey : "");
  const value = useMemo(() => {
    const captures = allianceCaptures(official.alliances, entries.items);
    return {
      official: official.alliances,
      captures,
      scale: fuelScale(captures),
      status: official.status,
      refresh: official.refresh,
    };
  }, [official.alliances, official.status, official.refresh, entries.items]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCalibration = (): Calibration => useContext(Ctx);
