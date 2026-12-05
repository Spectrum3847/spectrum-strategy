import { useEffect } from "react";
import { useRoles } from "../auth/rolesContext";
import { alertsFor } from "./alerts";
import { useInboxOpen } from "./inboxState";
import { notifyAnnouncement } from "./notify";
import { useInbox } from "./useAnnouncements";

let alerted = new Set<string>();
let primedFor: string | null = null;

export function resetAlerts() {
  alerted = new Set();
  primedFor = null;
}

export function useAnnouncementAlerts() {
  const { unread, settled } = useInbox();
  const open = useInboxOpen();
  const roles = useRoles();
  const accounts = roles.status === "ready" ? roles.identityUids : [];
  const key = accounts.join(",");

  // biome-ignore lint/correctness/useExhaustiveDependencies: key stands for accounts
  useEffect(() => {
    if (!settled) return;
    const first = primedFor !== key;
    if (first) alerted = new Set();
    primedFor = key;
    const picks = first || open ? [] : alertsFor(unread, accounts, alerted);
    for (const item of unread) alerted.add(item.batch);
    for (const item of picks) {
      notifyAnnouncement(item).catch(() => undefined);
    }
  }, [unread, settled, open, key]);
}
