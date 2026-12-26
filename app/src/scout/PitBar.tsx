import { useEffect, useState } from "react";
import type { PitEntry } from "../data/parse";
import { PhotoGallery } from "../photos/PhotoGallery";
import { teamPhotoList } from "../photos/views";
import { answersFor } from "../team/format";
import { Sheet } from "../ui/Sheet";
import "./aids.css";
import { newestPit } from "../teams/compare";
import type { ScoutConfig } from "./config";

export function PitBar({
  team,
  entries,
  config,
}: {
  team: number;
  entries: readonly PitEntry[];
  config: ScoutConfig;
}) {
  const [open, setOpen] = useState(false);
  const entry = team > 0 ? (newestPit([...entries]).get(team) ?? null) : null;
  useEffect(() => {
    if (!entry) setOpen(false);
  }, [entry]);
  if (!entry) return null;
  return (
    <>
      <button
        type="button"
        className="pit-bar"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span>Pit report, Team {team}</span>
        <span aria-hidden="true">Open</span>
      </button>
      {open && (
        <PitSheet
          team={team}
          entry={entry}
          config={config}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function PitSheet({
  team,
  entry,
  config,
  onClose,
}: {
  team: number;
  entry: PitEntry;
  config: ScoutConfig;
  onClose(): void;
}) {
  const answers = answersFor(config, entry.fieldValues);
  return (
    <Sheet
      label={`Pit report, team ${team}`}
      initialFocus="button"
      onClose={onClose}
    >
      <div className="sheet-head">
        <h2>Pit report, Team {team}</h2>
        <button
          type="button"
          className="btn"
          aria-label="Close pit report"
          onClick={onClose}
        >
          Close
        </button>
      </div>
      {entry.scoutName && (
        <p className="secondary">Scouted by {entry.scoutName}</p>
      )}
      {answers.length === 0 ? (
        <p className="secondary">This pit record has no answers.</p>
      ) : (
        <dl className="pit-answers">
          {answers.map((a) => (
            <div key={a.label} className="pit-answer">
              <dt>{a.label}</dt>
              <dd>{a.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <PhotoGallery photos={teamPhotoList([entry])} team={team} />
    </Sheet>
  );
}
