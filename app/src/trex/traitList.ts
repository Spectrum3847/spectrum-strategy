import { Timestamp } from "firebase/firestore";
import {
  type Anchors,
  anchorKeys,
  defaultTraits,
  type TraitDef,
} from "./traits";

export const traitListPath = "appConfig/trexTraits";

export const traitLimits = {
  traits: 24,
  label: 60,
  lookFor: 2000,
  anchor: 500,
  deletedKeys: 200,
};

export const softLimits = { lookFor: 280, anchor: 160 };

type Raw = Record<string, unknown>;

const isRecord = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v : "");
const norm = (s: string) => s.trim().toLowerCase();

function parseAnchors(v: unknown): Anchors | undefined {
  if (!isRecord(v)) return undefined;
  const out: Anchors = {};
  for (const k of anchorKeys) {
    const t = text(v[k]);
    if (t.trim() !== "") out[k] = t;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function cleanAnchors(a: Anchors | undefined): Anchors | undefined {
  const out: Anchors = {};
  for (const k of anchorKeys) {
    const t = (a?.[k] ?? "").trim();
    if (t !== "") out[k] = t;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export const writtenAnchors = (t: Pick<TraitDef, "anchors">) =>
  anchorKeys.filter((k) => (t.anchors?.[k] ?? "").trim() !== "");

export interface TraitList {
  traits: TraitDef[];
  saved: boolean;
  deletedKeys: string[];
  authorUid: string;
  authorName: string;
  updatedAt: string;
}

export const builtInList: TraitList = {
  traits: defaultTraits,
  saved: false,
  deletedKeys: [],
  authorUid: "",
  authorName: "",
  updatedAt: "",
};

export function parseTraitList(data: Raw | null): TraitList {
  const raw = data?.traits;
  const traits: TraitDef[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!isRecord(entry)) continue;
      const key = text(entry.key);
      const label = text(entry.label).trim();
      if (key === "" || label === "" || traits.some((t) => t.key === key)) {
        continue;
      }
      const anchors = parseAnchors(entry.anchors);
      traits.push({
        key,
        label,
        lookFor: text(entry.lookFor),
        ...(anchors ? { anchors } : {}),
        retired: entry.retired === true,
      });
    }
  }
  if (traits.length === 0) return builtInList;
  return {
    traits,
    saved: true,
    deletedKeys: Array.isArray(data?.deletedKeys)
      ? data.deletedKeys.filter((k): k is string => typeof k === "string")
      : [],
    authorUid: text(data?.authorUid),
    authorName: text(data?.authorDisplayName).trim(),
    updatedAt: text(data?.updatedAt),
  };
}

export const activeTraits = (list: readonly TraitDef[]) =>
  list.filter((t) => !t.retired);
export const retiredTraits = (list: readonly TraitDef[]) =>
  list.filter((t) => t.retired);

export function problemWithTraits(list: readonly TraitDef[]): string | null {
  if (list.length > traitLimits.traits) {
    return `A list holds at most ${traitLimits.traits} traits.`;
  }
  const seen = new Set<string>();
  for (const t of list) {
    const label = t.label.trim();
    if (label === "") return "Every trait needs a name.";
    if (label.length > traitLimits.label) return "A trait name is too long.";
    if (seen.has(norm(label))) return `Two traits are named ${label}.`;
    seen.add(norm(label));
    if (t.lookFor.length > traitLimits.lookFor) {
      return `The notes for ${label} are too long.`;
    }
    for (const k of anchorKeys) {
      if ((t.anchors?.[k] ?? "").length > traitLimits.anchor) {
        return `The rating guide for a ${k} on ${label} is too long.`;
      }
    }
  }
  if (activeTraits(list).length === 0) {
    return "At least one trait has to stay in use.";
  }
  return null;
}

const words = (label: string) =>
  label
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);

export function traitKey(label: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const parts = words(label);
  const base =
    parts
      .map((w, i) =>
        i === 0
          ? w.charAt(0).toLowerCase() + w.slice(1)
          : w.charAt(0).toUpperCase() + w.slice(1),
      )
      .join("")
      .slice(0, 40) || "trait";
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const next = `${base}${n}`;
    if (!used.has(next)) return next;
  }
}

const change = (
  list: TraitDef[],
  key: string,
  edit: (t: TraitDef) => TraitDef,
) => list.map((t) => (t.key === key ? edit(t) : t));

export function addTrait(
  list: TraitDef[],
  label: string,
  lookFor = "",
  deletedKeys: readonly string[] = [],
): { list: TraitDef[]; key: string } {
  const trimmed = label.trim();
  const key = traitKey(trimmed, [...list.map((t) => t.key), ...deletedKeys]);
  return {
    list: [...list, { key, label: trimmed, lookFor, retired: false }],
    key,
  };
}

export const renameTrait = (list: TraitDef[], key: string, label: string) =>
  change(list, key, (t) => ({ ...t, label: label.trim() }));

export const setGuide = (
  list: TraitDef[],
  key: string,
  guide: { lookFor: string; anchors: Anchors },
) =>
  change(list, key, (t) => {
    const { anchors: _old, ...rest } = t;
    const anchors = cleanAnchors(guide.anchors);
    return {
      ...rest,
      lookFor: guide.lookFor.trim(),
      ...(anchors ? { anchors } : {}),
    };
  });

export const retireTrait = (list: TraitDef[], key: string) =>
  change(list, key, (t) => ({ ...t, retired: true }));

export const restoreTrait = (list: TraitDef[], key: string) =>
  change(list, key, (t) => ({ ...t, retired: false }));

export const deleteTrait = (list: TraitDef[], key: string) =>
  list.filter((t) => t.key !== key);

export function moveTrait(list: TraitDef[], key: string, delta: -1 | 1) {
  const active = activeTraits(list);
  const at = active.findIndex((t) => t.key === key);
  const other = active[at + delta];
  if (at === -1 || !other) return list;
  const a = list.findIndex((t) => t.key === key);
  const b = list.findIndex((t) => t.key === other.key);
  const next = [...list];
  [next[a], next[b]] = [next[b] as TraitDef, next[a] as TraitDef];
  return next;
}

export function reportCounts(
  reports: readonly { trait: string }[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const r of reports) counts.set(r.trait, (counts.get(r.trait) ?? 0) + 1);
  return counts;
}

export const canDeleteTrait = (
  counts: ReadonlyMap<string, number>,
  key: string,
) => (counts.get(key) ?? 0) === 0;

export const mayDeleteTrait = (
  reports: { ready: boolean; failed: boolean },
  counts: ReadonlyMap<string, number>,
  key: string,
) => reports.ready && !reports.failed && canDeleteTrait(counts, key);

export const retireText = (reports: number) =>
  `Retire this trait? ${
    reports > 0
      ? `Its ${reports} ${reports === 1 ? "report stays" : "reports stay"}`
      : "Any reports stay"
  } on team pages, marked (retired). Restore brings it back.`;

export function withDeletedKeys(
  deleted: readonly string[],
  before: readonly TraitDef[],
  after: readonly TraitDef[],
): string[] {
  const kept = new Set(after.map((t) => t.key));
  const gone = before.map((t) => t.key).filter((k) => !kept.has(k));
  return [...new Set([...deleted, ...gone])].slice(-traitLimits.deletedKeys);
}

export interface Author {
  uid: string;
  displayName: string;
}

const authorLimit = 128;

export function toTraitDoc(
  list: readonly TraitDef[],
  author: Author,
  now: Date,
  deletedKeys: readonly string[] = [],
): Record<string, unknown> {
  return {
    traits: list.map((t) => {
      const anchors = cleanAnchors(t.anchors);
      return {
        key: t.key,
        label: t.label.trim(),
        lookFor: t.lookFor,
        ...(anchors ? { anchors } : {}),
        retired: t.retired,
      };
    }),
    deletedKeys: [...deletedKeys],
    authorUid: author.uid,
    authorDisplayName: author.displayName.slice(0, authorLimit),
    updatedAt: now.toISOString(),
    updatedAtTs: Timestamp.fromDate(now),
  };
}

export function writtenCount(list: readonly TraitDef[]) {
  const active = activeTraits(list);
  return {
    written: active.filter((t) => t.lookFor.trim() !== "").length,
    total: active.length,
  };
}

export const colorSlots = 5;
export const traitColorSlot = (list: readonly TraitDef[], key: string) =>
  Math.max(
    list.findIndex((t) => t.key === key),
    0,
  ) % colorSlots;
