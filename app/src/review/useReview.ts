import { useMemo } from "react";
import type { Correction } from "../data/corrections";
import { useEventEntries } from "../data/entries";
import type { EventEntry } from "../data/parse";
import { useCorrections } from "../data/useCorrections";
import {
  type RescoutFeed,
  useAutoRescout,
  useRescouts,
} from "../rescout/useRescouts";
import { type ReviewState, reviewState } from "../scout/review";
import { useScoutData } from "../scout/ScoutData";

export interface ReviewFeed {
  eventKey: string;
  state: ReviewState;
  corrections: Correction[];
  entries: EventEntry[];
  rescouts: RescoutFeed;
  ready: boolean;
  failed: boolean;
}

export function useReview(): ReviewFeed {
  const { eventKey, schedule } = useScoutData();
  const entries = useEventEntries(eventKey);
  const corrections = useCorrections(eventKey);
  const state = useMemo(
    () => reviewState(entries.items, corrections.items, schedule),
    [entries.items, corrections.items, schedule],
  );
  const rescouts = useRescouts(eventKey);
  const ready = entries.ready && corrections.ready;
  useAutoRescout({
    eventKey,
    entries: entries.items,
    corrections: corrections.items,
    requests: rescouts,
    schedule,
    ready,
  });
  return {
    eventKey,
    state,
    corrections: corrections.items,
    entries: entries.items,
    rescouts,
    ready,
    failed: entries.failed || corrections.failed,
  };
}
