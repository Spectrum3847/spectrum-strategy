import type { NoShow } from "../data/noShows";
import type {
  EventEntry,
  PitEntry,
  PrescoutEntry,
  TrexReport,
} from "../data/parse";
import { noteId, type TeamNote } from "../data/teamNotes";
import type { ScoutConfig } from "../scout/config";
import type { TraitDef } from "../trex/traits";
import { allNotes, commentsFor, type TeamComment } from "./format";

const newest = (a: { updatedAt: string }, b: { updatedAt: string }) =>
  b.updatedAt.localeCompare(a.updatedAt);

export function notesByTeam(input: {
  teams: number[];
  eventKey: string;
  config: ScoutConfig;
  entries: EventEntry[];
  pit: { config: ScoutConfig; entries: PitEntry[] };
  prescout: { config: ScoutConfig; entries: PrescoutEntry[] };
  trex: TrexReport[];
  traits?: readonly TraitDef[];
  notes: TeamNote[];
  noShows?: readonly NoShow[];
}): Map<number, TeamComment[]> {
  const out = new Map<number, TeamComment[]>();
  for (const team of input.teams) {
    out.set(
      team,
      allNotes({
        scout: commentsFor(
          input.config,
          input.entries.filter((e) => e.teamNumber === team),
        ),
        pit: {
          config: input.pit.config,
          entries: input.pit.entries
            .filter((e) => e.teamNumber === team)
            .sort(newest),
        },
        prescout: {
          config: input.prescout.config,
          entries: input.prescout.entries
            .filter((e) => e.teamNumber === team)
            .sort(newest),
        },
        trex: input.trex.filter(
          (r) =>
            r.teamNumber === team &&
            r.report.trim() !== "" &&
            (r.eventKey === "" || r.eventKey === input.eventKey),
        ),
        ...(input.traits ? { traits: input.traits } : {}),
        note:
          input.notes.find((n) => n.id === noteId(input.eventKey, team)) ??
          null,
        noShows: input.noShows?.filter((n) => n.team === team) ?? [],
      }),
    );
  }
  return out;
}
