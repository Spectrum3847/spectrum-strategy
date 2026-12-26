import { useState } from "react";
import type { Correction } from "../data/corrections";
import { matchLabel } from "../data/matchKey";
import { useOutbox } from "../outbox/useOutbox";
import { DeliveryLine } from "../scout/ScoutForm";
import type { RemoteEntry } from "../scout/schedule";
import { cancelled, isDone, type RescoutRequest, rescoutPath } from "./model";
import "./rescout.css";
import { saveRequest } from "./useRescouts";

export function RescoutList({
  requests,
  entries,
  corrections,
  canCancel,
}: {
  requests: RescoutRequest[];
  entries: RemoteEntry[];
  corrections: Correction[];
  canCancel: boolean;
}) {
  const outbox = useOutbox();
  const [error, setError] = useState(false);
  const rows = requests
    .filter((r) => r.status === "open")
    .map((r) => ({ r, done: isDone(r, entries, corrections) }))
    .sort((a, b) => Number(a.done) - Number(b.done));
  if (rows.length === 0) return null;

  async function cancel(request: RescoutRequest) {
    setError(false);
    try {
      await saveRequest(cancelled(request, Date.now()));
    } catch {
      setError(true);
    }
  }

  return (
    <section aria-labelledby="rv-rescouts">
      <h2 id="rv-rescouts">Rescouts asked</h2>
      {error && (
        <div className="notice" role="alert">
          Could not cancel that rescout. Try again.
        </div>
      )}
      <ul className="plain">
        {rows.map(({ r, done }) => {
          const sent = outbox.find((i) => i.path === rescoutPath(r.id));
          return (
            <li key={r.id} className="rs-row">
              <div className="rs-head">
                <strong>
                  {matchLabel(r.matchKey)}, {r.station}
                </strong>
                <span>Team {r.teamNumber}</span>
                <span>{r.scoutName || "Nobody named"}</span>
                <span className="secondary">{done ? "Done" : "Open"}</span>
              </div>
              {sent && (
                <p className="secondary" role="status">
                  <DeliveryLine delivery={sent} signedIn />
                </p>
              )}
              {canCancel && !done && (
                <div className="actions">
                  <button
                    type="button"
                    className="btn"
                    aria-label={`Cancel rescout of team ${r.teamNumber}`}
                    onClick={() => void cancel(r)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
