import { useMemo } from "react";
import { ofSeason } from "../data/formConfig";
import type { PitEntry, PrescoutEntry } from "../data/parse";
import type { Feed } from "../data/store";
import {
  usePitEntries,
  usePrescoutEntries,
  useTrexReports,
} from "../data/useCollections";
import { useKindCorrections } from "../data/useCorrections";
import { useScoutData } from "../scout/ScoutData";
import { applyCorrections, type Corrected } from "./apply";
import { applyTrexCorrections, type CorrectedReport } from "./trex";

export interface CorrectedRecords<T> extends Feed<T> {
  correctionsFailed: boolean;
}

export function useCorrectedPit(): CorrectedRecords<Corrected<PitEntry>> {
  const records = usePitEntries();
  const { eventKey } = useScoutData();
  const corrections = useKindCorrections("pit");
  const items = useMemo(
    () =>
      applyCorrections(
        ofSeason(records.items, eventKey),
        corrections.items,
        "pit",
      ),
    [records.items, eventKey, corrections.items],
  );
  return { ...records, items, correctionsFailed: corrections.failed };
}

export function useCorrectedPrescout(): CorrectedRecords<
  Corrected<PrescoutEntry>
> {
  const records = usePrescoutEntries();
  const { eventKey } = useScoutData();
  const corrections = useKindCorrections("prescout");
  const items = useMemo(
    () =>
      applyCorrections(
        ofSeason(records.items, eventKey),
        corrections.items,
        "prescout",
      ),
    [records.items, eventKey, corrections.items],
  );
  return { ...records, items, correctionsFailed: corrections.failed };
}

export function useCorrectedTrex(): CorrectedRecords<CorrectedReport> {
  const records = useTrexReports();
  const corrections = useKindCorrections("trex");
  const items = useMemo(
    () => applyTrexCorrections(records.items, corrections.items),
    [records.items, corrections.items],
  );
  return { ...records, items, correctionsFailed: corrections.failed };
}
