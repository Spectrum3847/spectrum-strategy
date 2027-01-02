import { stampFields } from "../forms/document";
import type { OutboxItem } from "../outbox/outbox";
import { decodeData } from "../outbox/serialize";
import { whereOf } from "../picks/incidents";
import type { ScoutConfig } from "../scout/config";
import { matchNumberOf } from "../scout/credit";
import { entryMatchKey, noShowKeys } from "../team/stats";
import { parseMatchKey } from "./matchKey";
import type { EventEntry } from "./parse";

export const noShowReasons = {
  broken: "Robot broken",
  inspection: "Failed inspection",
  late: "Late to the match",
  sat_out: "Chose to sit out",
  left_event: "Left the event",
  other: "Other",
} as const;

export type NoShowCause = keyof typeof noShowReasons;

export const maxNoteLength = 200;

export interface NoShowDraft {
  id: string;
  eventKey: string;
  matchKey: string;
  team: number;
  reason: NoShowCause | null;
  note: string;
  authorUid: string;
  authorDisplayName: string;
}

export interface NoShowReason extends NoShowDraft {
  updatedAt: string;
}

export interface NoShow {
  id: string;
  team: number;
  matchKey: string;
  at: string;
  link: string | null;
  order: number;
  label: string;
  why: NoShowReason | null;
  docs: NoShowReason[];
}

export const noShowPath = (id: string) => `noShowReasons/${id}`;

export function newNoShowReason(input: {
  eventKey: string;
  matchKey: string;
  team: number;
  reason: NoShowCause | null;
  note: string;
  uid: string;
  name: string;
}): NoShowDraft {
  return {
    id: `${input.matchKey}_${input.team}`,
    eventKey: input.eventKey,
    matchKey: input.matchKey,
    team: input.team,
    reason: input.reason,
    note: input.note.trim().slice(0, maxNoteLength),
    authorUid: input.uid,
    authorDisplayName: input.name.slice(0, 128),
  };
}

export function noShowDocument(
  draft: NoShowDraft,
  now: Date,
): Record<string, unknown> {
  return { ...draft, ...stampFields(now) };
}

export function parseNoShowReason(
  data: Record<string, unknown>,
): NoShowReason | null {
  const { id, eventKey, matchKey, team, reason } = data;
  if (
    typeof id !== "string" ||
    typeof eventKey !== "string" ||
    typeof matchKey !== "string" ||
    typeof team !== "number" ||
    (reason !== null &&
      (typeof reason !== "string" || !Object.hasOwn(noShowReasons, reason)))
  ) {
    return null;
  }
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    id,
    eventKey,
    matchKey,
    team,
    reason: reason as NoShowCause | null,
    note: str(data.note),
    authorUid: str(data.authorUid),
    authorDisplayName: str(data.authorDisplayName),
    updatedAt: str(data.updatedAt),
  };
}

export function withUnsent(
  stored: readonly NoShowReason[],
  outbox: readonly OutboxItem[],
  eventKey: string,
): NoShowReason[] {
  const byId = new Map(stored.map((s) => [s.id, s]));
  for (const item of outbox) {
    const [collection, id] = item.path.split("/");
    if (collection !== "noShowReasons" || !id) continue;
    if (item.status !== "on-device" && item.status !== "sending") continue;
    if (item.kind === "delete") {
      byId.delete(id);
      continue;
    }
    const reason = parseNoShowReason(
      decodeData(item.data) as Record<string, unknown>,
    );
    if (reason?.eventKey === eventKey) byId.set(id, reason);
  }
  return [...byId.values()];
}

function identityOf(matchKey: string): string {
  const typed = /_typed_(.*)$/.exec(matchKey);
  if (typed) return `qm1m${matchNumberOf(typed[1] ?? "")}`;
  const unplaced = /_entry_(.*)$/.exec(matchKey);
  if (unplaced) return `entry ${unplaced[1]}`;
  const ref = parseMatchKey(matchKey);
  return ref ? `${ref.level}${ref.set}m${ref.number}` : matchKey;
}

export function findNoShows(
  config: ScoutConfig,
  entries: readonly EventEntry[],
  reasons: readonly NoShowReason[],
  eventKey: string,
): NoShow[] {
  const groups = new Map<string, EventEntry[]>();
  for (const entry of entries) {
    const key = `${entry.teamNumber} ${whereOf(entry).id}`;
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  const out: NoShow[] = [];
  for (const group of groups.values()) {
    const [first] = group;
    if (!first) continue;
    const inputs = group.map((e) => ({
      id: e.id,
      matchKey: entryMatchKey(e),
      fieldValues: e.fieldValues,
    }));
    if (noShowKeys(config, [{ key: "", entries: inputs }]).size === 0) continue;
    const team = first.teamNumber;
    const at = whereOf(first);
    const docs = reasons
      .filter((r) => r.team === team && identityOf(r.matchKey) === at.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const why = docs[0] ?? null;
    const link = group.find((e) => e.tbaMatchKey)?.tbaMatchKey ?? null;
    const typed = at.id.startsWith("qm1m") ? at.id.slice(4) : null;
    const matchKey =
      why?.matchKey ??
      link ??
      (typed
        ? `${eventKey}_typed_${typed}`
        : `${eventKey}_entry_${first.id}`.slice(0, 128));
    out.push({
      id: `${matchKey}_${team}`,
      team,
      matchKey,
      at: at.id,
      link,
      order: at.order,
      label: at.label,
      why,
      docs,
    });
  }
  return out.sort((a, b) => a.order - b.order || a.team - b.team);
}

export const noShowText = (why: NoShowReason): string =>
  [why.reason ? noShowReasons[why.reason] : "", why.note]
    .filter((p) => p !== "")
    .join(": ");

export const noShowList = (
  items: readonly { label: string; why: string }[],
): string =>
  items.map((i) => (i.why ? `${i.label} (${i.why})` : i.label)).join(", ");
