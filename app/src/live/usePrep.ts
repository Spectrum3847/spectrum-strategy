import { useMemo } from "react";
import { isLead } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { briefId, matchIdOf } from "../match/brief";
import { useBriefs } from "../match/useBriefs";
import { useMyTeam } from "../now/myTeam";
import { buildNow } from "../now/summary";
import { useScoutData } from "../scout/ScoutData";
import type { ScheduledMatch } from "../scout/schedule";
import type { BriefState } from "./prep";

export interface Prep {
  lead: boolean;
  loaded: boolean;
  briefState(matchKey: string): BriefState;
  savedMs(matchKey: string): number;
}

export function usePrep(): Prep {
  const roles = useRoles();
  const { eventKey } = useScoutData();
  const lead = roles.status === "ready" && isLead(roles.roles);
  const briefs = useBriefs(lead);
  return useMemo(() => {
    const find = (key: string) => {
      const id = briefId(eventKey, matchIdOf(eventKey, key));
      return briefs.items.find((b) => b.id === id);
    };
    return {
      lead,
      loaded: briefs.ready,
      briefState: (key) =>
        !lead || !briefs.ready ? "unknown" : find(key)?.ready ? "ready" : "due",
      savedMs: (key) => find(key)?.updatedMs ?? 0,
    };
  }, [lead, eventKey, briefs]);
}

export function useOurUpcoming(): ScheduledMatch[] {
  const { schedule } = useScoutData();
  const team = useMyTeam();
  return useMemo(() => {
    const summary = buildNow(schedule, team);
    return summary.state === "ready"
      ? [summary.next, ...summary.later]
          .filter((m) => m !== null)
          .map((m) => m.match)
      : [];
  }, [schedule, team]);
}
