import type { PitEntry } from "../data/parse";
import { type Issue, isBlurryOrDark, isIssue } from "./checks";

export const photoViews = [
  {
    id: "corner",
    field: "photoCorner",
    label: "Corner",
    hint: "Whole robot from one corner: front and one side, bumper number readable",
  },
  {
    id: "corner2",
    field: "photoCorner2",
    label: "Opposite corner",
    hint: "Whole robot from the diagonally opposite corner: back and the other side",
  },
  {
    id: "mechanism",
    field: "photoMechanism",
    label: "Mechanism close-up",
    hint: "Close-up of the main or most unusual mechanism",
  },
] as const;

export type ViewId = (typeof photoViews)[number]["id"];

export const mechanismTags = [
  "Intake",
  "Launcher",
  "Climber",
  "Drivetrain",
  "Other",
] as const;

export const isViewId = (v: unknown): v is ViewId =>
  photoViews.some((p) => p.id === v);

export const checksBumper = (view: ViewId | null | undefined) =>
  view !== "mechanism";

export const showsBumper = (view: ViewId | null | undefined) =>
  view === "corner" || view === "corner2";

export const viewField = (id: ViewId) =>
  photoViews.find((p) => p.id === id)?.field ?? "";

export const viewLabel = (id: ViewId) =>
  photoViews.find((p) => p.id === id)?.label ?? id;

export interface Shot {
  key: string;
  issues: Issue[];
  tag?: string;
}

export type PhotoViews = Partial<Record<ViewId, Shot>>;

type Raw = Record<string, unknown>;
const isRecord = (v: unknown): v is Raw =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function parsePhotoViews(
  data: Record<string, unknown>,
  photoKeys: readonly string[],
): PhotoViews {
  const out: PhotoViews = {};
  for (const view of photoViews) {
    const shot = data[view.field];
    if (!isRecord(shot) || typeof shot.key !== "string") continue;
    if (!photoKeys.includes(shot.key)) continue;
    const tag = typeof shot.tag === "string" && shot.tag !== "" ? shot.tag : "";
    out[view.id] = {
      key: shot.key,
      issues: Array.isArray(shot.issues) ? shot.issues.filter(isIssue) : [],
      ...(tag !== "" && { tag }),
    };
  }
  return out;
}

export function viewOfKey(views: PhotoViews, key: string): ViewId | null {
  for (const view of photoViews) {
    if (views[view.id]?.key === key) return view.id;
  }
  return null;
}

export interface TeamShots {
  views: PhotoViews;
  other: string[];
  missing: ViewId[];
}

export function teamShots(entries: readonly PitEntry[]): TeamShots {
  const views: PhotoViews = {};
  for (const e of entries) {
    for (const view of photoViews) {
      const shot = e.photoViews?.[view.id];
      if (shot && !views[view.id]) views[view.id] = shot;
    }
  }
  const claimed = new Set(Object.values(views).map((s) => s.key));
  const other = [
    ...new Set(
      entries.flatMap((e) => e.photoKeys).filter((k) => !claimed.has(k)),
    ),
  ];
  return {
    views,
    other,
    missing: photoViews.filter((v) => !views[v.id]).map((v) => v.id),
  };
}

export const shotCount = (t: TeamShots) => photoViews.length - t.missing.length;

export const viewsDone = (t: TeamShots) => t.missing.length === 0;

export function missingText(missing: readonly ViewId[]): string {
  return missing.map((v) => viewLabel(v).toLowerCase()).join(", ");
}

export const hasFlaggedShot = (t: TeamShots) =>
  Object.values(t.views).some((s) => isBlurryOrDark(s.issues));

export interface TeamPhoto {
  key: string;
  view: ViewId | null;
  issues: Issue[];
  tag?: string;
}

export function teamPhotoList(entries: readonly PitEntry[]): TeamPhoto[] {
  const shots = teamShots(entries);
  return [
    ...photoViews.flatMap((v) => {
      const shot = shots.views[v.id];
      return shot
        ? [
            {
              key: shot.key,
              view: v.id,
              issues: shot.issues,
              ...(shot.tag && { tag: shot.tag }),
            },
          ]
        : [];
    }),
    ...shots.other.map((key) => ({ key, view: null, issues: [] })),
  ];
}

export function photoName(p: TeamPhoto, extraIndex: number): string {
  if (p.view === null) return `Extra photo ${extraIndex + 1}`;
  return p.tag ? `${viewLabel(p.view)}, ${p.tag}` : viewLabel(p.view);
}
