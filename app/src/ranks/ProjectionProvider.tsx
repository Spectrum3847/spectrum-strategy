import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useCalibration } from "../accuracy/OfficialProvider";
import { useAuth } from "../auth/AuthProvider";
import { readsLeadPages } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { useCorrectedEntries } from "../corrections/useCorrectedEntries";
import { parseMatchKey } from "../data/matchKey";
import { useTbaEvent } from "../data/useTbaEvent";
import { useMyTeam } from "../now/myTeam";
import { useEventKind } from "../picks/eventType";
import { useScoutData } from "../scout/ScoutData";
import { hasGameRules } from "../settings/events";
import { useTrainingSession } from "../training/session";
import type { QualMatch } from "./current";
import { buildModels } from "./models";
import {
  type OurMatch,
  type Projection,
  type ProjectionInput,
  projectRanks,
} from "./simulate";
import { highStakes } from "./stakes";

const settleMs = 400;

const Ctx = createContext<Projection | null>(null);

function Runner({ publish }: { publish(p: Projection | null): void }) {
  const { eventKey, config } = useScoutData();
  const tba = useTbaEvent();
  const entries = useCorrectedEntries(eventKey);
  const { official, scale } = useCalibration();
  const team = useMyTeam();
  const eventType = useEventKind(eventKey).type;
  const k = scale?.k ?? 1;

  const input = useMemo<ProjectionInput | null>(() => {
    if (!hasGameRules(eventKey)) return null;
    const matches: QualMatch[] = [];
    for (const m of tba.matches) {
      const ref = parseMatchKey(m.key);
      if (ref?.level !== "qm") continue;
      matches.push({
        key: m.key,
        number: ref.number,
        red: m.red,
        blue: m.blue,
        redScore: m.redScore,
        blueScore: m.blueScore,
        ...(m.surrogates && { surrogates: m.surrogates }),
        ...(m.dq && { dq: m.dq }),
      });
    }
    if (matches.length === 0) return null;
    const teams = [
      ...new Set([
        ...tba.teams.map((t) => t.number),
        ...matches.flatMap((m) => [...m.red, ...m.blue]),
      ]),
    ].sort((a, b) => a - b);
    return {
      teams,
      us: team,
      matches,
      models: buildModels(config, entries.items, teams, k),
      rankings: tba.rankings,
      official,
      eventType,
    };
  }, [
    tba.matches,
    tba.teams,
    tba.rankings,
    entries.items,
    config,
    official,
    eventType,
    team,
    k,
    eventKey,
  ]);

  useEffect(() => {
    if (input === null) {
      publish(null);
      return;
    }
    const timer = setTimeout(() => publish(projectRanks(input)), settleMs);
    return () => clearTimeout(timer);
  }, [input, publish]);

  return null;
}

export function ProjectionProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const roles = useRoles();
  const training = useTrainingSession() !== null;
  const enabled =
    auth.status === "signed-in" &&
    !training &&
    roles.status === "ready" &&
    readsLeadPages(roles.roles);
  const [projection, setProjection] = useState<Projection | null>(null);
  return (
    <Ctx.Provider value={enabled ? projection : null}>
      {enabled && <Runner publish={setProjection} />}
      {children}
    </Ctx.Provider>
  );
}

export const useProjection = (): Projection | null => useContext(Ctx);

export function useHighStakes(): Map<string, OurMatch> {
  const projection = useProjection();
  return useMemo(() => highStakes(projection), [projection]);
}
