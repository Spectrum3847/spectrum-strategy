import { Timestamp } from "firebase/firestore";
import { isRecord, str } from "../data/raw";
import { stampMs } from "../data/stamp";

export const defaultTierNames = [
  "1st pick",
  "2nd pick",
  "Defense/role",
  "Backup",
];

export const maxTeams = 64;
export const maxTiers = 12;
export const maxDnp = 64;
export const maxName = 128;
export const maxReason = 200;
const maxTeamNumber = 99999;

export interface PickTier {
  name: string;
  teams: number[];
  gaps: number[];
}

export type TierItem = { team: number } | { gap: number };

export function itemsOf(tier: PickTier): TierItem[] {
  const out: TierItem[] = [];
  for (let i = 0; i <= tier.teams.length; i++) {
    if (tier.gaps.includes(i)) out.push({ gap: i });
    const team = tier.teams[i];
    if (team !== undefined) out.push({ team });
  }
  return out;
}

function tierFrom(name: string, items: TierItem[]): PickTier {
  const teams: number[] = [];
  const gaps: number[] = [];
  for (const item of items) {
    if ("team" in item) teams.push(item.team);
    else if (gaps[gaps.length - 1] !== teams.length) gaps.push(teams.length);
  }
  return { name, teams, gaps };
}

const isGapAt = (item: TierItem, at: number) =>
  "gap" in item && item.gap === at;

export interface DoNotPick {
  team: number;
  reason: string;
}

export interface PickList {
  id: string;
  name: string;
  teamNumbers: number[];
  tiers: PickTier[];
  dnp: DoNotPick[];
  authorUid: string;
  authorDisplayName: string;
  updatedMs: number;
}

type Raw = Record<string, unknown>;

const gapsFrom = (raw: unknown, teams: number): number[] =>
  Array.isArray(raw)
    ? [
        ...new Set(
          raw
            .filter((n): n is number => typeof n === "number")
            .map(Math.trunc)
            .filter((n) => n >= 0 && n <= teams),
        ),
      ].sort((a, b) => a - b)
    : [];

const teamsFrom = (raw: unknown): number[] =>
  Array.isArray(raw)
    ? raw
        .filter((n): n is number => typeof n === "number")
        .map(Math.trunc)
        .filter((n) => n >= 1 && n <= maxTeamNumber)
    : [];

export function parsePickList(id: string, data: Raw): PickList {
  const tiers: PickTier[] = [];
  if (Array.isArray(data.tiers)) {
    for (const raw of data.tiers) {
      if (isRecord(raw)) {
        const teams = teamsFrom(raw.teams);
        tiers.push({
          name: str(raw.name),
          teams,
          gaps: gapsFrom(raw.gaps, teams.length),
        });
      }
    }
  }
  const dnp: DoNotPick[] = [];
  if (Array.isArray(data.dnp)) {
    for (const raw of data.dnp) {
      if (
        isRecord(raw) &&
        typeof raw.team === "number" &&
        raw.team >= 1 &&
        raw.team <= maxTeamNumber
      ) {
        dnp.push({ team: Math.trunc(raw.team), reason: str(raw.reason) });
      }
    }
  }
  return {
    id,
    name: str(data.name),
    teamNumbers: teamsFrom(data.teamNumbers),
    tiers,
    dnp,
    authorUid: str(data.authorUid),
    authorDisplayName: str(data.authorDisplayName),
    updatedMs: stampMs(data),
  };
}

export interface Layout {
  tiers: PickTier[];
  dnp: DoNotPick[];
}

export function layoutOf(list: PickList): Layout {
  const base =
    list.tiers.length > 0
      ? list.tiers
      : defaultTierNames.map((name) => ({
          name,
          teams: [] as number[],
          gaps: [] as number[],
        }));
  const wanted = new Set(list.teamNumbers);
  const seen = new Set<number>();
  const tiers = base.map((tier) =>
    tierFrom(
      tier.name,
      itemsOf(tier).filter((item) => {
        if (!("team" in item)) return true;
        if (!wanted.has(item.team) || seen.has(item.team)) return false;
        seen.add(item.team);
        return true;
      }),
    ),
  );
  const extra = list.teamNumbers.filter((t) => {
    if (seen.has(t)) return false;
    seen.add(t);
    return true;
  });
  if (extra.length > 0 && tiers[0]) tiers[0].teams.push(...extra);
  return {
    tiers,
    dnp: list.dnp.filter((d) => !wanted.has(d.team)),
  };
}

export const flatten = (tiers: PickTier[]) => tiers.flatMap((t) => t.teams);

export const tierOf = (layout: Layout, team: number): number | null => {
  const at = layout.tiers.findIndex((t) => t.teams.includes(team));
  return at < 0 ? null : at;
};

export const isDnp = (layout: Layout, team: number) =>
  layout.dnp.some((d) => d.team === team);

export const rankedCount = (layout: Layout) => flatten(layout.tiers).length;

const itemsWithout = (tier: PickTier, team: number) =>
  itemsOf(tier).filter((item) => !("team" in item && item.team === team));

function without(layout: Layout, team: number): Layout {
  return {
    tiers: layout.tiers.map((t) => tierFrom(t.name, itemsWithout(t, team))),
    dnp: layout.dnp.filter((d) => d.team !== team),
  };
}

export function dropTeam(
  layout: Layout,
  team: number,
  tier: number,
  itemIndex?: number,
): Layout {
  const at = Math.min(Math.max(tier, 0), layout.tiers.length - 1);
  if (tierOf(layout, team) === null && rankedCount(layout) >= maxTeams) {
    return layout;
  }
  const target = layout.tiers[at];
  if (!target) return layout;
  return {
    dnp: layout.dnp.filter((d) => d.team !== team),
    tiers: layout.tiers.map((t, i) => {
      const items = itemsWithout(t, team);
      if (i === at) {
        items.splice(itemIndex ?? items.length, 0, { team });
      }
      return tierFrom(t.name, items);
    }),
  };
}

export function placeTeam(
  layout: Layout,
  team: number,
  tier: number,
  index?: number,
): Layout {
  const target =
    layout.tiers[Math.min(Math.max(tier, 0), layout.tiers.length - 1)];
  if (!target) return layout;
  const rest = itemsWithout(target, team);
  const next = rest.filter((i) => "team" in i)[
    index ?? Number.POSITIVE_INFINITY
  ];
  return dropTeam(layout, team, tier, next ? rest.indexOf(next) : rest.length);
}

export const removeTeam = without;

export function markDnp(layout: Layout, team: number, reason: string): Layout {
  const next = without(layout, team);
  if (next.dnp.length >= maxDnp) return layout;
  return {
    ...next,
    dnp: [...next.dnp, { team, reason: reason.trim().slice(0, maxReason) }],
  };
}

export function setReason(
  layout: Layout,
  team: number,
  reason: string,
): Layout {
  return {
    ...layout,
    dnp: layout.dnp.map((d) =>
      d.team === team ? { ...d, reason: reason.trim().slice(0, maxReason) } : d,
    ),
  };
}

type Row =
  | { header: number }
  | { team: number; tier: number }
  | { gap: number; tier: number };

export const sameLayout = (a: Layout, b: Layout) =>
  JSON.stringify([a.tiers, a.dnp]) === JSON.stringify([b.tiers, b.dnp]);

export function moveSummary(before: Layout, after: Layout): string | null {
  const place = (layout: Layout, team: number) =>
    isDnp(layout, team) ? "dnp" : tierOf(layout, team);
  const all = new Set(
    [before, after].flatMap((l) => [
      ...flatten(l.tiers),
      ...l.dnp.map((d) => d.team),
    ]),
  );
  const moved = [...all].filter((t) => place(before, t) !== place(after, t));
  const [team] = moved;
  if (moved.length > 1) return `Moved ${moved.length} teams.`;
  if (team === undefined) {
    const order = (l: Layout) =>
      JSON.stringify([
        l.tiers.map((t) => [
          t.teams,
          t.gaps.filter((g) => g > 0 && g < t.teams.length).sort(),
        ]),
        l.dnp.map((d) => d.team),
      ]);
    return order(before) === order(after) ? null : "Changed the order.";
  }
  const to = place(after, team);
  if (to === "dnp") return `Moved ${team} to do not pick.`;
  if (to === null) return `Took ${team} off the list.`;
  return `Moved ${team} to ${after.tiers[to]?.name ?? ""}.`;
}

function rowsOf(layout: Layout): Row[] {
  return layout.tiers.flatMap((tier, i): Row[] => [
    { header: i },
    ...itemsOf(tier).map((item): Row => ({ ...item, tier: i })),
  ]);
}

export function moveBy(layout: Layout, team: number, delta: -1 | 1): Layout {
  const rows = rowsOf(layout);
  const from = rows.findIndex((r) => "team" in r && r.team === team);
  const target = from + delta;
  if (from < 0 || target < 0 || target >= rows.length) return layout;
  const rest = rows.filter((_, i) => i !== from);
  let tier = 0;
  let position = 0;
  for (const row of rest.slice(0, target)) {
    if ("header" in row) {
      tier = row.header;
      position = 0;
    } else {
      position += 1;
    }
  }
  const next = dropTeam(layout, team, tier, position);
  return sameLayout(next, layout) ? layout : next;
}

export function addGap(layout: Layout, tier: number): Layout {
  const found = layout.tiers[tier];
  if (!found || found.gaps.includes(found.teams.length)) return layout;
  return {
    ...layout,
    tiers: layout.tiers.map((t, i) =>
      i === tier ? { ...t, gaps: [...t.gaps, t.teams.length] } : t,
    ),
  };
}

export function removeGap(layout: Layout, tier: number, gap: number): Layout {
  return {
    ...layout,
    tiers: layout.tiers.map((t, i) =>
      i === tier ? { ...t, gaps: t.gaps.filter((g) => g !== gap) } : t,
    ),
  };
}

export function dropGap(
  layout: Layout,
  from: { tier: number; gap: number },
  to: { tier: number; itemIndex: number } | null,
): Layout {
  return {
    ...layout,
    tiers: layout.tiers.map((t, i) => {
      const items =
        i === from.tier
          ? itemsOf(t).filter((item) => !isGapAt(item, from.gap))
          : itemsOf(t);
      if (to && i === to.tier) items.splice(to.itemIndex, 0, { gap: -1 });
      return tierFrom(t.name, items);
    }),
  };
}

export function stepGap(
  layout: Layout,
  tier: number,
  gap: number,
  delta: -1 | 1,
): Layout {
  const found = layout.tiers[tier];
  if (!found) return layout;
  const items = itemsOf(found);
  const at = items.findIndex((item) => isGapAt(item, gap));
  const next = at + delta;
  const a = items[at];
  const b = items[next];
  if (!a || !b) return layout;
  items[at] = b;
  items[next] = a;
  return {
    ...layout,
    tiers: layout.tiers.map((t, i) =>
      i === tier ? tierFrom(t.name, items) : t,
    ),
  };
}

export function renameTier(layout: Layout, tier: number, name: string): Layout {
  const trimmed = name.trim().slice(0, maxName);
  if (trimmed === "") return layout;
  return {
    ...layout,
    tiers: layout.tiers.map((t, i) =>
      i === tier ? { ...t, name: trimmed } : t,
    ),
  };
}

export function addTier(layout: Layout, name: string): Layout {
  const trimmed = name.trim().slice(0, maxName);
  if (trimmed === "" || layout.tiers.length >= maxTiers) return layout;
  return {
    ...layout,
    tiers: [...layout.tiers, { name: trimmed, teams: [], gaps: [] }],
  };
}

export function removeTier(layout: Layout, tier: number): Layout {
  const found = layout.tiers[tier];
  if (layout.tiers.length < 2 || !found || found.teams.length > 0) {
    return layout;
  }
  return { ...layout, tiers: layout.tiers.filter((_, i) => i !== tier) };
}

export interface Author {
  uid: string;
  displayName: string;
}

export function newList(name: string, author: Author, nowMs: number): PickList {
  return {
    id: crypto.randomUUID(),
    name: name.trim().slice(0, maxName) || "Untitled list",
    teamNumbers: [],
    tiers: [],
    dnp: [],
    authorUid: author.uid,
    authorDisplayName: author.displayName.slice(0, 128),
    updatedMs: nowMs,
  };
}

const stamped = (prev: PickList, nowMs: number) => ({
  updatedMs: Math.max(nowMs, prev.updatedMs),
});

export function applyLayout(
  prev: PickList,
  layout: Layout,
  nowMs: number,
): PickList {
  return {
    ...prev,
    tiers: layout.tiers,
    dnp: layout.dnp,
    teamNumbers: flatten(layout.tiers),
    ...stamped(prev, nowMs),
  };
}

export function applyName(
  prev: PickList,
  name: string,
  nowMs: number,
): PickList {
  const trimmed = name.trim().slice(0, maxName);
  return {
    ...prev,
    name: trimmed === "" ? prev.name : trimmed,
    ...stamped(prev, nowMs),
  };
}

export function pickListDoc(list: PickList): Raw {
  return {
    id: list.id,
    name: list.name,
    teamNumbers: list.teamNumbers,
    updatedAt: new Date(list.updatedMs).toISOString(),
    authorUid: list.authorUid,
    authorDisplayName: list.authorDisplayName,
    ...(list.tiers.length > 0
      ? {
          tiers: list.tiers.map((t) => ({
            name: t.name,
            teams: t.teams,
            ...(t.gaps.length > 0 ? { gaps: t.gaps } : {}),
          })),
        }
      : {}),
    ...(list.dnp.length > 0
      ? { dnp: list.dnp.map((d) => ({ team: d.team, reason: d.reason })) }
      : {}),
    updatedAtTs: Timestamp.fromMillis(list.updatedMs),
  };
}

export function refusalNote(sentMs: number | null, shownMs: number): string {
  if (sentMs !== null && shownMs > sentMs) {
    return "Another lead saved a newer version first, so this change was refused. The list now shows theirs.";
  }
  return "The database refused this change. Check that your role still allows editing pick lists.";
}
