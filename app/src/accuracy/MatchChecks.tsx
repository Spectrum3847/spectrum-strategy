import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useCorrector } from "../corrections/useCorrect";
import { useCorrectedEntries } from "../corrections/useCorrectedEntries";
import { readCache, writeCache } from "../data/cache";
import { matchLabel, matchPath } from "../data/matchKey";
import type { AllianceFuel } from "../data/tbaBreakdown";
import { useOutbox } from "../outbox/useOutbox";
import {
  askedScout,
  newRequest,
  rescoutId,
  rescoutPath,
} from "../rescout/model";
import { saveRequest, useRescouts } from "../rescout/useRescouts";
import { normalizeStation } from "../scout/config";
import { useScoutData } from "../scout/ScoutData";
import { DeliveryLine } from "../scout/ScoutForm";
import { stationOf } from "../scout/schedule";
import { TeamLink } from "../ui/TeamLink";
import {
  checkEntries,
  countFlagged,
  type EntryCheck,
  looksFineKey,
  minAlliances,
  toCheck,
} from "./matchCheck";
import { season } from "./season";
import "../rescout/rescout.css";
import "./accuracy.css";

const fineKey = "ss.accuracy.looksFine";
const keptFine = 500;

const climbText = (level: number) =>
  level === 0 ? "no climb" : `Level ${level}`;

const stationFor = (c: EntryCheck) =>
  normalizeStation(stationOf(c.entry.fieldValues)) ??
  `${c.alliance === "red" ? "R" : "B"}${c.position}`;

function Findings({ row }: { row: EntryCheck }) {
  const { climb, count, estimate } = row;
  return (
    <>
      {countFlagged(row) && (
        <>
          <p>
            {row.status === "off"
              ? `${row.scout}'s count looks far off.`
              : "The alliance's counts do not add up to the official score. It is not clear whose count is off."}
          </p>
          <p>
            Counted {count}, best guess of the real number{" "}
            {Math.round(estimate ?? 0)}, this robot usually scores{" "}
            {Math.round(row.usual ?? 0)}. Match accuracy about{" "}
            {Math.round((row.accuracy ?? 0) * 10) * 10}%.
          </p>
          <p className="secondary">
            Alliance: {row.official} official, {row.scouted} scouted.
          </p>
        </>
      )}
      {climb && (
        <p>
          {row.scout} recorded {climbText(climb.scout)}, The Blue Alliance has{" "}
          {climbText(climb.official)}.
        </p>
      )}
    </>
  );
}

export function MatchChecks({
  eventKey,
  official,
}: {
  eventKey: string;
  official: AllianceFuel[];
}) {
  const entries = useCorrectedEntries(eventKey);
  const { config } = useScoutData();
  const requests = useRescouts(eventKey);
  const { canCorrect, author } = useCorrector(eventKey);
  const outbox = useOutbox();
  const [fine, setFine] = useState(
    () => new Set(readCache<string[]>(fineKey) ?? []),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const result = useMemo(
    () => checkEntries(entries.items, official, config),
    [entries.items, official, config],
  );
  type Row = (typeof result.checks)[number];
  const { open, asked } = toCheck(
    result.checks,
    requests.items,
    entries.items,
    fine,
  );

  function looksFine(row: EntryCheck) {
    const next = [...fine, looksFineKey(row)].slice(-keptFine);
    writeCache(fineKey, next);
    setFine(new Set(next));
  }

  async function askRedo(row: Row) {
    setBusy(true);
    setError(false);
    const station = stationFor(row);
    const id = rescoutId(row.matchKey, station);
    try {
      await saveRequest(
        newRequest(
          {
            eventKey,
            matchKey: row.matchKey,
            station,
            teamNumber: row.entry.teamNumber,
            reason: "redo",
            ...askedScout(row.entry),
            replaceEntryId: row.entry.id,
          },
          requests.items.find((r) => r.id === id) ?? null,
          author,
          Date.now(),
        ),
      );
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const item = (row: Row, isAsked: boolean) => {
    const team = row.entry.teamNumber;
    const label = `team ${team} in ${matchLabel(row.matchKey)}`;
    const id = rescoutId(row.matchKey, stationFor(row));
    const sent = outbox.find((i) => i.path === rescoutPath(id));
    return (
      <li key={row.entry.id} className="rs-row">
        <div className="rs-head">
          <Link to={matchPath(row.matchKey)}>{matchLabel(row.matchKey)}</Link>
          <span>{row.alliance === "red" ? "Red" : "Blue"}</span>
          <TeamLink team={team} />
          <strong>{row.scout}</strong>
        </div>
        <Findings row={row} />
        {isAsked ? (
          <>
            <p className="secondary">Asked for a redo.</p>
            {sent && (
              <p className="secondary" role="status">
                <DeliveryLine delivery={sent} signedIn />
              </p>
            )}
          </>
        ) : (
          <div className="actions">
            {canCorrect && (
              <button
                type="button"
                className="btn"
                aria-label={`Ask for a redo of ${label}`}
                disabled={busy || !requests.ready}
                onClick={() => void askRedo(row)}
              >
                Ask for a redo
              </button>
            )}
            <button
              type="button"
              className="btn"
              aria-label={`Looks fine: ${label}`}
              onClick={() => looksFine(row)}
            >
              Looks fine
            </button>
          </div>
        )}
      </li>
    );
  };

  if (!entries.ready) return null;
  const { scale } = result;
  return (
    <section className="acc-checks" aria-labelledby="acc-checks">
      <h2 id="acc-checks">Matches to check</h2>
      <p className="acc-intro">
        Alliances whose counts do not add up to the official auto and teleop{" "}
        {season.pieceName}. A scout is named only when it is clear whose count
        is off. It finds large misses only. A robot that broke down or played
        defense can look the same, so watch the video before asking for a redo.
        Match accuracy is rough, give or take about 10 points.
      </p>
      {entries.correctionsFailed && (
        <div className="notice" role="alert">
          Lead corrections could not be read, so fixed entries may be listed.
        </div>
      )}
      {error && (
        <div className="notice" role="alert">
          Could not save that rescout. Try again.
        </div>
      )}
      {!scale.ready && (
        <p className="secondary">
          Counts are checked once {minAlliances} fully scouted alliances have
          official auto and teleop counts ({scale.alliances} so far).
        </p>
      )}
      {scale.ready && open.length === 0 && (
        <p className="secondary">Nothing stands out.</p>
      )}
      {open.length + asked.length > 0 && (
        <ul className="plain">
          {open.map((row) => item(row, false))}
          {asked.map((row) => item(row, true))}
        </ul>
      )}
    </section>
  );
}
