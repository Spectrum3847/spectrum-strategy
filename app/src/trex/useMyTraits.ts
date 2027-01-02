import { useRoles } from "../auth/rolesContext";
import { isAssignedTo, type Section, sectionsFor } from "./assignments";
import { useTrexTables } from "./useAssignments";
import { useTraits } from "./useTraits";

export function useMyTraits(): {
  sections: Section[];
  mine: Section[];
  ready: boolean;
} {
  const roles = useRoles();
  const tables = useTrexTables();
  const { list } = useTraits();
  const me = roles.status === "ready" ? roles.displayName : "";
  const sections = sectionsFor(
    list.traits,
    tables.assignments.columns,
    tables.teamList.columns,
  );
  return {
    sections,
    mine: sections.filter((s) => s.trait !== null && isAssignedTo(s, me)),
    ready: tables.ready,
  };
}
