import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useAuth } from "../auth/AuthProvider";
import {
  type Feed,
  feedStore,
  idleFeed,
  storeFor,
  useStore,
} from "../data/store";
import { db } from "../firebase/client";
import { type AwayMark, parseAwayMark } from "./tryLater";

const watchMarks =
  (eventKey: string) =>
  (onItems: (items: AwayMark[]) => void, onError: () => void) =>
    onSnapshot(
      query(collection(db, "pitAway"), where("eventKey", "==", eventKey)),
      (snap) =>
        onItems(
          snap.docs.flatMap((d) => {
            const mark = parseAwayMark(d.data(), eventKey);
            return mark ? [mark] : [];
          }),
        ),
      (error) => {
        console.warn("Could not read pitAway", error);
        onError();
      },
    );

export function useAwayMarks(eventKey: string): Feed<AwayMark> {
  const signedIn = useAuth().status === "signed-in" && eventKey !== "";
  const store = signedIn
    ? storeFor(`pitAway:${eventKey}`, () =>
        feedStore<AwayMark>(watchMarks(eventKey)),
      )
    : null;
  return useStore(store, idleFeed);
}
