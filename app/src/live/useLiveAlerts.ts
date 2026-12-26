import { useEffect, useRef } from "react";
import { notify } from "../announce/notify";
import { useMyTeam } from "../now/myTeam";
import { useScoutData } from "../scout/ScoutData";
import { prepNotice, prepStarts, queueChanges, queueNotice } from "./alerts";
import type { NexusSnapshot } from "./nexus";
import { matchTiming, phase } from "./timing";
import { useClock, useLive } from "./useLive";
import { useOurUpcoming, usePrep } from "./usePrep";

function usePrepAlerts() {
  const { snapshot } = useLive();
  const now = useClock();
  const { eventKey, schedule } = useScoutData();
  const { lead, loaded, briefState } = usePrep();
  const upcoming = useOurUpcoming();
  const seen = useRef<{ event: string; steps: Map<string, number> } | null>(
    null,
  );
  const told = useRef(new Set<string>());

  // biome-ignore lint/correctness/useExhaustiveDependencies: the clock is the trigger
  useEffect(() => {
    if (!lead || !loaded) return;
    if (seen.current?.event !== eventKey) {
      seen.current = null;
      told.current = new Set();
    }
    const sights = upcoming.flatMap((m) => {
      const timing = matchTiming(m, schedule, snapshot);
      return timing
        ? [
            {
              key: m.key,
              step: phase(timing, now).step,
              brief: briefState(m.key),
            },
          ]
        : [];
    });
    const starts = prepStarts(
      seen.current?.steps ?? new Map(),
      sights,
      told.current,
    );
    seen.current = {
      event: eventKey,
      steps: new Map(sights.map((s) => [s.key, s.step])),
    };
    for (const key of starts) notify(prepNotice(key)).catch(() => undefined);
  }, [now]);
}

export function useLiveAlerts() {
  usePrepAlerts();
  const { snapshot, pits } = useLive();
  const { eventKey } = useScoutData();
  const team = useMyTeam();
  const seen = useRef<{ event: string; snapshot: NexusSnapshot } | null>(null);
  const told = useRef(new Set<string>());

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new answer is the trigger
  useEffect(() => {
    if (!snapshot) return;
    if (seen.current?.event !== eventKey) {
      seen.current = null;
      told.current = new Set();
    }
    const changes = queueChanges(
      seen.current?.snapshot ?? null,
      snapshot,
      team,
      told.current,
    );
    seen.current = { event: eventKey, snapshot };
    for (const m of changes) {
      notify(queueNotice(m, team, eventKey, pits[team])).catch(() => undefined);
    }
  }, [snapshot]);
}
