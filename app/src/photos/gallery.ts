import type { PitEntry } from "../data/parse";
import type { EventTeam } from "../data/tbaEvent";
import { pitEntriesFor } from "../forms/entries";
import {
  hasFlaggedShot,
  photoViews,
  shotCount,
  type TeamPhoto,
  teamPhotoList,
  teamShots,
  type ViewId,
} from "./views";

export type GalleryFilter = "all" | "missing" | "none" | "flagged";

export const galleryFilters: { key: GalleryFilter; label: string }[] = [
  { key: "all", label: "All teams" },
  { key: "missing", label: "Missing views" },
  { key: "none", label: "No photos" },
  { key: "flagged", label: "Blurry or dark" },
];

export interface GalleryRow {
  team: number;
  name: string;
  photos: TeamPhoto[];
  shots: number;
  missing: ViewId[];
  flagged: boolean;
}

export function galleryRows(
  teams: readonly EventTeam[],
  entries: readonly PitEntry[],
  eventKey: string,
): GalleryRow[] {
  return teams.map((t) => {
    const found = pitEntriesFor([...entries], t.number, eventKey);
    const shots = teamShots(found);
    return {
      team: t.number,
      name: t.nickname,
      photos: teamPhotoList(found),
      shots: shotCount(shots),
      missing: shots.missing,
      flagged: hasFlaggedShot(shots),
    };
  });
}

export function filterGallery(
  rows: readonly GalleryRow[],
  filter: GalleryFilter,
): GalleryRow[] {
  switch (filter) {
    case "all":
      return [...rows];
    case "missing":
      return rows.filter((r) => r.shots < photoViews.length);
    case "none":
      return rows.filter((r) => r.photos.length === 0);
    case "flagged":
      return rows.filter((r) => r.flagged);
  }
}
