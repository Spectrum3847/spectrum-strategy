import { useCallback, useMemo } from "react";
import { useAuth } from "../auth/AuthProvider";
import { enqueueDelete, enqueueWrite } from "../outbox/outbox";
import { awayAt, awayDocument, awayPath } from "./tryLater";
import { useAwayMarks } from "./useAwayMarks";

export function useTryLater(eventKey: string) {
  const auth = useAuth();
  const feed = useAwayMarks(eventKey);
  const away = useMemo(() => awayAt(feed.items), [feed.items]);

  const clear = useCallback(
    async (team: number) => {
      await enqueueDelete(
        awayPath(eventKey, team),
        `Try later cleared, team ${team}`,
      );
    },
    [eventKey],
  );

  return {
    away,
    marks: feed.items,
    ready: feed.ready,
    async mark(team: number) {
      if (!auth.uid) throw new Error("Not signed in");
      await enqueueWrite(
        awayPath(eventKey, team),
        awayDocument({
          eventKey,
          team,
          uid: auth.uid,
          name: auth.displayName ?? "",
          now: new Date(),
        }),
        `Try later, team ${team}`,
      );
    },
    clear,
  };
}
