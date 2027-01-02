import { useId, useState } from "react";
import { matchLabel } from "../data/matchKey";
import type { Routine, Run, TrackerData } from "./data";
import { FieldSvg } from "./FieldSvg";
import { pathLines, toView } from "./frame";
import { routineName, routinesOf, seenOnce, teamData } from "./routines";
import { Source } from "./Source";
import "./tracker.css";

const palette = 6;
const percent = (share: number) => `${Math.round(share * 100)}%`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const points = (line: [number, number][]) =>
  line.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");

function sideCounts(routine: Routine): string {
  return (["depot", "outpost"] as const)
    .map(
      (side) =>
        [side, routine.list.filter((r) => r.side === side).length] as const,
    )
    .filter(([, n]) => n > 0)
    .map(([side, n]) => `${side} side ${n}`)
    .join(", ");
}

function RoutineButton({
  routine,
  color,
  picked,
  onPick,
}: {
  routine: Routine;
  color: number;
  picked: boolean;
  onPick(): void;
}) {
  const sides = sideCounts(routine);
  return (
    <li>
      <button
        type="button"
        className="trk-routine"
        aria-pressed={picked}
        onClick={onPick}
      >
        <i className="trk-swatch" data-routine={color} aria-hidden="true" />
        <span>
          <strong>{routineName(routine.name)}</strong>
          {`, ${plural(routine.runs, "run")}, ${routine.completed} of ${routine.judged} completed`}
          {seenOnce(routine) && <span className="tag">Seen once</span>}
          <span className="secondary trk-lines">
            {[sides, routine.failures].filter(Boolean).join(". ")}
          </span>
          {routine.route !== "" && (
            <span className="secondary trk-lines">{routine.route}</span>
          )}
        </span>
      </button>
    </li>
  );
}

export function TeamAutos({ data, team }: { data: TrackerData; team: number }) {
  const headId = useId();
  const [only, setOnly] = useState<string | null>(null);
  const info = teamData(data, team);
  if (!info) {
    return (
      <section className="team-section trk" aria-labelledby={headId}>
        <h2 id={headId}>Autos (tracker)</h2>
        <p className="secondary">
          {`RobotTracker has no data for ${team} at this event.`}
        </p>
        <Source data={data} />
      </section>
    );
  }
  const { field, dt } = data;
  const routines = routinesOf(data, team);
  const colorOf = (name: string) =>
    routines.findIndex((r) => r.name === name) % palette;
  const shown = info.autos.filter((a) => only === null || a.routine === only);
  const start = (run: Run) => run.path[0] ?? null;
  return (
    <section className="team-section trk" aria-labelledby={headId}>
      <h2 id={headId}>Autos (tracker)</h2>
      <p className="secondary">
        Every auto RobotTracker saw for this team, drawn from the red side.
        Solid lines completed, dashed lines went wrong, and dots mark where each
        auto started. Tap a routine to show only it.
      </p>
      <div className="trk-stage">
        <FieldSvg
          field={field}
          label={`Autos of team ${team}`}
          crop={[0, field.L / 2 + 1.2]}
        >
          {() => (
            <>
              {shown.map((run) =>
                run.routine === ""
                  ? null
                  : pathLines(run.path, "red", field, dt).map((line) => (
                      <polyline
                        key={`${run.match}-${line[0]?.join(",")}`}
                        className="trk-run"
                        data-routine={colorOf(run.routine)}
                        data-went={
                          run.outcome === "completed" ? "right" : "wrong"
                        }
                        points={points(line)}
                      />
                    )),
              )}
              {shown.flatMap((run) => {
                const p = start(run);
                if (!p) return [];
                const [x, y] = toView(p, "red", field);
                return [
                  <circle
                    key={run.match}
                    className="trk-start"
                    data-routine={
                      run.routine === "" ? "none" : colorOf(run.routine)
                    }
                    cx={x}
                    cy={y}
                    r={0.14}
                  />,
                ];
              })}
            </>
          )}
        </FieldSvg>
      </div>
      {routines.length > 0 ? (
        <ul className="plain trk-routines">
          {routines.map((r, i) => (
            <RoutineButton
              key={r.name}
              routine={r}
              color={i % palette}
              picked={only === r.name}
              onPick={() => setOnly(only === r.name ? null : r.name)}
            />
          ))}
        </ul>
      ) : (
        <p className="secondary">No routine was recognised for this team.</p>
      )}
      <p className="secondary">
        {[
          info.seen !== null ? `Seen ${percent(info.seen)} of match time.` : "",
          info.lanes
            ? `Crossings: trench ${info.lanes.trench}, bump ${info.lanes.bump}${info.lanes.unseen > 0 ? `, ${info.lanes.unseen} not seen` : ""}.`
            : "",
          info.dead.length > 0
            ? `Possibly dead or stuck: ${info.dead.map((m) => matchLabel(`_${m.split("_").pop()}`)).join(", ")}.`
            : "",
        ]
          .filter(Boolean)
          .join(" ")}
      </p>
      <Source data={data} />
    </section>
  );
}
