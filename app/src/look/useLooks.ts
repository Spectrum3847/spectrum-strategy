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
import { parseTeamLook, type TeamLook } from "./document";

const watchLooks =
  (eventKey: string) =>
  (onItems: (items: TeamLook[]) => void, onError: () => void) =>
    onSnapshot(
      query(collection(db, "teamLooks"), where("eventKey", "==", eventKey)),
      (snap) =>
        onItems(
          snap.docs.flatMap((d) => {
            const look = parseTeamLook(d.id, d.data(), eventKey);
            return look ? [look] : [];
          }),
        ),
      (error) => {
        console.warn("Could not read teamLooks", error);
        onError();
      },
    );

export function useLooks(eventKey: string): Feed<TeamLook> {
  const signedIn = useAuth().status === "signed-in" && eventKey !== "";
  const store = signedIn
    ? storeFor(`teamLooks:${eventKey}`, () =>
        feedStore<TeamLook>(watchLooks(eventKey)),
      )
    : null;
  return useStore(store, idleFeed);
}
