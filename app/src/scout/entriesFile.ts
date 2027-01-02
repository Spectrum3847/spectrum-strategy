import type { SavedEntry } from "./local";
import type { Delivery } from "./ScoutForm";

const kind = "spectrum-scout-entries";
const version = 1;

export const inEvent = (entry: SavedEntry, eventKey: string) =>
  entry.matchRef.startsWith(`${eventKey}_`) ||
  entry.matchRef.startsWith(`typed:${eventKey}:`);

export function unsentEntries(
  saved: readonly SavedEntry[],
  eventKey: string,
  deliveryOf: (id: string) => Delivery | undefined,
  inDatabase: ReadonlySet<string>,
): { ids: string[]; payloads: string[]; withoutQr: number } {
  const ids: string[] = [];
  const payloads: string[] = [];
  let withoutQr = 0;
  for (const entry of saved) {
    const delivery = deliveryOf(entry.id);
    if (delivery?.training || delivery?.status === "in-database") continue;
    if (inDatabase.has(entry.id)) continue;
    if (!inEvent(entry, eventKey)) continue;
    if (entry.qr === undefined) withoutQr++;
    else {
      ids.push(entry.id);
      payloads.push(entry.qr);
    }
  }
  return { ids, payloads, withoutQr };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function entriesFile(
  eventKey: string,
  payloads: readonly string[],
  now: Date,
): { name: string; blob: Blob } {
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return {
    name: `scout-entries-${eventKey}-${payloads.length}-${time}.json`,
    blob: new Blob([JSON.stringify({ kind, version, eventKey, payloads })], {
      type: "application/json",
    }),
  };
}

export type ReadFile =
  | { ok: true; eventKey: string; payloads: string[] }
  | { ok: false; error: string };

export function readEntriesFile(name: string, text: string): ReadFile {
  const notOurs: ReadFile = {
    ok: false,
    error: `${name} is not a file of scout entries.`,
  };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return notOurs;
  }
  if (typeof data !== "object" || data === null) return notOurs;
  const d = data as Record<string, unknown>;
  if (
    d.kind !== kind ||
    typeof d.eventKey !== "string" ||
    !Array.isArray(d.payloads) ||
    !d.payloads.every((p) => typeof p === "string")
  ) {
    return notOurs;
  }
  if (d.version !== version) {
    return {
      ok: false,
      error: `${name} was made by a different app version. Update both devices and send it again.`,
    };
  }
  return { ok: true, eventKey: d.eventKey, payloads: d.payloads };
}
