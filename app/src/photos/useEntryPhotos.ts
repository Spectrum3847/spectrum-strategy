import { useMemo, useState } from "react";
import { startBumperCheck } from "../bumper/service";
import { entryPath } from "../forms/delivery";
import { getOutbox, subscribeOutbox } from "../outbox/outbox";
import { whenInDatabase } from "../outbox/settled";
import { preparePitPhoto } from "./compress";
import { maxExtras, maxPhotos } from "./resize";
import { detachKey, photoQueue, setTag, useEntryItems } from "./service";
import {
  buildSlots,
  canAdd,
  extraRoom,
  type Slot,
  slotsByView,
  waitingEntry,
} from "./state";
import { checksBumper, type PhotoViews, type ViewId } from "./views";

export interface PhotoTarget {
  entryId: string | null;
  team: number;
  eventKey: string;
  teams?: readonly number[];
}

export interface EntryPhotos {
  team: number;
  teams: readonly number[];
  slots: Slot[];
  canAdd: boolean;
  extraRoom: number;
  waiting: boolean;
  busy: boolean;
  notice: string | null;
  add(files: File[], view?: ViewId, replace?: Slot): Promise<void>;
  remove(slot: Slot): void;
  tag(slot: Slot, tag: string): void;
  retry(id: string): void;
}

const none: ReadonlySet<string> = new Set();
const noViews: PhotoViews = {};
const noTeams: readonly number[] = [];

export function useEntryPhotos(
  target: PhotoTarget,
  existingKeys: readonly string[],
  views: PhotoViews = noViews,
): EntryPhotos {
  const { entryId, team, eventKey, teams = noTeams } = target;
  const queueId = entryId ?? waitingEntry;
  const queued = useEntryItems(queueId);
  const items = useMemo(
    () =>
      entryId === null
        ? queued.filter((i) => i.team === team && i.eventKey === eventKey)
        : queued,
    [queued, entryId, team, eventKey],
  );
  const [removed, setRemoved] = useState<ReadonlySet<string>>(none);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const slots = useMemo(
    () => buildSlots(existingKeys, removed, items, views),
    [existingKeys, removed, items, views],
  );

  async function add(files: File[], view?: ViewId, replace?: Slot) {
    setNotice(null);
    let count = slots.length - (replace ? 1 : 0);
    const extraSlots = slotsByView(slots).extras;
    let extras =
      extraSlots.length - (replace && extraSlots.includes(replace) ? 1 : 0);
    const room = Math.max(0, Math.min(maxExtras - extras, maxPhotos - count));
    let replaced = false;
    let skipped = 0;
    let unreadable = 0;
    setBusy(true);
    try {
      for (const file of files) {
        if (count >= maxPhotos || (!view && extras >= maxExtras)) {
          skipped++;
          continue;
        }
        try {
          const prepared = await preparePitPhoto(file);
          if (replace && !replaced) {
            remove(replace);
            replaced = true;
          }
          const item = await photoQueue.add(
            queueId,
            team,
            prepared.blob,
            eventKey,
            { ...(view && { view }), issues: prepared.issues },
          );
          if (checksBumper(view)) {
            void startBumperCheck({
              ids: [item.id],
              team,
              teams,
              blob: () => prepared.blob,
            });
          }
          count++;
          if (!view) extras++;
        } catch {
          unreadable++;
        }
      }
    } finally {
      setBusy(false);
    }
    const parts = [
      skipped > 0 &&
        (view
          ? `Only ${maxPhotos} photos fit, ${skipped} not added.`
          : room === 0
            ? `No more extra photos fit, ${skipped} not added.`
            : `Only ${room} more extra ${room === 1 ? "photo fits" : "photos fit"}, ${skipped} not added.`),
      unreadable > 0 &&
        `${unreadable} could not be read or is too large to upload.`,
    ].filter(Boolean);
    setNotice(parts.length > 0 ? parts.join(" ") : null);
  }

  async function takeOff(slot: Slot, key: string) {
    if (entryId === null) return;
    let result: Awaited<ReturnType<typeof detachKey>> = "no-entry";
    try {
      result = await detachKey(entryId, key);
    } catch {
    }
    if (result === "no-entry") {
      setRemoved((r) => {
        const rest = new Set(r);
        rest.delete(slot.id);
        rest.delete(key);
        return rest;
      });
      setNotice("Could not remove the photo. Try again when online.");
      return;
    }
    if (result === "queued") {
      const stored = await whenInDatabase(
        entryPath("pit", entryId),
        getOutbox,
        subscribeOutbox,
      );
      if (!stored) return;
    }
    await photoQueue.release([key]);
  }

  function remove(slot: Slot) {
    setNotice(null);
    if (slot.item && slot.item.state !== "attached") {
      void photoQueue.discard(slot.item.id);
      return;
    }
    if (!slot.key) return;
    setRemoved(new Set([...removed, slot.id, slot.key]));
    void takeOff(slot, slot.key);
  }

  function tag(slot: Slot, text: string) {
    if (slot.view === null) return;
    if (slot.item && slot.item.state !== "attached") {
      photoQueue.tag(slot.item.id, text);
      return;
    }
    if (entryId === null) return;
    void setTag(entryId, slot.view, text).catch(() => {
      setNotice("Could not save the tag. Try again when online.");
    });
  }

  return {
    team,
    teams,
    slots,
    canAdd: canAdd(slots),
    extraRoom: extraRoom(slots),
    waiting: entryId === null,
    busy,
    notice,
    add,
    remove,
    tag,
    retry: photoQueue.retry,
  };
}
