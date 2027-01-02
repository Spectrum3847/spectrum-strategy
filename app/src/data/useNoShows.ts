import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useMemo } from "react";
import { useAuth } from "../auth/AuthProvider";
import { readsLeadPages } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { useCorrectedEntries } from "../corrections/useCorrectedEntries";
import { db } from "../firebase/client";
import { enqueueDelete, enqueueWrite } from "../outbox/outbox";
import { useOutbox } from "../outbox/useOutbox";
import { useScoutData } from "../scout/ScoutData";
import { useTrainingSession } from "../training/session";
import { matchLabel } from "./matchKey";
import {
  findNoShows,
  type NoShow,
  type NoShowDraft,
  type NoShowReason,
  noShowDocument,
  noShowPath,
  parseNoShowReason,
  withUnsent,
} from "./noShows";
import { type Feed, feedStore, idleFeed, storeFor, useStore } from "./store";

const watchReasons =
  (eventKey: string) =>
  (onItems: (items: NoShowReason[]) => void, onError: () => void) =>
    onSnapshot(
      query(collection(db, "noShowReasons"), where("eventKey", "==", eventKey)),
      (snap) =>
        onItems(snap.docs.flatMap((d) => parseNoShowReason(d.data()) ?? [])),
      (error) => {
        console.warn("Could not read noShowReasons", error);
        onError();
      },
    );

const name = (draft: NoShowDraft) =>
  `team ${draft.team}, ${matchLabel(draft.matchKey)}`;

export async function saveNoShowReason(draft: NoShowDraft): Promise<void> {
  await enqueueWrite(
    noShowPath(draft.id),
    noShowDocument(draft, new Date()),
    `No-show reason for ${name(draft)}`,
  );
}

export async function removeNoShowReason(draft: NoShowDraft): Promise<void> {
  await enqueueDelete(
    noShowPath(draft.id),
    `No-show reason removed for ${name(draft)}`,
  );
}

function useReader() {
  const roles = useRoles();
  const signedIn = useAuth().status === "signed-in";
  return signedIn && roles.status === "ready" && readsLeadPages(roles.roles);
}

export function useNoShowReasons(eventKey: string): Feed<NoShowReason> {
  const reader = useReader() && eventKey !== "";
  const training = useTrainingSession() !== null;
  const outbox = useOutbox();
  const store =
    reader && !training
      ? storeFor(`noShowReasons:${eventKey}`, () =>
          feedStore<NoShowReason>(watchReasons(eventKey)),
        )
      : null;
  const feed = useStore(store, idleFeed as Feed<NoShowReason>);
  const json = JSON.stringify(
    reader && !training ? withUnsent(feed.items, outbox, eventKey) : [],
  );
  const items = useMemo(() => JSON.parse(json) as NoShowReason[], [json]);
  return useMemo(() => ({ ...feed, items }), [feed, items]);
}

export interface NoShows {
  items: NoShow[];
  failed: boolean;
  canEdit: boolean;
}

export function useNoShows(eventKey: string): NoShows {
  const reader = useReader();
  const training = useTrainingSession() !== null;
  const { config } = useScoutData();
  const entries = useCorrectedEntries(eventKey);
  const reasons = useNoShowReasons(eventKey);
  const items = useMemo(
    () =>
      reader ? findNoShows(config, entries.items, reasons.items, eventKey) : [],
    [reader, config, entries.items, reasons.items, eventKey],
  );
  return {
    items,
    failed: reasons.failed,
    canEdit: reader && !training && reasons.ready,
  };
}
