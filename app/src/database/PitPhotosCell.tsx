import { useState } from "react";
import { isBlurryOrDark } from "../photos/checks";
import { PhotoViewer } from "../photos/PhotoViewer";
import { viewerPhotos } from "../photos/viewerList";
import {
  photoViews,
  shotCount,
  teamPhotoList,
  teamShots,
} from "../photos/views";
import type { DbRow } from "./rows";

export function PitPhotosCell({ row }: { row: DbRow }) {
  const [open, setOpen] = useState(false);
  const entry = row.pit;
  if (!entry) return null;
  const shots = teamShots([entry]);
  const photos = teamPhotoList([entry]);
  const flagged = photos.some((p) => isBlurryOrDark(p.issues));
  return (
    <>
      <span>{`${shotCount(shots)} of ${photoViews.length}`}</span>
      {flagged && (
        <span className="photo-check" data-ok="false">
          {" "}
          retake
        </span>
      )}
      {photos.length > 0 && (
        <button
          type="button"
          className="btn db-action"
          aria-label={`View photos for team ${row.team}`}
          onClick={() => setOpen(true)}
        >
          View
        </button>
      )}
      {open && (
        <PhotoViewer
          photos={viewerPhotos(row.team, photos)}
          start={0}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
