import { useMemo } from "react";
import { useAuth } from "../auth/AuthProvider";
import { cachedMatchConfig } from "../scout/activeConfig";
import { watchEventEntries } from "../scout/remote";
import { withoutImportedCopies } from "../scout/scan";
import { useTrainingEntries } from "../training/entries";
import { useTrainingSession } from "../training/session";
import { configSeason, hasForm } from "./formConfig";
import type { EventEntry } from "./parse";
import { type Feed, feedStore, idleFeed, storeFor, useStore } from "./store";

export function useEventEntries(eventKey: string): Feed<EventEntry> {
  const signedIn = useAuth().status === "signed-in";
  const training = useTrainingSession() !== null;
  const local = useTrainingEntries();
  const store =
    signedIn && eventKey !== "" && !training
      ? storeFor(`entries:${eventKey}`, () =>
          feedStore<EventEntry>((on, fail) =>
            watchEventEntries(eventKey, on, fail),
          ),
        )
      : null;
  const feed = useStore(store, idleFeed);
  const season = configSeason(eventKey);
  const live = useMemo(() => {
    const config = cachedMatchConfig(season);
    return hasForm(config)
      ? { ...feed, items: withoutImportedCopies(config, feed.items) }
      : feed;
  }, [feed, season]);
  const trained = useMemo(
    () => ({ items: local.entries, ready: true, failed: false }),
    [local],
  );
  return training ? trained : live;
}
