import { useState } from "react";
import { matchIdOf } from "../match/brief";
import { useOutbox } from "../outbox/useOutbox";
import { DeliveryLine } from "../scout/ScoutForm";
import { AllianceMaps } from "./AllianceMaps";
import { AutoPreview } from "./AutoPreview";
import type { TrackerData } from "./data";
import type { MatchTeams, Picks } from "./plan";
import { type Author, emptyAutoPlan, planFor } from "./saved";
import { autoPlanPath, saveAutoPlan, useAutoPlans } from "./useAutoPlans";
import { useTracker } from "./useTracker";

const noPicks: Picks = {};

export function AutoPreviewPanel(props: {
  eventKey: string;
  matchKey: string;
  match: MatchTeams;
  label: string;
  us: number | null;
  signedIn: boolean;
  author: Author;
}) {
  const data = useTracker(props.eventKey);
  return data === null ? null : <SavedPreview data={data} {...props} />;
}

function SavedPreview({
  eventKey,
  matchKey,
  match,
  label,
  us,
  signedIn,
  author,
  data,
}: {
  data: TrackerData;
  eventKey: string;
  matchKey: string;
  match: MatchTeams;
  label: string;
  us: number | null;
  signedIn: boolean;
  author: Author;
}) {
  const feed = useAutoPlans();
  const outbox = useOutbox();
  const [failed, setFailed] = useState(false);
  const matchId = matchIdOf(eventKey, matchKey);
  const stored = planFor(feed.items, eventKey, matchId);
  const id = stored?.id ?? emptyAutoPlan(eventKey, matchId).id;
  const queued = outbox.find((i) => i.path === autoPlanPath(id));

  const save = (picks: Picks) => {
    setFailed(false);
    saveAutoPlan(
      stored ?? emptyAutoPlan(eventKey, matchId),
      picks,
      author,
      `Auto choices for ${label}`,
    ).catch(() => setFailed(true));
  };

  return (
    <>
      <AutoPreview
        data={data}
        match={match}
        label={label}
        us={us}
        picks={stored?.picks ?? noPicks}
        onPicks={save}
        delivery={
          (queued || failed) && (
            <p className="match-delivery" role="status">
              {failed ? (
                <span className="state" data-state="refused">
                  Could not save on this device. Try again.
                </span>
              ) : (
                <DeliveryLine
                  delivery={
                    queued
                      ? {
                          status: queued.status,
                          ...(queued.error ? { error: queued.error } : {}),
                        }
                      : undefined
                  }
                  signedIn={signedIn}
                />
              )}
            </p>
          )
        }
      />
      <AllianceMaps data={data} match={match} us={us} />
    </>
  );
}
