import type { Correction } from "../data/corrections";
import { matchLabel } from "../data/matchKey";
import type { ScoutShifts } from "../scout/credit";
import type { RemoteEntry, ScheduledMatch } from "../scout/schedule";
import { useMatchVideos } from "../video/matchVideos";
import { PlayButton } from "../video/PlayButton";
import {
  freeText,
  isOpen,
  qualNumber,
  type RescoutReason,
  type RescoutRequest,
} from "./model";
import "./rescout.css";

const why: Record<RescoutReason, string> = {
  missed: "Nobody has this robot yet",
  "wrong-robot": "You watched another robot in this match",
  redo: "The count did not fit the official score",
};

interface Props {
  eventKey: string;
  requests: RescoutRequest[];
  entries: RemoteEntry[];
  corrections?: Correction[];
  schedule: ScheduledMatch[];
  shifts: ScoutShifts | null;
  uid: string | null;
  creditUid: string | null;
  currentMatch: number | null;
  onOpen(request: RescoutRequest): void;
}

function Rows(props: Props & { rows: RescoutRequest[] }) {
  const videos = useMatchVideos(props.eventKey);
  const free = freeText(props.shifts, props.uid ?? "", props.currentMatch);
  return (
    <section className="rs-card" aria-labelledby="rs-mine">
      <h2 id="rs-mine">Rescouts for you</h2>
      {free && <p className="secondary">{free}</p>}
      <ul className="plain">
        {props.rows.map((r) => {
          const match = props.schedule.find(
            (m) => m.key.toLowerCase() === r.matchKey,
          );
          const label = matchLabel(r.matchKey);
          return (
            <li key={r.id} className="rs-row">
              <div className="rs-head">
                <strong>
                  {label}, {r.station}
                </strong>
                <span>Team {r.teamNumber}</span>
              </div>
              <p className="secondary">{why[r.reason]}</p>
              <div className="actions">
                {match && (
                  <PlayButton
                    eventKey={props.eventKey}
                    match={match}
                    label={label}
                    videos={videos}
                    team={r.teamNumber}
                  />
                )}
                {qualNumber(r.matchKey) !== null && (
                  <button
                    type="button"
                    className="btn"
                    aria-label={`Scout team ${r.teamNumber} in ${label}`}
                    onClick={() => props.onOpen(r)}
                  >
                    Scout it
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function RescoutCard(props: Props) {
  const rows = props.requests
    .filter(
      (r) =>
        r.scoutUid !== undefined &&
        (r.scoutUid === props.uid || r.scoutUid === props.creditUid) &&
        isOpen(r, props.entries, props.corrections),
    )
    .sort(
      (a, b) => (qualNumber(a.matchKey) ?? 0) - (qualNumber(b.matchKey) ?? 0),
    );
  return rows.length === 0 ? null : <Rows {...props} rows={rows} />;
}
