import { useMemo, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { storeFor, useStore } from "../data/store";
import { enqueueWrite } from "../outbox/outbox";
import { useOnline } from "../ui/useOnline";
import {
  builtInList,
  parseTraitList,
  problemWithTraits,
  type TraitList,
  toTraitDoc,
  traitListPath,
  withDeletedKeys,
} from "./traitList";
import type { TraitDef } from "./traits";
import { docStore, idleDoc } from "./useAssignments";

export interface Traits {
  list: TraitList;
  ready: boolean;
  failed: boolean;
  missing: boolean;
}

export function useTraits(): Traits {
  const signedIn = useAuth().status === "signed-in";
  const state = useStore(
    signedIn
      ? storeFor(`doc:${traitListPath}`, () => docStore(traitListPath))
      : null,
    idleDoc,
  );
  const list = useMemo(
    () => (state.data ? parseTraitList(state.data) : builtInList),
    [state.data],
  );
  return {
    list,
    ready: state.ready,
    failed: state.failed,
    missing: state.missing,
  };
}

const stamp = (l: TraitList) => Date.parse(l.updatedAt) || 0;

export function useTraitEdits() {
  const auth = useAuth();
  const online = useOnline();
  const base = useTraits();
  const [local, setLocal] = useState<TraitList | null>(null);
  const current: TraitList =
    local && stamp(local) >= stamp(base.list) ? local : base.list;
  const canSave = auth.status === "signed-in" && auth.uid !== null;

  async function save(
    change: (list: TraitDef[], deletedKeys: readonly string[]) => TraitDef[],
  ): Promise<string | null> {
    if (auth.uid === null) return "Sign in again to save changes.";
    if (!base.ready) return "The trait list is still loading. Try again.";
    if (base.failed)
      return "Could not read the trait list, so nothing was changed.";
    if (base.missing && !online) {
      return "Connect once to load the trait list before changing it.";
    }
    const next = change(current.traits, current.deletedKeys);
    const problem = problemWithTraits(next);
    if (problem) return problem;
    const now = new Date();
    const author = { uid: auth.uid, displayName: auth.displayName ?? "" };
    const deletedKeys = withDeletedKeys(
      current.deletedKeys,
      current.traits,
      next,
    );
    const doc = toTraitDoc(next, author, now, deletedKeys);
    const before = local;
    setLocal({
      traits: next,
      saved: true,
      deletedKeys,
      authorUid: author.uid,
      authorName: author.displayName,
      updatedAt: now.toISOString(),
    });
    try {
      await enqueueWrite(traitListPath, doc, "T-REx traits");
      return null;
    } catch (e) {
      setLocal(before);
      return e instanceof Error ? e.message : "Could not save the change.";
    }
  }

  return { ...base, list: current, traits: current.traits, canSave, save };
}
