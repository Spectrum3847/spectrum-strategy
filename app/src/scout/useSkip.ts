import { type RefObject, useRef, useState } from "react";
import { matchLabel } from "../data/matchKey";
import {
  canSkip,
  isPlayoffKey,
  newSkip,
  type Skip,
  type SkipReason,
  skipFor,
} from "../data/skips";
import type { SavedEntry } from "./local";
import type { Delivery } from "./ScoutForm";
import type { RemoteEntry } from "./schedule";

export interface SkipStore {
  items: readonly Skip[];
  add(skip: Skip): Promise<void>;
  remove(skip: Skip): Promise<void>;
  deliveryOf(id: string): Delivery | undefined;
}

export function useSkip<S>(input: {
  skips: SkipStore | undefined;
  author: { uid: string | null; displayName: string | null };
  eventKey: string;
  matchKey: string | null;
  matchNumber: number | null;
  station: string | null;
  saved: readonly SavedEntry[];
  remote: readonly RemoteEntry[];
  touched: RefObject<boolean | null>;
  snapshot(): S;
  restore(snapshot: S): void;
  advance(skip: Skip): void;
  setBusy(busy: boolean): void;
  setError(error: string): void;
}) {
  const { skips, author, eventKey, matchKey, matchNumber, station } = input;
  const [undo, setUndo] = useState<{
    skip: Skip;
    previous: Skip | undefined;
    label: string;
    form: S;
  } | null>(null);
  const restarts = useRef(0);

  const slot =
    skips && author.uid && eventKey && station && matchNumber
      ? newSkip({
          eventKey,
          tbaMatchKey: matchKey,
          matchNumber,
          station,
          reason: "missed_start",
          uid: author.uid,
          name: author.displayName ?? "",
        })
      : null;
  const here =
    slot && matchNumber
      ? skipFor(
          skips?.items ?? [],
          {
            key: slot.matchKey,
            compLevel: isPlayoffKey(slot.matchKey) ? "sf" : "qm",
            matchNumber,
            red: [],
            blue: [],
          },
          slot.station,
        )
      : undefined;
  const own = here !== undefined && here.authorUid === author.uid;

  async function write(change: () => Promise<void>, failure: string) {
    input.setBusy(true);
    try {
      await change();
      return true;
    } catch {
      input.setError(failure);
      return false;
    } finally {
      input.setBusy(false);
    }
  }

  return {
    here,
    own,
    canSkip:
      slot !== null &&
      matchNumber !== null &&
      canSkip({
        slot,
        matchNumber,
        skippedHere: here,
        saved: input.saved,
        remote: input.remote,
      }),
    last: undo,
    delivery: undo ? skips?.deliveryOf(undo.skip.id) : undefined,
    forget() {
      restarts.current += 1;
      setUndo(null);
    },
    async record(reason: SkipReason) {
      if (!skips || !slot) return;
      const skip = here ? { ...here, reason } : { ...slot, reason };
      const before = {
        skip,
        previous: here,
        label: matchKey ? matchLabel(matchKey) : `match ${matchNumber}`,
        form: input.snapshot(),
      };
      const recorded = await write(
        () => skips.add(skip),
        "Could not record the skip. Nothing was changed.",
      );
      if (!recorded) return;
      input.advance(skip);
      setUndo(before);
    },
    async undoLast() {
      if (!skips || !undo) return;
      const at = restarts.current;
      const { skip, previous, form } = undo;
      const undone = await write(
        () => (previous ? skips.add(previous) : skips.remove(skip)),
        "Could not undo the skip.",
      );
      if (!undone) return;
      setUndo(null);
      if (restarts.current === at && !input.touched.current) {
        input.restore(form);
      }
    },
    async undoHere() {
      if (!skips || !here || !own) return;
      if (await write(() => skips.remove(here), "Could not undo the skip.")) {
        setUndo((u) => (u?.skip.id === here.id ? null : u));
      }
    },
  };
}
