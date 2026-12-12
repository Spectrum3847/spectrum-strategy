import type { Received } from "./model";

export const maxAlerts = 3;
const bodyMax = 140;

export function alertsFor(
  unread: readonly Received[],
  accounts: readonly string[],
  alerted: ReadonlySet<string>,
): Received[] {
  return unread
    .filter((r) => !alerted.has(r.batch) && !accounts.includes(r.authorUid))
    .slice(0, maxAlerts);
}

export function alertBody(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= bodyMax
    ? flat
    : `${flat.slice(0, bodyMax - 3).trimEnd()}...`;
}
