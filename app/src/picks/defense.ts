import type { TeamFacts } from "./facts";

export const defenderShare = 0.3;
export const foulLimit = 0.5;

export const defends = (f: TeamFacts | undefined) =>
  (f?.defenseShare ?? 0) >= defenderShare;

const carded = (f: TeamFacts) =>
  !!f.incidents &&
  f.incidents.red.length +
    f.incidents.yellow.length +
    f.incidents.unknown.length >
    0;

export const cleanDefender = (f: TeamFacts | undefined): f is TeamFacts =>
  defends(f) && !!f && !carded(f) && (f.defenseFouls ?? 0) < foulLimit;
