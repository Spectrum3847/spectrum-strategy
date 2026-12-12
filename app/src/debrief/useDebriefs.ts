import { collection, onSnapshot } from "firebase/firestore";
import { useAuth } from "../auth/AuthProvider";
import {
  type Feed,
  feedStore,
  idleFeed,
  storeFor,
  useStore,
} from "../data/store";
import { db } from "../firebase/client";
import { enqueueWrite } from "../outbox/outbox";
import {
  type Author,
  applyLessons,
  type BriefSnapshot,
  type Debrief,
  debriefDoc,
  type Lessons,
  lessonsDoc,
  parseDebrief,
  parseLessons,
  parseSnapshot,
  snapshotDoc,
} from "./model";

type Parse<T> = (id: string, data: Record<string, unknown>) => T;

function watch<T>(name: string, parse: Parse<T>) {
  return (onItems: (items: T[]) => void, onError: () => void) =>
    onSnapshot(
      collection(db, name),
      (snap) => onItems(snap.docs.map((d) => parse(d.id, d.data()))),
      (error) => {
        console.warn(`Could not read ${name}`, error);
        onError();
      },
    );
}

export function useCollection<T>(name: string, parse: Parse<T>): Feed<T> {
  const signedIn = useAuth().status === "signed-in";
  const store = signedIn
    ? storeFor(name, () => feedStore<T>(watch(name, parse)))
    : null;
  return useStore(store, idleFeed);
}

export const useDebriefs = (): Feed<Debrief> =>
  useCollection("matchDebriefs", parseDebrief);
export const useSnapshots = (): Feed<BriefSnapshot> =>
  useCollection("briefSnapshots", parseSnapshot);
export const useLessons = (): Feed<Lessons> =>
  useCollection("eventLessons", parseLessons);

export const debriefPath = (id: string) => `matchDebriefs/${id}`;

export const saveDebrief = (next: Debrief, label: string): Promise<string> =>
  enqueueWrite(debriefPath(next.id), debriefDoc(next), label);

export function saveSnapshot(
  snapshot: BriefSnapshot,
  label: string,
): Promise<string> {
  return enqueueWrite(
    `briefSnapshots/${snapshot.id}`,
    snapshotDoc(snapshot),
    label,
  );
}

export const lessonsPath = (eventKey: string) => `eventLessons/${eventKey}`;

export function saveLessons(
  prev: Lessons,
  items: string[],
  author: Author,
  label: string,
): Promise<string> {
  const next = applyLessons(prev, items, author, Date.now());
  return enqueueWrite(lessonsPath(next.eventKey), lessonsDoc(next), label);
}
