import { useState } from "react";
import { PhotoViewer } from "./PhotoViewer";
import { type PhotoSource, useSrc } from "./useSrc";
import "./photos.css";

export type { PhotoSource };

export function PhotoThumb({
  source,
  label,
  onOpen,
}: {
  source: PhotoSource;
  label: string;
  onOpen?: () => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const src = useSrc(source, attempt);

  if (src.status !== "ready") {
    return (
      <div className="photo-thumb photo-empty">
        <p className="photo-empty-text secondary">
          {src.status === "loading" ? "Loading" : src.text}
        </p>
        {src.status === "missing" && (
          <button
            type="button"
            className="btn"
            onClick={() => setAttempt(attempt + 1)}
          >
            Try again
          </button>
        )}
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        className="photo-thumb"
        aria-label={`View ${label}`}
        onClick={() => (onOpen ? onOpen() : setOpen(true))}
      >
        <img src={src.url} alt={label} />
      </button>
      {open && (
        <PhotoViewer
          photos={[{ id: label, source, label }]}
          start={0}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
