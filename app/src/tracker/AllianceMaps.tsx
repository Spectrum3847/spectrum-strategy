import { useId, useState } from "react";
import type { TrackerData } from "./data";
import type { Alliance } from "./frame";
import { HeatField, HeatKey } from "./Heat";
import { sharedMap } from "./heat";
import {
  alliancePairs,
  mapOf,
  type OverlapPhase,
  overlapPhases,
  type PairOverlap,
} from "./overlap";
import { type MatchTeams, sideOf } from "./plan";
import { Source } from "./Source";
import "./tracker.css";

const percent = (share: number) => `${Math.round(share * 100)}%`;
const phaseLabel: Record<OverlapPhase, string> = {
  auto: "Auto",
  teleop: "Teleop",
  endgame: "Endgame",
};

export function pairText(p: PairOverlap, phase: OverlapPhase): string {
  const base = `${p.a} and ${p.b} share ${percent(p.overlap)} of their ${phase} time in the same spots${p.place ? `, mostly in the ${p.place}` : ""}.`;
  return p.crowded
    ? `${base} More than ${Math.floor(p.rank * 100)}% of pairs at this event overlap less, so plan who goes where.`
    : `${base} Usual for this event.`;
}

export function AllianceMaps({
  data,
  match,
  us,
}: {
  data: TrackerData;
  match: MatchTeams;
  us: number | null;
}) {
  const headId = useId();
  const ours = sideOf(match, us);
  const [phase, setPhase] = useState<OverlapPhase>("teleop");
  const [picked, setPicked] = useState<Alliance>("red");
  if (!data.field.grid) return null;
  const side = ours ?? picked;
  const teams = match[side];
  const maps = teams.map((t) => mapOf(data, t, phase));
  const found = maps.flatMap((m) => m ?? []);
  const shared = found.length >= 2 ? sharedMap(found) : null;
  const pairs = alliancePairs(data, teams, phase);
  const whose = ours ? "our alliance" : `the ${side} alliance`;
  return (
    <section className="match-section trk" aria-labelledby={headId}>
      <h2 id={headId}>{`Where ${whose} plays`}</h2>
      <p className="secondary">
        {`Where ${whose} spent its time in other matches, drawn from its own side. This shows habits, not this match.`}
      </p>
      <fieldset className="chips">
        <legend className="sr-only">Phase</legend>
        {overlapPhases.map((p) => (
          <button
            key={p}
            type="button"
            className="chip"
            aria-pressed={phase === p}
            onClick={() => setPhase(p)}
          >
            {phaseLabel[p]}
          </button>
        ))}
      </fieldset>
      {!ours && (
        <fieldset className="chips">
          <legend className="sr-only">Alliance</legend>
          {(["red", "blue"] as const).map((a) => (
            <button
              key={a}
              type="button"
              className="chip"
              aria-pressed={side === a}
              onClick={() => setPicked(a)}
            >
              {a === "red" ? "Red alliance" : "Blue alliance"}
            </button>
          ))}
        </fieldset>
      )}
      {shared ? (
        <>
          <HeatField
            data={data}
            view={side}
            label={`Where robots of ${whose} share areas, ${phase}`}
            layers={[{ values: shared, tone: "heat" }]}
          />
          <HeatKey
            tones={["heat"]}
            words={{
              heat: "Cells where at least two of the robots spend time",
              cool: "",
            }}
          />
        </>
      ) : (
        <p className="secondary">
          The tracker needs heat maps for two of these robots to show shared
          areas.
        </p>
      )}
      <div className="trk-minis">
        {teams.map((team, i) => {
          const map = maps[i];
          return (
            <figure key={team} className="trk-mini">
              <figcaption>
                <span className="tag" data-alliance={side}>
                  {team}
                </span>
                {team === us && <span className="secondary">Our robot</span>}
                {!map && <span className="secondary">No {phase} heat map</span>}
              </figcaption>
              {map && (
                <HeatField
                  data={data}
                  view={side}
                  label={`Where team ${team} plays, ${phase}`}
                  layers={[{ values: map, tone: "heat" }]}
                />
              )}
            </figure>
          );
        })}
      </div>
      {pairs.length > 0 && (
        <ul className="plain trk-pairs">
          {pairs.map((p) => (
            <li key={`${p.a}-${p.b}`}>{pairText(p, phase)}</li>
          ))}
        </ul>
      )}
      <p className="secondary">
        Overlap is the share of time two robots spend in the same 0.5 m squares.
        The event rank compares the pair with every pair of teams at the event.
      </p>
      <Source data={data} />
    </section>
  );
}
