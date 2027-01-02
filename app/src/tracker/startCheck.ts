import { type AccuracyEntry, scoutOf } from "../accuracy/opr";
import type { EventMatch } from "../data/tbaEvent";
import { startField } from "../match/startConflicts";
import { labelForStored, type ScoutConfig } from "../scout/config";
import type { TrackerData } from "./data";

export const minPerScout = 5;
export const minOverall = 20;

export interface StartPair {
  team: number;
  match: string;
  said: string;
  saw: string;
  agree: boolean;
}

export interface ScoutStarts {
  name: string;
  pairs: StartPair[];
  agree: number;
  enough: boolean;
}

export interface StartCheck {
  pairs: StartPair[];
  agree: number;
  scouts: ScoutStarts[];
  enough: boolean;
}

const lower = (s: string) => s.trim().toLowerCase();

export function startCheck(
  data: TrackerData,
  config: ScoutConfig,
  entries: AccuracyEntry[],
  matches: EventMatch[],
): StartCheck {
  const field = startField(config);
  const scheduled = new Set(
    matches.flatMap((m) =>
      [...m.red, ...m.blue].map((team) => `${m.key.toLowerCase()}:${team}`),
    ),
  );
  const prefix = `${data.event.toLowerCase()}_`;
  const seen = new Map<string, string>();
  for (const [team, info] of data.teams) {
    for (const run of info.autos) {
      if (run.startSource === "seen" && run.startZone !== "") {
        seen.set(`${prefix}${run.match.toLowerCase()}:${team}`, run.startZone);
      }
    }
  }
  const own = entries.filter((e) => !e.addedManually);
  const keyOf = (e: AccuracyEntry) =>
    `${(e.tbaMatchKey ?? "").toLowerCase()}:${e.teamNumber}`;
  const counts = new Map<string, number>();
  for (const e of own) counts.set(keyOf(e), (counts.get(keyOf(e)) ?? 0) + 1);
  const byScout = new Map<string, StartPair[]>();
  if (field) {
    for (const entry of own) {
      const key = keyOf(entry);
      if ((counts.get(key) ?? 0) > 1) continue;
      const saw = seen.get(key);
      const raw = entry.rawValues[field.code];
      const said =
        raw === undefined || raw === null
          ? ""
          : labelForStored(field, raw).trim();
      const name = scoutOf(entry);
      if (!saw || !scheduled.has(key) || !name) continue;
      if (said === "" || lower(said) === "no show") continue;
      const pair: StartPair = {
        team: entry.teamNumber,
        match: (entry.tbaMatchKey ?? "").toLowerCase().slice(prefix.length),
        said,
        saw,
        agree: lower(said) === lower(saw),
      };
      byScout.set(name, [...(byScout.get(name) ?? []), pair]);
    }
  }
  const scouts = [...byScout]
    .map(([name, pairs]) => ({
      name,
      pairs,
      agree: pairs.filter((p) => p.agree).length,
      enough: pairs.length >= minPerScout,
    }))
    .sort(
      (a, b) => b.pairs.length - a.pairs.length || a.name.localeCompare(b.name),
    );
  const pairs = scouts.flatMap((s) => s.pairs);
  return {
    pairs,
    agree: pairs.filter((p) => p.agree).length,
    scouts,
    enough: pairs.length >= minOverall,
  };
}
