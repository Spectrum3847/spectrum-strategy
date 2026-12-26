import { useMemo, useState } from "react";
import { usePitEntries } from "../data/useCollections";
import { useTbaEvent } from "../data/useTbaEvent";
import { FilterChips } from "../forms/ListParts";
import {
  filterGallery,
  type GalleryFilter,
  galleryFilters,
  galleryRows,
} from "../photos/gallery";
import { PhotoGallery } from "../photos/PhotoGallery";
import { missingText, photoViews } from "../photos/views";
import { TeamLink } from "../ui/TeamLink";

const pageSize = 12;

export function PitGallery() {
  const { eventKey, teams } = useTbaEvent();
  const feed = usePitEntries();
  const [filter, setFilter] = useState<GalleryFilter>("all");
  const [limit, setLimit] = useState(pageSize);
  const rows = useMemo(
    () => galleryRows(teams, feed.items, eventKey),
    [teams, feed.items, eventKey],
  );
  const shown = filterGallery(rows, filter);
  const count = (f: GalleryFilter) => filterGallery(rows, f).length;

  if (eventKey === "") {
    return (
      <p className="secondary" role="status">
        Set an event in Settings to see its pit photos.
      </p>
    );
  }
  return (
    <div className="db-body">
      {feed.failed && (
        <p className="notice" role="alert">
          Photos could not be fully loaded, so this list may be incomplete.
        </p>
      )}
      <FilterChips<GalleryFilter>
        label="Show teams"
        value={filter}
        onPick={(f) => {
          setFilter(f);
          setLimit(pageSize);
        }}
        options={galleryFilters.map((f) => ({
          key: f.key,
          text: `${f.label} (${count(f.key)})`,
        }))}
      />
      {rows.length === 0 && (
        <p className="secondary" role="status">
          {feed.ready ? "The event has no teams listed yet." : "Loading."}
        </p>
      )}
      {rows.length > 0 && shown.length === 0 && (
        <p className="secondary" role="status">
          No team matches this filter.
        </p>
      )}
      <ul className="plain pit-gallery">
        {shown.slice(0, limit).map((r) => (
          <li key={r.team} className="pit-gallery-team">
            <div className="pit-gallery-head">
              <TeamLink team={r.team} />
              <span>{r.name}</span>
              <span className="secondary">
                {r.photos.length === 0
                  ? "No photos"
                  : `${r.shots} of ${photoViews.length} views${r.missing.length > 0 ? `, missing ${missingText(r.missing)}` : ""}`}
              </span>
            </div>
            <PhotoGallery photos={r.photos} team={r.team} />
          </li>
        ))}
      </ul>
      {shown.length > limit && (
        <button
          type="button"
          className="btn"
          onClick={() => setLimit(limit + pageSize)}
        >
          {`Show more teams (${shown.length - limit} left)`}
        </button>
      )}
    </div>
  );
}
