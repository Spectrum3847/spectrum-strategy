import { type Column, isAssignedTo, type Section } from "../trex/assignments";

export interface PitGroup {
  name: string;
  members: string[];
  teams: number[];
  mine: boolean;
  trait: string | null;
}

const isTeam = (s: string) => /^\d{1,5}$/.test(s.trim());

export interface Grouping {
  groups: PitGroup[];
  unassigned: number[];
  notes: string[];
}

export const pitTeams = (
  eventTeams: readonly number[],
  ours: number,
): number[] => eventTeams.filter((t) => t !== ours);

export function groupTeams(
  sections: readonly Section[],
  eventTeams: readonly number[],
  me: string,
  ours?: number,
): Grouping {
  const atEvent = new Set(eventTeams);
  const owner = new Map<number, string>();
  const notes: string[] = [];
  const groups: PitGroup[] = [];
  for (const section of sections) {
    const teams: number[] = [];
    for (const raw of section.teams) {
      const text = raw.trim();
      const team = isTeam(text) ? Number(text) : null;
      if (team !== null && team === ours) continue;
      if (team === null || !atEvent.has(team)) {
        notes.push(
          `${section.name || "Untitled"}: ${text} is not a team at this event.`,
        );
      } else if (owner.has(team)) {
        notes.push(
          `Team ${team} is in ${owner.get(team)} and ${section.name || "Untitled"}.`,
        );
      } else {
        owner.set(team, section.name || "Untitled");
        teams.push(team);
      }
    }
    if (teams.length === 0 && section.scouters.length === 0) continue;
    groups.push({
      name: section.name || "Untitled",
      members: section.scouters,
      teams: teams.sort((a, b) => a - b),
      mine: isAssignedTo(section, me),
      trait: section.trait,
    });
  }
  return {
    groups: [...groups.filter((g) => g.mine), ...groups.filter((g) => !g.mine)],
    unassigned: eventTeams.filter((t) => !owner.has(t)),
    notes,
  };
}

export function splitTeams(teams: readonly number[], n: number): number[][] {
  const out: number[][] = Array.from({ length: Math.max(n, 0) }, () => []);
  [...teams]
    .sort((a, b) => a - b)
    .forEach((t, i) => {
      out[i % n]?.push(t);
    });
  return out;
}

export function dealTeams(
  columns: readonly Column[],
  sections: readonly Section[],
  teams: readonly number[],
  newKey: () => string,
): Column[] {
  const parts = splitTeams(teams, sections.length);
  const byKey = new Map<string, string[]>();
  const added: Column[] = [];
  sections.forEach((section, i) => {
    const items = (parts[i] ?? []).map(String);
    if (section.teamKey) byKey.set(section.teamKey, items);
    else added.push({ key: newKey(), name: section.name, items });
  });
  return [
    ...columns.map((c) =>
      byKey.has(c.key) ? { ...c, items: byKey.get(c.key) ?? [] } : c,
    ),
    ...added,
  ];
}
