import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect } from "react";
import { useAuth } from "../auth/AuthProvider";
import { useCorrector } from "../corrections/useCorrect";
import type { Correction } from "../data/corrections";
import { createStore, storeFor, useStore } from "../data/store";
import { db } from "../firebase/client";
import { enqueueWrite } from "../outbox/outbox";
import type { ScheduledMatch } from "../scout/schedule";
import { useTrainingSession } from "../training/session";
import {
  parseRequest,
  type RescoutRequest,
  requestDoc,
  rescoutPath,
  type WrongRobotEntry,
  wrongRobotRequests,
} from "./model";

export interface RescoutFeed {
  items: RescoutRequest[];
  ready: boolean;
  settled: boolean;
  failed: boolean;
}

const idle: RescoutFeed = {
  items: [],
  ready: false,
  settled: false,
  failed: false,
};

const makeStore = (eventKey: string) =>
  createStore<RescoutFeed>(idle, (set, get) =>
    onSnapshot(
      query(
        collection(db, "rescoutRequests"),
        where("eventKey", "==", eventKey),
      ),
      { includeMetadataChanges: true },
      (snap) =>
        set({
          items: snap.docs.flatMap((d) => {
            const request = parseRequest(d.id, d.data());
            return request ? [request] : [];
          }),
          ready: true,
          settled: !snap.metadata.fromCache,
          failed: false,
        }),
      (error) => {
        console.warn("Could not read rescoutRequests", error);
        set({ ...get(), ready: true, failed: true });
      },
    ),
  );

export function useRescouts(eventKey: string): RescoutFeed {
  const signedIn = useAuth().status === "signed-in" && eventKey !== "";
  const training = useTrainingSession() !== null;
  const store =
    signedIn && !training
      ? storeFor(`rescoutRequests:${eventKey}`, () => makeStore(eventKey))
      : null;
  return useStore(store, idle);
}

export async function saveRequest(request: RescoutRequest): Promise<void> {
  await enqueueWrite(
    rescoutPath(request.id),
    requestDoc(request),
    `Rescout of team ${request.teamNumber}`,
  );
}

const tried = new Set<string>();

export function useAutoRescout(input: {
  eventKey: string;
  entries: WrongRobotEntry[];
  corrections: Correction[];
  requests: RescoutFeed;
  schedule: ScheduledMatch[];
  ready: boolean;
}) {
  const { eventKey, entries, corrections, requests, schedule, ready } = input;
  const { canCorrect, author } = useCorrector(eventKey);
  useEffect(() => {
    if (!canCorrect || !ready || !requests.settled) return;
    const asks = wrongRobotRequests({
      eventKey,
      entries,
      corrections,
      requests: requests.items,
      schedule,
      author: { uid: author.uid, displayName: author.displayName },
      nowMs: Date.now(),
    });
    for (const ask of asks) {
      if (tried.has(ask.id)) continue;
      tried.add(ask.id);
      saveRequest(ask).catch(() => tried.delete(ask.id));
    }
  }, [
    canCorrect,
    ready,
    requests,
    eventKey,
    entries,
    corrections,
    schedule,
    author.uid,
    author.displayName,
  ]);
}
