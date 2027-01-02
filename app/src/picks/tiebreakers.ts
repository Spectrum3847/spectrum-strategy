import { noShowList } from "../data/noShows";
import { cleanDefender, defends, foulLimit } from "./defense";
import type { TeamFacts } from "./facts";
import { recentMatches } from "./incidents";
import type { Slot } from "./value";

export interface Tiebreaker {
  text: string;
  tone: "good" | "bad" | "info";
  slot: Slot | "both" | "page";
}

const endgameHeavy = 0.35;
const foulsNoted = 1;
const formChange = 3;
const formMatches = 6;

const pct = (n: number) => `${Math.round(n * 100)}%`;
const per = (n: number) => n.toFixed(1);

export function tiebreakers(f: TeamFacts): Tiebreaker[] {
  const out: Tiebreaker[] = [];
  const matches = f.matches ?? 0;
  const inc = f.incidents;
  const missedLately = inc?.noShows.some((n) => n.recent) ?? false;
  if (inc && inc.recent.length > 0) {
    out.push({
      text: `Died in ${inc.recent.join(", ")}, within its last ${recentMatches} matches. Recent breakdowns tend to repeat.`,
      tone: "bad",
      slot: "both",
    });
  } else if (
    inc &&
    inc.died.length > 0 &&
    matches > recentMatches &&
    !missedLately
  ) {
    out.push({
      text: `Died in ${inc.died.join(", ")}, clean in its last ${recentMatches} matches. Probably fixed: ask in the pits.`,
      tone: "info",
      slot: "both",
    });
  }
  if (inc && inc.noShows.length > 0) {
    out.push({
      text: missedLately
        ? `No-show in ${noShowList(inc.noShows)}, within its last ${recentMatches} matches. Ask if it can happen again.`
        : `No-show in ${noShowList(inc.noShows)}. It has played since.`,
      tone: missedLately ? "bad" : "info",
      slot: "both",
    });
  }
  if (f.lostWithUs && f.lostWithUs.length > 0) {
    out.push({
      text: `Lost ${f.lostWithUs.join(", ")} with us. Treat it as a warning.`,
      tone: "bad",
      slot: "second",
    });
  }
  const start = f.seasonStart?.start ?? null;
  if (start !== null && f.epa !== null && matches >= formMatches) {
    const change = f.epa - start;
    if (Math.abs(change) >= formChange) {
      out.push({
        text: `Its EPA is ${per(Math.abs(change))} ${change > 0 ? "above" : "below"} where it started this event.`,
        tone: change > 0 ? "good" : "bad",
        slot: "both",
      });
    }
  }
  const earlier = f.earlierEvents;
  const first =
    earlier != null
      ? earlier.length === 0
      : (f.seasonStart?.firstEvent ?? null);
  if (first === true) {
    out.push({
      text: "First event of the season. Teams at their first event tend to play below their rating.",
      tone: "bad",
      slot: "both",
    });
  } else if (first === false) {
    const last = earlier?.at(-1);
    out.push({
      text:
        earlier && last
          ? `Played ${earlier.length} ${earlier.length === 1 ? "event" : "events"} this season before this one (latest: ${last}).`
          : "Played an earlier event this season.",
      tone: "good",
      slot: "page",
    });
  }
  const p = f.points;
  const total = p ? p.auto + p.teleop + p.endgame : 0;
  if (p && total > 0 && p.endgame / total >= endgameHeavy) {
    out.push({
      text: `${pct(p.endgame / total)} of its points are endgame, which count for less than teleop.`,
      tone: "bad",
      slot: "both",
    });
  }
  if (defends(f)) {
    const played = Math.round((f.defenseShare ?? 0) * matches);
    const fouls = f.defenseFouls ?? null;
    if (cleanDefender(f)) {
      out.push({
        text: `Clean defender: ${played} of ${matches} matches${fouls === null ? "" : `, ${per(fouls)} fouls a match`}.`,
        tone: "good",
        slot: "second",
      });
    } else if (fouls !== null && fouls >= foulLimit) {
      out.push({
        text: `Defends with fouls: ${per(fouls)} a match. Foul points are lost points.`,
        tone: "bad",
        slot: "second",
      });
    } else {
      out.push({
        text: "Defends, with a card on record. A card on defense costs the alliance.",
        tone: "bad",
        slot: "second",
      });
    }
  } else if ((f.fouls ?? 0) >= foulsNoted) {
    out.push({
      text: `Causes ${per(f.fouls ?? 0)} fouls a match.`,
      tone: "bad",
      slot: "both",
    });
  }
  return out;
}

export const forSlot = (list: Tiebreaker[], slot?: Slot): Tiebreaker[] =>
  slot ? list.filter((t) => t.slot === "both" || t.slot === slot) : list;
