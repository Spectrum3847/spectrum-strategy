import { useMemo } from "react";
import { useTbaEvent } from "../data/useTbaEvent";
import { useScoutData } from "../scout/ScoutData";
import type { TrackerData } from "../tracker/data";
import {
  minOverall,
  minPerScout,
  type ScoutStarts,
  startCheck,
} from "../tracker/startCheck";
import { useTracker } from "../tracker/useTracker";
import type { AccuracyEntry } from "./opr";

const percent = (share: number) => `${Math.round(share * 100)}%`;

function Row({ scout }: { scout: ScoutStarts }) {
  const missed = scout.pairs.filter((p) => !p.agree).slice(0, 4);
  return (
    <tr>
      <th scope="row">{scout.name}</th>
      <td className="acc-num">
        {scout.enough
          ? `${scout.agree} of ${scout.pairs.length} (${percent(scout.agree / scout.pairs.length)})`
          : `${scout.pairs.length} compared`}
      </td>
      <td>
        {scout.enough
          ? missed.length === 0
            ? "None"
            : missed
                .map(
                  (p) => `${p.match} ${p.team}: said ${p.said}, saw ${p.saw}`,
                )
                .join("; ")
          : `Not enough data, needs ${minPerScout}`}
      </td>
    </tr>
  );
}

function Body({
  data,
  entries,
}: {
  data: TrackerData;
  entries: AccuracyEntry[];
}) {
  const { config } = useScoutData();
  const tba = useTbaEvent();
  const check = useMemo(
    () => startCheck(data, config, entries, tba.matches),
    [data, config, entries, tba.matches],
  );
  return (
    <section className="acc-start" aria-labelledby="acc-start-h">
      <h2 id="acc-start-h">Start spots against the tracker</h2>
      <p className="secondary">
        Where each scout said the robot started, against where RobotTracker saw
        it start in the same match. Only starts the tracker saw are compared, in
        matches the schedule confirms. The tracker can be wrong too: check a
        match on video before you raise it with a scout.
      </p>
      {check.pairs.length === 0 ? (
        <p className="secondary" role="status">
          No scouted start lines up with a start the tracker saw yet.
        </p>
      ) : (
        <>
          <p role="status">
            {check.enough
              ? `Agree on ${check.agree} of ${check.pairs.length} compared starts (${percent(check.agree / check.pairs.length)}).`
              : `${check.pairs.length} starts compared so far, too few to say how well scouts and the tracker agree. It needs ${minOverall}.`}
          </p>
          <div className="acc-scroll">
            <table className="acc-table">
              <caption className="sr-only">
                Scouts by start spots that match the tracker
              </caption>
              <thead>
                <tr>
                  <th scope="col">Scout</th>
                  <th scope="col" className="acc-num">
                    Agree
                  </th>
                  <th scope="col">Differences</th>
                </tr>
              </thead>
              <tbody>
                {check.scouts.map((s) => (
                  <Row key={s.name.toLowerCase()} scout={s} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export function StartCheck({
  eventKey,
  entries,
}: {
  eventKey: string;
  entries: AccuracyEntry[];
}) {
  const data = useTracker(eventKey);
  return data === null ? null : <Body data={data} entries={entries} />;
}
