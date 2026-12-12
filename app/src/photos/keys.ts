import { Timestamp } from "firebase/firestore";
import { stampAfter, stampFields } from "../forms/document";
import { removeOf, unionOf } from "../outbox/serialize";
import type { Issue } from "./checks";
import { maxPhotos } from "./resize";
import { type Shot, type ViewId, viewField } from "./views";

export function workerOrigin(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const origin = trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
  return origin.startsWith("https://") ? origin : null;
}

export const uploadUrl = (origin: string) => `${origin}/photos`;

export const photoUrl = (origin: string, key: string) =>
  `${origin}/photos/${encodeURIComponent(key)}`;

export function cleanKeys(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const key of raw) {
    if (typeof key === "string" && key !== "") seen.add(key);
  }
  return [...seen];
}

export interface AttachPhoto {
  key: string;
  view?: ViewId;
  issues?: Issue[];
  tag?: string;
}

export interface Attached {
  write: Record<string, unknown> | null;
  held: string[];
}

const storedStamp = (data: Record<string, unknown>) =>
  data.updatedAtTs instanceof Timestamp
    ? data.updatedAtTs.toMillis()
    : undefined;

export function withKeys(
  data: Record<string, unknown>,
  photos: readonly AttachPhoto[],
  now: Date,
): Attached {
  const current = cleanKeys(data.photoKeys);
  const room = Math.max(0, maxPhotos - current.length);
  const newKeys = [
    ...new Set(photos.map((p) => p.key).filter((k) => !current.includes(k))),
  ].slice(0, room);
  const held = photos
    .map((p) => p.key)
    .filter((k) => current.includes(k) || newKeys.includes(k));
  if (newKeys.length === 0) return { write: null, held };
  const shots: Record<string, unknown> = {};
  for (const p of photos) {
    if (p.view && newKeys.includes(p.key)) {
      shots[viewField(p.view)] = {
        key: p.key,
        issues: p.issues ?? [],
        tag: p.tag ?? "",
      };
    }
  }
  return {
    write: {
      photoKeys: unionOf(newKeys),
      ...shots,
      ...stampFields(stampAfter(storedStamp(data), now)),
    },
    held,
  };
}

export function withTag(
  data: Record<string, unknown>,
  view: ViewId,
  tag: string,
  now: Date,
): Record<string, unknown> | null {
  const field = viewField(view);
  const shot = data[field] as Partial<Shot> | undefined;
  if (typeof shot !== "object" || shot === null) return null;
  return {
    [field]: { key: shot.key, issues: shot.issues ?? [], tag },
    ...stampFields(stampAfter(storedStamp(data), now)),
  };
}

export function withoutKey(
  data: Record<string, unknown>,
  key: string,
  now: Date,
): Record<string, unknown> | null {
  if (!cleanKeys(data.photoKeys).includes(key)) return null;
  return {
    photoKeys: removeOf([key]),
    ...stampFields(stampAfter(storedStamp(data), now)),
  };
}
