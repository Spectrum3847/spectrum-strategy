import {
  collection,
  onSnapshot,
  type Query,
  query,
  where,
} from "firebase/firestore";
import { useAuth } from "../auth/AuthProvider";
import { db } from "../firebase/client";
import { enqueueWrite } from "../outbox/outbox";
import { useTrainingSession } from "../training/session";
import {
  type Correction,
  correctionDoc,
  parseCorrection,
  type RecordKind,
} from "./corrections";
import { type Feed, feedStore, idleFeed, storeFor, useStore } from "./store";

const watch =
  (q: Query, keep: (c: Correction) => boolean = () => true) =>
  (onItems: (items: Correction[]) => void, onError: () => void) =>
    onSnapshot(
      q,
      (snap) =>
        onItems(
          snap.docs.map((d) => parseCorrection(d.id, d.data())).filter(keep),
        ),
      (error) => {
        console.warn("Could not read entryCorrections", error);
        onError();
      },
    );

export function useCorrections(eventKey: string): Feed<Correction> {
  const signedIn = useAuth().status === "signed-in" && eventKey !== "";
  const training = useTrainingSession() !== null;
  const store =
    signedIn && !training
      ? storeFor(`entryCorrections:${eventKey}`, () =>
          feedStore<Correction>(
            watch(
              query(
                collection(db, "entryCorrections"),
                where("eventKey", "==", eventKey),
              ),
              (c) => c.kind === "match",
            ),
          ),
        )
      : null;
  return useStore(store, idleFeed);
}

export function useKindCorrections(kind: RecordKind): Feed<Correction> {
  const signedIn = useAuth().status === "signed-in";
  const training = useTrainingSession() !== null;
  const store =
    signedIn && !training
      ? storeFor(`entryCorrections:kind:${kind}`, () =>
          feedStore<Correction>(
            watch(
              query(
                collection(db, "entryCorrections"),
                where("kind", "==", kind),
              ),
            ),
          ),
        )
      : null;
  return useStore(store, idleFeed);
}

export async function saveCorrection(
  correction: Correction,
  label: string,
): Promise<void> {
  await enqueueWrite(
    `entryCorrections/${correction.id}`,
    correctionDoc(correction),
    label,
  );
}
