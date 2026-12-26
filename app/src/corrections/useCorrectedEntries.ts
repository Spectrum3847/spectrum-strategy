import { useMemo } from "react";
import { useEventEntries } from "../data/entries";
import type { EventEntry } from "../data/parse";
import type { Feed } from "../data/store";
import { useCorrections } from "../data/useCorrections";
import { replaced } from "../scout/review";
import { applyCorrections, applyReview, type Corrected } from "./apply";

export type CountedEntry = Corrected<EventEntry> & { rawTeamNumber: number };

export interface CorrectedFeed extends Feed<CountedEntry> {
  correctionsFailed: boolean;
}

export function useCorrectedEntries(
  eventKey: string,
  counted = true,
): CorrectedFeed {
  const entries = useEventEntries(eventKey);
  const corrections = useCorrections(eventKey);
  const items = useMemo(() => {
    const corrected = applyCorrections(entries.items, corrections.items);
    if (counted) return applyReview(corrected);
    const gone = replaced(corrected);
    return corrected
      .filter((e) => !gone.has(e.id))
      .map((e) => ({ ...e, rawTeamNumber: e.teamNumber }));
  }, [entries.items, corrections.items, counted]);
  return {
    items,
    ready: entries.ready,
    failed: entries.failed,
    correctionsFailed: corrections.failed,
  };
}
