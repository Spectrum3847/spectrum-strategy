import { Timestamp } from "firebase/firestore";

export const announcementPath = (id: string) => `announcements/${id}`;

export type Kind =
  | "note"
  | "groups"
  | "pit"
  | "schedule"
  | "brief"
  | "postmatch";

export const limits = {
  batch: 64,
  uids: 40,
  group: 60,
  title: 120,
  text: 64000,
  roles: 4,
  eventKey: 64,
  author: 128,
  href: 200,
};

export const isAppPath = (v: unknown): v is string =>
  typeof v === "string" &&
  v.length <= limits.href &&
  /^\/(?![/\\])\S*$/.test(v);

export const audienceRoles = [
  "scouter",
  "strategy",
  "admin",
  "developer",
  "mentor",
] as const;

export interface Announcement {
  id: string;
  batch: string;
  kind: Kind;
  audience: "all" | "uids";
  uids: string[];
  group: string;
  roles: string[];
  title: string;
  text: string;
  href: string;
  eventKey: string;
  authorUid: string;
  authorName: string;
  updatedAt: string;
}

type Raw = Record<string, unknown>;

const text = (v: unknown) => (typeof v === "string" ? v : "");
const kinds: readonly string[] = [
  "note",
  "groups",
  "pit",
  "schedule",
  "brief",
  "postmatch",
];

export function parseAnnouncement(id: string, data: Raw): Announcement | null {
  const kind = text(data.kind);
  const body = text(data.text);
  if (!kinds.includes(kind) || body === "") return null;
  return {
    id,
    batch: text(data.batch) || id,
    kind: kind as Kind,
    audience: data.audience === "uids" ? "uids" : "all",
    uids: Array.isArray(data.uids)
      ? data.uids.filter((u): u is string => typeof u === "string")
      : [],
    group: text(data.group),
    roles: Array.isArray(data.roles)
      ? data.roles.filter((r): r is string => typeof r === "string")
      : [],
    title: text(data.title),
    text: body,
    href: isAppPath(data.href) ? data.href : "",
    eventKey: text(data.eventKey),
    authorUid: text(data.authorUid),
    authorName: text(data.authorDisplayName).trim(),
    updatedAt: text(data.updatedAt),
  };
}

export interface Audience {
  group: string;
  uids: string[];
  unmatched: string[];
  text: string;
}

export interface Draft {
  kind: Kind;
  title: string;
  audiences: Audience[];
  general: string;
  roles?: readonly string[];
  href?: string;
  exampleLimit?: number;
  notes?: string[];
}

export interface Sender {
  uid: string;
  displayName: string;
}

export interface Prepared {
  id: string;
  doc: Record<string, unknown>;
}

const clip = (s: string, max: number) =>
  s.length <= max ? s : `${s.slice(0, max - 3).trimEnd()}...`;

export function prepare(
  draft: Draft,
  context: { batch: string; eventKey: string; sender: Sender; now: Date },
  newId: () => string,
): Prepared[] {
  const base = (text: string) => ({
    batch: context.batch,
    kind: draft.kind,
    title: clip(draft.title.trim(), limits.title),
    text: clip(text.trim(), limits.text),
    ...(isAppPath(draft.href) ? { href: draft.href } : {}),
    eventKey: context.eventKey.slice(0, limits.eventKey),
    authorUid: context.sender.uid,
    authorDisplayName: context.sender.displayName.slice(0, limits.author),
    updatedAt: context.now.toISOString(),
    updatedAtTs: Timestamp.fromDate(context.now),
  });
  const make = (
    audience: "all" | "uids",
    uids: string[],
    group: string,
    text: string,
    roles: readonly string[] = [],
  ): Prepared => {
    const id = newId();
    return {
      id,
      doc: {
        id,
        ...base(text),
        audience,
        uids,
        group: group.slice(0, limits.group),
        ...(roles.length > 0 ? { roles: roles.slice(0, limits.roles) } : {}),
      },
    };
  };
  return [
    ...(draft.general.trim() === ""
      ? []
      : [make("all", [], "", draft.general, draft.roles)]),
    ...draft.audiences
      .filter((a) => a.uids.length > 0)
      .map((a) => make("uids", a.uids.slice(0, limits.uids), a.group, a.text)),
  ];
}

export interface Received {
  batch: string;
  kind: Kind;
  title: string;
  text: string;
  href: string;
  group: string;
  eventKey: string;
  authorUid: string;
  authorName: string;
  updatedAt: string;
}

export function receive(
  items: readonly Announcement[],
  accounts: readonly string[],
  roles: readonly string[] = [],
): Received[] {
  const byBatch = new Map<string, Announcement[]>();
  for (const a of items) {
    if (a.roles.length > 0 && !a.roles.some((r) => roles.includes(r))) continue;
    byBatch.set(a.batch, [...(byBatch.get(a.batch) ?? []), a]);
  }
  const out: Received[] = [];
  for (const group of byBatch.values()) {
    const mine = group
      .filter(
        (a) =>
          a.audience === "uids" && a.uids.some((u) => accounts.includes(u)),
      )
      .sort((a, b) => a.group.localeCompare(b.group));
    const picks =
      mine.length > 0
        ? mine
        : group.filter((a) => a.audience === "all").slice(0, 1);
    const pick = picks[0];
    if (!pick) continue;
    out.push({
      batch: pick.batch,
      kind: pick.kind,
      title: pick.title,
      text: picks.map((a) => a.text).join("\n\n"),
      href: pick.href,
      group: picks
        .filter((a) => a.audience === "uids" && a.group !== "")
        .map((a) => a.group)
        .join(", "),
      eventKey: pick.eventKey,
      authorUid: pick.authorUid,
      authorName: pick.authorName,
      updatedAt: picks.map((a) => a.updatedAt).sort()[picks.length - 1] ?? "",
    });
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

const readKey = "ss.announce.read";
const keepRead = 200;

export function loadRead(raw: string | null): string[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

export const readStorageKey = readKey;

export const withRead = (read: readonly string[], batches: string[]) =>
  [...new Set([...read, ...batches])].slice(-keepRead);

export const unreadMaxAgeMs = 3 * 24 * 60 * 60 * 1000;

export const unread = (
  received: readonly Received[],
  read: readonly string[],
  now: number,
) =>
  received.filter((r) => {
    if (read.includes(r.batch)) return false;
    const sent = Date.parse(r.updatedAt);
    return Number.isNaN(sent) || now - sent <= unreadMaxAgeMs;
  });
