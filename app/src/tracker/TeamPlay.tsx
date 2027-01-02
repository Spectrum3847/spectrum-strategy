import { useId, useMemo, useState } from "react";
import type { Phase, TeamData, TrackerData } from "./data";
import { HeatField, HeatKey, type Layer } from "./Heat";
import { against, dense } from "./heat";
import { rankOf, zoneRows } from "./play";
import { Source } from "./Source";
import "./tracker.css";

const percent = (share: number | null) =>
  share === null ? "none" : `${Math.round(share * 100)}%`;
const one = (n: number | null, digits = 1) =>
  n === null ? "none" : n.toFixed(digits);

const choices: { phase: Phase; label: string }[] = [
  { phase: "auto", label: "Auto" },
  { phase: "teleop", label: "Teleop" },
  { phase: "endgame", label: "Endgame" },
  { phase: "match", label: "Whole match" },
];

function Zones({ team }: { team: TeamData }) {
  const rows = zoneRows(team);
  if (rows.length === 0) return null;
  return (
    <>
      <h3>Time by zone</h3>
      <ul className="plain trk-zones">
        {rows.map((r) => (
          <li key={r.label} className="trk-zone-row">
            <span className="trk-zone-head">
              <strong>{r.label}</strong>
              <span className="secondary">
                {`own ${percent(r.own)}, neutral ${percent(r.neutral)}, opponent ${percent(r.opp)}`}
              </span>
            </span>
            <span className="trk-zone-bar" aria-hidden="true">
              <i data-part="own" style={{ flexGrow: r.own }} />
              <i data-part="neutral" style={{ flexGrow: r.neutral }} />
              <i data-part="opp" style={{ flexGrow: r.opp }} />
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Movement({
  data,
  team,
  info,
}: {
  data: TrackerData;
  team: number;
  info: TeamData;
}) {
  const move = info.move;
  if (!move) return null;
  const rank = rankOf(data, team, (t) => t.move?.cyclesPerMatch ?? null);
  const facts: [string, string][] = [
    [
      "Trips home per match",
      `${one(move.cyclesPerMatch)}${rank ? `, #${rank.rank} of ${rank.of}` : ""}`,
    ],
    [
      "Trips home a minute, own hub on and off",
      `${one(move.cyclesHubOn, 2)} and ${one(move.cyclesHubOff, 2)}`,
    ],
    ["Standing still", percent(move.still)],
    ["Stops per match", one(move.stopsPerMatch)],
    [
      "Longest stop",
      move.longestStop === null ? "none" : `${Math.round(move.longestStop)} s`,
    ],
  ];
  return (
    <>
      <h3>Movement</h3>
      <dl className="trk-facts">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="secondary">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export function TeamPlay({ data, team }: { data: TrackerData; team: number }) {
  const headId = useId();
  const [phase, setPhase] = useState<Phase>("teleop");
  const [vsAverage, setVsAverage] = useState(false);
  const info = data.teams.get(team);
  const grid = data.field.grid;
  const maps = useMemo(
    () => ({
      shown: grid ? dense(info?.heat[phase], grid) : null,
      average: grid ? dense(grid.avg, grid) : null,
    }),
    [grid, info, phase],
  );
  if (!info || !grid || Object.keys(info.heat).length === 0) return null;
  const compare = vsAverage && phase === "match" && maps.average !== null;
  const layers: Layer[] = [];
  if (maps.shown) {
    if (compare && maps.average) {
      const diff = against(maps.shown, maps.average);
      layers.push(
        { values: diff.less, tone: "cool", max: diff.max },
        { values: diff.more, tone: "heat", max: diff.max },
      );
    } else {
      layers.push({ values: maps.shown, tone: "heat" });
    }
  }
  return (
    <section className="team-section trk" aria-labelledby={headId}>
      <h2 id={headId}>Where they play (tracker)</h2>
      <p className="secondary">
        Share of match time in each part of the field, from the red side, so the
        team's own zone is on the left. Time the robot was not seen is not
        counted.
      </p>
      <fieldset className="chips">
        <legend className="sr-only">Phase</legend>
        {choices.map((c) => (
          <button
            key={c.phase}
            type="button"
            className="chip"
            aria-pressed={phase === c.phase}
            onClick={() => setPhase(c.phase)}
          >
            {c.label}
          </button>
        ))}
        {phase === "match" && maps.average && (
          <button
            type="button"
            className="chip"
            aria-pressed={vsAverage}
            onClick={() => setVsAverage(!vsAverage)}
          >
            Against the event average
          </button>
        )}
      </fieldset>
      {maps.shown ? (
        <>
          <HeatField
            data={data}
            view="red"
            label={`Where team ${team} plays, ${choices.find((c) => c.phase === phase)?.label.toLowerCase()}${compare ? ", against the event average" : ""}`}
            layers={layers}
          />
          <HeatKey
            tones={compare ? ["heat", "cool"] : ["heat"]}
            words={{
              heat: compare
                ? "More time than the average robot"
                : "Little time to most time",
              cool: "Less time than the average robot",
            }}
          />
        </>
      ) : (
        <p className="secondary">No heat map for this phase.</p>
      )}
      <Zones team={info} />
      <Movement data={data} team={team} info={info} />
      <p className="secondary">
        {info.seen !== null && `Seen ${percent(info.seen)} of match time. `}
        {info.matches !== null && `${info.matches} matches tracked.`}
      </p>
      <Source data={data} />
    </section>
  );
}
