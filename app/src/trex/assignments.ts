import type { TraitDef } from "./traits";

type Raw = Record<string, unknown>;

const isRecord = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v : "");

export interface Column {
  key: string;
  name: string;
  items: string[];
}

function parseColumns(raw: unknown, itemsKey: "names" | "teams"): Column[] {
  if (!Array.isArray(raw)) return [];
  const out: Column[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const { key, name } = entry;
    if (typeof key !== "string" || key === "" || typeof name !== "string") {
      continue;
    }
    const list = entry[itemsKey];
    const items = Array.isArray(list)
      ? list.filter(
          (v): v is string => typeof v === "string" && v.trim() !== "",
        )
      : [];
    out.push({ key, name, items });
  }
  return out;
}

export interface Table {
  title: string;
  columns: Column[];
  authorUid: string;
  authorName: string;
  updatedAt: string;
}

function parseTable(data: Raw | null, itemsKey: "names" | "teams"): Table {
  return {
    title: text(data?.title),
    columns: parseColumns(data?.columns, itemsKey),
    authorUid: text(data?.authorUid),
    authorName: text(data?.authorDisplayName).trim(),
    updatedAt: text(data?.updatedAt),
  };
}

export const parseAssignments = (data: Raw | null) => parseTable(data, "names");
export const parseTeamList = (data: Raw | null) => parseTable(data, "teams");

export interface Section {
  name: string;
  scouters: string[];
  teams: string[];
  assignmentKey: string | null;
  teamKey: string | null;
  trait: string | null;
}

const norm = (s: string) => s.trim().toLowerCase();

export function mergeSections(
  assignments: Column[],
  teamColumns: Column[],
): Section[] {
  const used = new Set<number>();
  const sections: Section[] = assignments.map((column) => {
    const at = teamColumns.findIndex(
      (t, i) => !used.has(i) && norm(t.name) === norm(column.name),
    );
    if (at !== -1) used.add(at);
    return {
      name: column.name,
      scouters: column.items,
      teams: at === -1 ? [] : (teamColumns[at]?.items ?? []),
      assignmentKey: column.key,
      teamKey: teamColumns[at]?.key ?? null,
      trait: null,
    };
  });
  teamColumns.forEach((t, i) => {
    if (!used.has(i)) {
      sections.push({
        name: t.name,
        scouters: [],
        teams: t.items,
        assignmentKey: null,
        teamKey: t.key,
        trait: null,
      });
    }
  });
  return sections;
}

function claim(
  traits: readonly TraitDef[],
  columns: readonly Column[],
): Map<string, number> {
  const owner = new Map<string, number>();
  const taken = new Set<number>();
  const take = (match: (c: Column, t: TraitDef) => boolean) => {
    for (const t of traits) {
      if (owner.has(t.key)) continue;
      const at = columns.findIndex((c, i) => !taken.has(i) && match(c, t));
      if (at !== -1) {
        owner.set(t.key, at);
        taken.add(at);
      }
    }
  };
  take((c, t) => c.key === t.key);
  take((c, t) => norm(c.name) === norm(t.label));
  return owner;
}

export function sectionsFor(
  traits: readonly TraitDef[],
  assignments: readonly Column[],
  teamColumns: readonly Column[],
): Section[] {
  const a = claim(traits, assignments);
  const t = claim(traits, teamColumns);
  const own = new Set([...a.values()].map((i) => assignments[i]?.key));
  const ownTeam = new Set([...t.values()].map((i) => teamColumns[i]?.key));
  const grouped: Section[] = traits
    .filter((trait) => !trait.retired)
    .map((trait) => {
      const aCol = assignments[a.get(trait.key) ?? -1];
      const tCol = teamColumns[t.get(trait.key) ?? -1];
      return {
        name: trait.label,
        scouters: aCol?.items ?? [],
        teams: tCol?.items ?? [],
        assignmentKey: aCol?.key ?? null,
        teamKey: tCol?.key ?? null,
        trait: trait.key,
      };
    });
  const custom = mergeSections(
    assignments.filter((c) => !own.has(c.key)),
    teamColumns.filter((c) => !ownTeam.has(c.key)),
  );
  return [...grouped, ...custom];
}

export const isAssignedTo = (section: Section, name: string) =>
  name.trim() !== "" && section.scouters.some((s) => norm(s) === norm(name));

export const totalTeams = (columns: Column[]) =>
  columns.reduce((sum, c) => sum + c.items.length, 0);
