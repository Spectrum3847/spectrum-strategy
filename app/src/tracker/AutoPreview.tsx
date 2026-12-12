import { type ReactNode, useId, useMemo, useRef, useState } from "react";
import { matchLabel } from "../data/matchKey";
import { isPoor, Stage } from "./AutoStage";
import { contacts, type PairIssue, pairIssues, touchMetres } from "./contacts";
import { autoSeconds, sides, type TrackerData } from "./data";
import { bestPlans, type Plan } from "./finder";
import type { Alliance } from "./frame";
import { PauseIcon, PlayIcon } from "./icons";
import { PlanFinder } from "./PlanFinder";
import {
  type MatchTeams,
  matchRobots,
  type Picks,
  type Robot,
  sideOf,
} from "./plan";
import {
  type Choice,
  routineName,
  routinesOf,
  sameChoice,
  seenOnce,
} from "./routines";
import { Source } from "./Source";
import { issueText, seconds } from "./text";
import { useOnScreen, usePlayback } from "./usePlayback";
import "./tracker.css";

const sideLabel = { depot: "Depot", outpost: "Outpost" } as const;

function RobotRow({
  data,
  robot,
  us,
  onChoose,
}: {
  data: TrackerData;
  robot: Robot;
  us: number | null;
  onChoose(choice: Choice): void;
}) {
  const routines = routinesOf(data, robot.team);
  const choice = robot.choice;
  const current = routines.find((r) => r.name === choice?.routine);
  return (
    <li className="trk-row">
      <div className="trk-who">
        <span className="tag" data-alliance={robot.alliance}>
          {robot.team}
        </span>
        {robot.team === us && <span className="secondary">Our robot</span>}
      </div>
      {!current || !choice ? (
        <p className="secondary">No tracker data, so it is not on the field.</p>
      ) : (
        <>
          <select
            className="input"
            aria-label={`${robot.team} routine`}
            value={current.name}
            onChange={(e) => {
              const next = routines.find((r) => r.name === e.target.value);
              const side = next?.sides.includes(choice.side)
                ? choice.side
                : next?.sides[0];
              if (next && side) onChoose({ routine: next.name, side });
            }}
          >
            {routines.map((r) => (
              <option key={r.name} value={r.name}>
                {`${routineName(r.name)}, ${r.runs} run${r.runs === 1 ? "" : "s"}`}
              </option>
            ))}
          </select>
          <fieldset className="chips">
            <legend className="sr-only">{`${robot.team} side`}</legend>
            {sides.map((side) => {
              const ran = current.sides.includes(side);
              return (
                <button
                  key={side}
                  type="button"
                  className="chip"
                  aria-pressed={choice.side === side}
                  disabled={!ran}
                  title={ran ? undefined : `Never run from the ${side} side`}
                  onClick={() => onChoose({ routine: current.name, side })}
                >
                  {sideLabel[side]}
                </button>
              );
            })}
          </fieldset>
          <p className="secondary trk-note">
            {seenOnce(current) && <span className="tag">Seen once</span>}
            {`${current.completed} of ${current.judged} completed`}
            {robot.run
              ? `. Showing ${matchLabel(`_${robot.run.match}`)}, ${robot.run.outcome}.`
              : "."}
            {isPoor(robot) ? " Poorly tracked." : ""}
          </p>
        </>
      )}
    </li>
  );
}

function Contacts({
  data,
  issues,
  ours,
  missing,
}: {
  data: TrackerData;
  issues: PairIssue[];
  ours: Alliance | null;
  missing: number[];
}) {
  const mine = issues.filter((p) => p.partners && p.a.alliance === ours);
  const rest = issues.filter((p) => !mine.includes(p));
  const line = (p: PairIssue) => (
    <li key={`${p.a.team}-${p.b.team}`}>
      {issueText(p, data.field)}
      {p.partners ? "" : ", one from each alliance"}
    </li>
  );
  return (
    <div className="trk-contacts">
      <h3>Possible contacts</h3>
      {mine.length > 0 ? (
        <ul className="plain">{mine.map(line)}</ul>
      ) : (
        <p>
          {ours
            ? `None of our autos come within ${touchMetres} m of each other.`
            : `No partners come within ${touchMetres} m of each other.`}
        </p>
      )}
      {rest.length > 0 && (
        <details>
          <summary>{`Other contacts (${rest.length})`}</summary>
          <ul className="plain">{rest.map(line)}</ul>
        </details>
      )}
      {missing.length > 0 && (
        <p className="secondary">{`No tracker data for ${missing.join(", ")}, so they are not on the field.`}</p>
      )}
      <p className="secondary">
        {`A contact means two robots came within ${touchMetres} m. Tracker points are about 0.35 m off and each path is from a different match, so a contact is possible, not certain.`}
      </p>
    </div>
  );
}

export interface AutoPreviewProps {
  data: TrackerData;
  match: MatchTeams;
  label: string;
  us: number | null;
  picks: Picks;
  onPicks(next: Picks): void;
  delivery?: ReactNode;
}

export function AutoPreview({
  data,
  match,
  label,
  us,
  picks,
  onPicks,
  delivery,
}: AutoPreviewProps) {
  const headId = useId();
  const stage = useRef<HTMLDivElement>(null);
  const playback = usePlayback(autoSeconds, useOnScreen(stage));
  const ours = sideOf(match, us);
  const robots = useMemo(
    () => matchRobots(data, match, picks),
    [data, match, picks],
  );
  const issues = useMemo(() => pairIssues(data, robots), [data, robots]);
  const marks = useMemo(
    () => contacts(data, robots).map((c) => c.at),
    [data, robots],
  );
  const planKey = `${ours}:${match.red.join(",")}:${match.blue.join(",")}`;
  const [found, setFound] = useState<{
    key: string;
    data: TrackerData;
    plans: Plan[];
  } | null>(null);
  const plans =
    found?.key === planKey && found.data === data ? found.plans : null;
  const missing = robots.filter((r) => r.path === null).map((r) => r.team);

  const inUse = (plan: Plan) =>
    ours !== null &&
    match[ours].every((t) => {
      const wanted = plan.picks[t];
      return (
        !wanted || sameChoice(robots.find((r) => r.team === t)?.choice, wanted)
      );
    });

  const groups: { title: string; alliance: Alliance }[] =
    ours === null
      ? [
          { title: "Red alliance", alliance: "red" },
          { title: "Blue alliance", alliance: "blue" },
        ]
      : [
          { title: `Our alliance, ${ours}`, alliance: ours },
          {
            title: `Opponents, ${ours === "red" ? "blue" : "red"}`,
            alliance: ours === "red" ? "blue" : "red",
          },
        ];

  return (
    <section className="match-section trk" aria-labelledby={headId}>
      <h2 id={headId}>Auto preview</h2>
      <p className="secondary">
        Each robot runs a real auto from this event, as RobotTracker saw it on
        match video. Pick a routine and side for any robot, then press Play.
      </p>
      <div className="trk-stage" ref={stage}>
        <Stage
          data={data}
          robots={robots}
          us={us}
          label={`Auto preview for ${label}`}
          t={playback.t}
          marks={marks}
        />
      </div>
      <div className="trk-controls">
        <button
          type="button"
          className="btn primary"
          onClick={playback.playing ? playback.pause : playback.play}
        >
          {playback.playing ? <PauseIcon /> : <PlayIcon />}
          {playback.playing
            ? "Pause"
            : playback.t >= autoSeconds
              ? "Replay"
              : "Play"}
        </button>
        <button type="button" className="btn" onClick={playback.restart}>
          Restart
        </button>
        <input
          type="range"
          className="trk-scrub"
          min={0}
          max={autoSeconds}
          step={0.1}
          value={playback.t}
          aria-label="Time in auto, in seconds"
          onChange={(e) => playback.seek(Number(e.target.value))}
        />
        <output className="trk-clock">{seconds(playback.t)}</output>
      </div>
      <Contacts data={data} issues={issues} ours={ours} missing={missing} />
      {ours !== null && (
        <PlanFinder
          data={data}
          plans={plans}
          inUse={inUse}
          onFind={() =>
            setFound({
              key: planKey,
              data,
              plans: bestPlans(data, match, ours),
            })
          }
          onUse={(plan) => onPicks({ ...picks, ...plan.picks })}
        />
      )}
      <div className="trk-groups">
        {groups.map((g) => (
          <div key={g.alliance} className="trk-group">
            <h3>{g.title}</h3>
            <ul className="plain trk-rows">
              {robots
                .filter((r) => r.alliance === g.alliance)
                .map((r) => (
                  <RobotRow
                    key={r.team}
                    data={data}
                    robot={r}
                    us={us}
                    onChoose={(c) => onPicks({ ...picks, [r.team]: c })}
                  />
                ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="trk-foot">
        {Object.keys(picks).length > 0 && (
          <div className="actions">
            <button type="button" className="btn" onClick={() => onPicks({})}>
              Back to the defaults
            </button>
          </div>
        )}
        <p className="secondary">
          Defaults give each robot its most-run routine from its latest side,
          and partners start in different spots. A choice you make is saved for
          this match and shared with the team.
        </p>
        {delivery}
        <Source data={data} />
      </div>
    </section>
  );
}
