import { useState } from "react";
import { useTrexReports } from "../data/useCollections";
import { type Section, sectionsFor } from "./assignments";
import { addColumn, removeColumn, renameColumn } from "./edit";
import {
  addTrait,
  deleteTrait,
  mayDeleteTrait,
  moveTrait,
  renameTrait,
  reportCounts,
  restoreTrait,
  retiredTraits,
  retireTrait,
  setGuide,
} from "./traitList";
import type { Anchors } from "./traits";
import { useTrexTables } from "./useAssignments";
import { useTableEdits } from "./useTableEdits";
import { useTraitEdits } from "./useTraits";

export function useGroups() {
  const tables = useTrexTables();
  const edits = useTableEdits(tables);
  const traitEdits = useTraitEdits();
  const reports = useTrexReports();
  const [error, setError] = useState("");
  const counts = reportCounts(reports.items);
  const sections = sectionsFor(
    traitEdits.traits,
    edits.assignments.columns,
    edits.teamList.columns,
  );
  const retired = retiredTraits(traitEdits.traits);

  async function withTrait(
    change: Parameters<typeof traitEdits.save>[0],
    after?: () => void,
  ) {
    if (after && edits.problem) {
      setError(edits.problem);
      return false;
    }
    const problem = await traitEdits.save(change);
    setError(problem ?? "");
    if (problem === null) after?.();
    return problem === null;
  }

  const columnsOf = (s: Section) => ({ a: s.assignmentKey, t: s.teamKey });
  const deletable = (key: string) => mayDeleteTrait(reports, counts, key);

  const actions = {
    add: async (name: string) => {
      let key = "";
      const ok = await withTrait(
        (list, deletedKeys) => {
          const next = addTrait(list, name, "", deletedKeys);
          key = next.key;
          return next.list;
        },
        () => {
          void edits.save("assignments", (c) => addColumn(c, key, name));
          void edits.save("teamList", (c) => addColumn(c, key, name));
        },
      );
      return ok ? key : null;
    },
    saveTrait: (
      s: Section | undefined,
      key: string,
      draft: { label: string; lookFor: string; anchors: Anchors },
    ) => {
      const { a, t } = s ? columnsOf(s) : { a: null, t: null };
      const renamed = s !== undefined && draft.label.trim() !== s.name;
      return withTrait(
        (l) =>
          setGuide(renameTrait(l, key, draft.label), key, {
            lookFor: draft.lookFor,
            anchors: draft.anchors,
          }),
        renamed
          ? () => {
              if (a) {
                void edits.save("assignments", (c) =>
                  renameColumn(c, a, draft.label),
                );
              }
              if (t) {
                void edits.save("teamList", (c) =>
                  renameColumn(c, t, draft.label),
                );
              }
            }
          : undefined,
      );
    },
    rename: (s: Section, name: string) => {
      const { a, t } = columnsOf(s);
      const columns = () => {
        if (a) void edits.save("assignments", (c) => renameColumn(c, a, name));
        if (t) void edits.save("teamList", (c) => renameColumn(c, t, name));
      };
      return s.trait === null
        ? Promise.resolve(void columns())
        : withTrait((l) => renameTrait(l, s.trait as string, name), columns);
    },
    move: (s: Section, delta: -1 | 1) =>
      s.trait === null
        ? Promise.resolve(false)
        : withTrait((l) => moveTrait(l, s.trait as string, delta)),
    remove: (s: Section) => {
      const { a, t } = columnsOf(s);
      const key = s.trait;
      if (key === null) {
        if (a) void edits.save("assignments", (c) => removeColumn(c, a));
        if (t) void edits.save("teamList", (c) => removeColumn(c, t));
        return Promise.resolve(edits.problem === null);
      }
      if (!deletable(key)) return withTrait((l) => retireTrait(l, key));
      return withTrait(
        (l) => deleteTrait(l, key),
        () => {
          if (a) void edits.save("assignments", (c) => removeColumn(c, a));
          if (t) void edits.save("teamList", (c) => removeColumn(c, t));
        },
      );
    },
    restore: (key: string) => withTrait((l) => restoreTrait(l, key)),
  };

  return {
    tables,
    edits,
    traitEdits,
    sections,
    retired,
    counts,
    deletable,
    actions,
    error: error || edits.error,
    clearError: () => setError(""),
  };
}

export type Groups = ReturnType<typeof useGroups>;
