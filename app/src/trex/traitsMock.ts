import { builtInList, type TraitList } from "./traitList";
import type { TraitDef } from "./traits";

let list: TraitList = builtInList;

export const setTraits = (traits: TraitDef[] | null) => {
  list = traits ? { ...builtInList, traits, saved: true } : builtInList;
};

const flags = { ready: true, failed: false, missing: false };

export const saves: Array<(list: TraitDef[]) => TraitDef[]> = [];

export const traitsModule = {
  useTraits: () => ({ list, ...flags }),
  useTraitEdits: () => ({
    list,
    traits: list.traits,
    ...flags,
    canSave: true,
    save: async (change: (list: TraitDef[]) => TraitDef[]) => {
      saves.push(change);
      return null;
    },
  }),
};
