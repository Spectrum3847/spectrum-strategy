import { useState } from "react";
import { isBlurryOrDark } from "./checks";
import { PhotoThumb } from "./PhotoThumb";
import { PhotoViewer } from "./PhotoViewer";
import { viewerPhotos } from "./viewerList";
import { photoName, type TeamPhoto } from "./views";
import "./photos.css";

export function PhotoGallery({
  photos,
  team,
}: {
  photos: readonly TeamPhoto[];
  team: number;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (photos.length === 0) return null;
  let other = 0;
  return (
    <>
      <ul className="plain photo-grid" aria-label="Robot photos">
        {photos.map((p, i) => {
          const name = photoName(p, p.view === null ? other++ : 0);
          return (
            <li key={p.key} className="photo-tile">
              <PhotoThumb
                source={{ key: p.key }}
                label={name.toLowerCase()}
                onOpen={() => setOpen(i)}
              />
              <p className="photo-state">{name}</p>
              {isBlurryOrDark(p.issues) && (
                <p className="photo-check" data-ok="false">
                  Check this photo
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {open !== null && (
        <PhotoViewer
          photos={viewerPhotos(team, photos)}
          start={open}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
