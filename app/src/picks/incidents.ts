import { matchLabel, matchOrder, parseMatchKey } from "../data/matchKey";
import { type NoShow, noShowList, noShowText } from "../data/noShows";
import type { EventEntry } from "../data/parse";

const cardCode = "ryCard";
const diedCode = "dieCard";

export interface Incidents {
  red: string[];
  yellow: string[];
  unknown: string[];
  died: string[];
  recent: string[];
  noShows: { label: string; why: string; recent: boolean }[];
}

export const recentMatches = 3;

type Card = "yellow" | "unknown" | "red";
const severity: Record<Card, number> = { yellow: 0, unknown: 1, red: 2 };

function cardOf(raw: unknown): Card | null {
  if (raw === true) return "unknown";
  switch (String(raw)) {
    case "Yellow":
      return "yellow";
    case "Red":
      return "red";
    case "true":
      return "unknown";
    default:
      return null;
  }
}

const diedOf = (raw: unknown) => raw === true || raw === "true";

const cardText: Record<Card, string> = {
  red: "red card",
  yellow: "yellow card",
  unknown: "card",
};

export function entryIncidents(values: Record<string, unknown>): string {
  const card = cardOf(values[cardCode]);
  const text = [
    card ? cardText[card] : "",
    diedOf(values[diedCode]) ? "died" : "",
  ]
    .filter((p) => p !== "")
    .join(", ");
  return text === "" ? text : text[0]?.toUpperCase() + text.slice(1);
}

interface Where {
  id: string;
  order: number;
  label: string;
}

const unordered = Number.MAX_SAFE_INTEGER;

export function whereOf(entry: EventEntry): Where {
  const ref = entry.tbaMatchKey ? parseMatchKey(entry.tbaMatchKey) : null;
  if (ref) {
    const key = entry.tbaMatchKey ?? "";
    return {
      id: `${ref.level}${ref.set}m${ref.number}`,
      order: matchOrder(key),
      label: matchLabel(key),
    };
  }
  const typed = Number.parseInt(
    String(entry.fieldValues.matchNumber ?? ""),
    10,
  );
  if (Number.isInteger(typed) && typed > 0) {
    const key = `e_qm${typed}`;
    return {
      id: `qm1m${typed}`,
      order: matchOrder(key),
      label: matchLabel(key),
    };
  }
  return {
    id: `entry ${entry.id}`,
    order: unordered,
    label: "(no match number)",
  };
}

export function incidentsByTeam(
  entries: EventEntry[],
  noShows: readonly NoShow[] = [],
): Map<number, Incidents> {
  const cards = new Map<number, Map<string, { card: Card; at: Where }>>();
  const deaths = new Map<number, Map<string, Where>>();
  const played = new Map<number, Map<string, Where>>();
  for (const entry of entries) {
    const at = whereOf(entry);
    const seenBy = played.get(entry.teamNumber) ?? new Map<string, Where>();
    seenBy.set(at.id, at);
    played.set(entry.teamNumber, seenBy);
    const card = cardOf(entry.fieldValues[cardCode]);
    if (card) {
      const byMatch =
        cards.get(entry.teamNumber) ??
        new Map<string, { card: Card; at: Where }>();
      const seen = byMatch.get(at.id);
      if (!seen || severity[card] > severity[seen.card]) {
        byMatch.set(at.id, { card, at });
      }
      cards.set(entry.teamNumber, byMatch);
    }
    if (diedOf(entry.fieldValues[diedCode])) {
      const byMatch = deaths.get(entry.teamNumber) ?? new Map<string, Where>();
      byMatch.set(at.id, at);
      deaths.set(entry.teamNumber, byMatch);
    }
  }
  const labels = (found: Where[]) =>
    [...found].sort((a, b) => a.order - b.order).map((w) => w.label);
  const out = new Map<number, Incidents>();
  for (const team of new Set([
    ...cards.keys(),
    ...deaths.keys(),
    ...noShows.map((n) => n.team),
  ])) {
    const byMatch = [...(cards.get(team)?.values() ?? [])];
    const withCard = (c: Card) =>
      labels(byMatch.filter((m) => m.card === c).map((m) => m.at));
    const died = [...(deaths.get(team)?.values() ?? [])];
    const latest = new Set(
      [...(played.get(team)?.values() ?? [])]
        .filter((w) => w.order !== unordered)
        .sort((a, b) => a.order - b.order)
        .slice(-recentMatches)
        .map((w) => w.id),
    );
    out.set(team, {
      red: withCard("red"),
      yellow: withCard("yellow"),
      unknown: withCard("unknown"),
      died: labels(died),
      recent: labels(died.filter((w) => latest.has(w.id))),
      noShows: noShows
        .filter((n) => n.team === team)
        .map((n) => ({
          label: n.label,
          why: n.why ? noShowText(n.why) : "",
          recent: latest.has(n.at),
        })),
    });
  }
  return out;
}

const deathWeight = (i: Incidents) => {
  if (i.recent.length > 0) return i.died.length + i.recent.length;
  return i.died.length > 0 ? 0.5 : 0;
};

export const weight = (i: Incidents) =>
  i.red.length * 3 + i.yellow.length + i.unknown.length + deathWeight(i);

export const suggestsDoNotPick = (i: Incidents) => weight(i) >= 2;

export function recency(i: Incidents): string {
  if (i.died.length === 0) return "";
  return i.recent.length > 0
    ? "died in its last 3 matches"
    : "clean in its last 3 matches";
}

export function describe(i: Incidents): string {
  const parts = [
    i.red.length > 0 ? `red card ${i.red.join(", ")}` : "",
    i.yellow.length > 0 ? `yellow card ${i.yellow.join(", ")}` : "",
    i.unknown.length > 0 ? `card ${i.unknown.join(", ")}` : "",
    i.died.length > 0 ? `died ${i.died.join(", ")}` : "",
    i.noShows.length > 0 ? `no-show ${noShowList(i.noShows)}` : "",
  ].filter((p) => p !== "");
  const text = parts.join(" · ");
  return text === "" ? text : text[0]?.toUpperCase() + text.slice(1);
}

export function reasonFor(i: Incidents): string {
  const text = describe({
    ...i,
    noShows: i.noShows.map((n) => ({ ...n, why: "" })),
  });
  const when = recency(i);
  return when === "" ? text : `${text} (${when})`;
}

export interface Suggestion {
  team: number;
  reason: string;
}

export function suggestions(
  byTeam: Map<number, Incidents>,
  except: Set<number>,
  us: number | null,
): Suggestion[] {
  return [...byTeam.entries()]
    .filter(
      ([team, i]) => suggestsDoNotPick(i) && !except.has(team) && team !== us,
    )
    .sort(([ta, a], [tb, b]) => weight(b) - weight(a) || ta - tb)
    .map(([team, i]) => ({ team, reason: reasonFor(i) }));
}
