import { useAuth } from "../auth/AuthProvider";
import { isLead } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import {
  type Correction,
  type CorrectionAuthor,
  type CorrectionKind,
  correctionId,
  type HistoryHow,
  nextCorrection,
} from "../data/corrections";
import type { EventEntry } from "../data/parse";
import { saveCorrection } from "../data/useCorrections";
import { useOutbox } from "../outbox/useOutbox";
import type { Values } from "../scout/config";
import { DeliveryLine } from "../scout/ScoutForm";
import { useTrainingSession } from "../training/session";
import type { Corrected } from "./apply";
import { appendHistory, diffFields, stamp } from "./history";
import { entryLabel } from "./rows";

export function useCorrector(eventKey?: string): {
  canCorrect: boolean;
  author: CorrectionAuthor;
} {
  const auth = useAuth();
  const roles = useRoles();
  const training = useTrainingSession() !== null;
  const canCorrect =
    roles.status === "ready" &&
    isLead(roles.roles) &&
    auth.status === "signed-in" &&
    auth.uid !== null &&
    eventKey !== "" &&
    !training;
  return {
    canCorrect,
    author: {
      uid: auth.uid ?? "",
      displayName:
        (roles.status === "ready" ? roles.displayName : "") ||
        auth.displayName ||
        "",
    },
  };
}

export interface Subject {
  kind: CorrectionKind;
  id: string;
  eventKey: string;
  label: string;
}

export interface Current {
  values: Values;
  rawValues: Values;
  correction: Correction | null;
}

export async function saveRecordCorrection(
  subject: Subject,
  current: Current,
  author: CorrectionAuthor,
  fields: Values,
  note: string,
  how: HistoryHow = "form",
): Promise<Correction> {
  const now = Date.now();
  const changes = diffFields(
    current.values,
    { ...current.rawValues, ...fields },
    [...Object.keys(current.correction?.fields ?? {}), ...Object.keys(fields)],
  );
  const next = nextCorrection(
    current.correction,
    subject.id,
    subject.eventKey,
    fields,
    note,
    author,
    now,
    appendHistory(
      current.correction?.history ?? [],
      stamp(changes, how, author, now),
    ),
    subject.kind,
  );
  await saveCorrection(next, subject.label);
  return next;
}

export const matchSubject = (
  entry: EventEntry,
  eventKey: string,
  team = entry.teamNumber,
): Subject => ({
  kind: "match",
  id: entry.id,
  eventKey,
  label: `Correction for team ${team}, ${entryLabel(entry)}`,
});

export const entryCurrent = (entry: Corrected<{ fieldValues: Values }>) => ({
  values: entry.fieldValues,
  rawValues: entry.rawValues,
  correction: entry.correction,
});

export function saveEntryCorrection(
  entry: Corrected<EventEntry>,
  team: number,
  eventKey: string,
  author: CorrectionAuthor,
  fields: Values,
  note: string,
  how: HistoryHow = "form",
): Promise<Correction> {
  return saveRecordCorrection(
    matchSubject(entry, eventKey, team),
    entryCurrent(entry),
    author,
    fields,
    note,
    how,
  );
}

export function CorrectionDelivery({
  entryId,
  kind = "match",
}: {
  entryId: string;
  kind?: CorrectionKind;
}) {
  const signedIn = useAuth().status === "signed-in";
  const sent = useOutbox().find(
    (i) => i.path === `entryCorrections/${correctionId(kind, entryId)}`,
  );
  if (!sent) return null;
  return (
    <p className="secondary" role="status">
      <DeliveryLine
        delivery={{
          status: sent.status,
          ...(sent.error ? { error: sent.error } : {}),
        }}
        signedIn={signedIn}
      />
    </p>
  );
}
