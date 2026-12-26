import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useMemo } from "react";
import { useAuth } from "../auth/AuthProvider";
import { db } from "../firebase/client";
import { useOutbox } from "../outbox/useOutbox";
import { useTrainingSession } from "../training/session";
import { parseSkip, type Skip, withUnsent } from "./skips";
import { type Feed, feedStore, idleFeed, storeFor, useStore } from "./store";

const watchSkips =
  (eventKey: string) =>
  (onItems: (items: Skip[]) => void, onError: () => void) =>
    onSnapshot(
      query(collection(db, "scoutSkips"), where("eventKey", "==", eventKey)),
      (snap) => onItems(snap.docs.flatMap((d) => parseSkip(d.data()) ?? [])),
      (error) => {
        console.warn("Could not read scoutSkips", error);
        onError();
      },
    );

export function useSkips(eventKey: string): Feed<Skip> {
  const signedIn = useAuth().status === "signed-in" && eventKey !== "";
  const training = useTrainingSession() !== null;
  const outbox = useOutbox();
  const store =
    signedIn && !training
      ? storeFor(`scoutSkips:${eventKey}`, () =>
          feedStore<Skip>(watchSkips(eventKey)),
        )
      : null;
  const feed = useStore(store, idleFeed as Feed<Skip>);
  const json = JSON.stringify(
    training ? [] : withUnsent(feed.items, outbox, eventKey),
  );
  const items = useMemo(() => JSON.parse(json) as Skip[], [json]);
  return useMemo(() => ({ ...feed, items }), [feed, items]);
}
