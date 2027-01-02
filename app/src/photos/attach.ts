import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase/client";
import { enqueueMerge } from "../outbox/outbox";
import { type AttachPhoto, withKeys, withoutKey, withTag } from "./keys";
import type { ViewId } from "./views";

const pathOf = (entryId: string) => `pitScoutEntries/${entryId}`;

export async function attachKeys(
  entryId: string,
  photos: AttachPhoto[],
): Promise<string[]> {
  const snap = await getDoc(doc(db, pathOf(entryId)));
  const data = snap.data();
  if (!snap.exists() || !data) return [];
  const { write, held } = withKeys(data, photos, new Date());
  if (write) {
    await enqueueMerge(
      pathOf(entryId),
      write,
      `Pit photos, team ${data.teamNumber}`,
    );
  }
  return held;
}

export type Detached = "queued" | "absent" | "no-entry";

export async function detachKey(
  entryId: string,
  key: string,
): Promise<Detached> {
  const snap = await getDoc(doc(db, pathOf(entryId)));
  const data = snap.data();
  if (!snap.exists() || !data) return "no-entry";
  const write = withoutKey(data, key, new Date());
  if (!write) return "absent";
  await enqueueMerge(
    pathOf(entryId),
    write,
    `Pit photo removed, team ${data.teamNumber}`,
  );
  return "queued";
}

export async function setTag(
  entryId: string,
  view: ViewId,
  tag: string,
): Promise<boolean> {
  const snap = await getDoc(doc(db, pathOf(entryId)));
  const data = snap.data();
  if (!snap.exists() || !data) return false;
  const write = withTag(data, view, tag, new Date());
  if (!write) return false;
  await enqueueMerge(
    pathOf(entryId),
    write,
    `Pit photo tag, team ${data.teamNumber}`,
  );
  return true;
}
