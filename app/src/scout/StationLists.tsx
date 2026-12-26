import { skipReasons } from "../data/skips";
import type { MissedList, UpcomingRow } from "./station";
import "./station.css";

export function StationLists({
  station,
  upcoming,
  missed,
  onOpen,
}: {
  station: string;
  upcoming: UpcomingRow[];
  missed: MissedList;
  onOpen(matchNumber: number): void;
}) {
  return (
    <>
      {upcoming.length > 0 && (
        <div className="saved-list station-list">
          <h3>Coming up at {station}</h3>
          <ul className="outbox upcoming">
            {upcoming.map((row) => (
              <li key={row.matchNumber}>
                <span className="up-match">Q{row.matchNumber}</span>
                <span>
                  {row.team === null ? "Team unknown" : `Team ${row.team}`}
                </span>
                {row.scout && (
                  <span className="secondary up-scout">
                    <span className="sr-only">Scheduled scout </span>
                    {row.scout}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {missed.total > 0 && (
        <div className="saved-list station-list">
          <h3>
            Missed at this station
            {missed.total > missed.rows.length
              ? `, latest ${missed.rows.length} of ${missed.total}`
              : ""}
          </h3>
          <p className="secondary">
            No entry from {station}. Tap one to fill it in.
          </p>
          <div className="chips">
            {missed.rows.map((row) => (
              <button
                key={row.matchNumber}
                type="button"
                className="chip"
                aria-label={`Scout Q${row.matchNumber}${
                  row.team === null ? "" : `, team ${row.team}`
                } at ${station}${
                  row.skipped ? `, skipped: ${skipReasons[row.skipped]}` : ""
                }`}
                onClick={() => onOpen(row.matchNumber)}
              >
                Q{row.matchNumber}
                {row.team === null ? "" : `, ${row.team}`}
                {row.skipped ? ` (skipped: ${skipReasons[row.skipped]})` : ""}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
