import { useState } from "react";
import type { NoShow } from "../data/noShows";
import { MatchWorth } from "../ranks/MatchWorth";
import type { ScoutConfig } from "../scout/config";
import type { TeamComment } from "../team/format";
import { chanceText } from "../team/format";
import { Lines } from "../team/Sections";
import type { TraitRating } from "../trex/ratings";
import { TeamLink } from "../ui/TeamLink";
import type { Brief } from "./brief";
import { CommentsSheet } from "./CommentsSheet";
import {
  biggestThreat,
  expectedLine,
  matchInfoRows,
  summaryLines,
} from "./glance";
import type { Forecast } from "./outside";
import { PlanBCard } from "./PlanBCard";
import type { PlanB } from "./planB";
import { type Plan, type Resolved, resolve } from "./recommend";
import type { RobotRow, Side } from "./robots";

const sideName: Record<Side, string> = { red: "Red", blue: "Blue" };

export function CoachBrief({
  label,
  matchKey,
  rows,
  brief,
  config,
  plans,
  planB,
  notes,
  ours,
  forecast,
  ratings,
  noShows = [],
}: {
  label: string;
  matchKey: string;
  rows: RobotRow[];
  brief: Brief;
  config: ScoutConfig;
  plans: Map<number, Plan>;
  planB: PlanB;
  notes: Map<number, TeamComment[]>;
  ours: Side;
  forecast: Forecast | null;
  ratings: Map<number, TraitRating[]>;
  noShows?: readonly NoShow[] | undefined;
}) {
  return (
    <div className="coach">
      <section className="coach-head" aria-labelledby="coach-h">
        <div className="coach-title">
          <h2 id="coach-h">Match brief</h2>
          <span className="coach-ready" data-ready={brief.ready}>
            {brief.ready ? "Ready" : "Draft"}
          </span>
        </div>
        <p>
          {label}. We are{" "}
          <span className="tag" data-alliance={ours}>
            {sideName[ours]}
          </span>
        </p>
        {forecast && <ForecastLine forecast={forecast} ours={ours} />}
        {!brief.ready && (
          <p className="coach-muted">
            Draft: the strategy lead has not marked this ready.
          </p>
        )}
        {brief.authorDisplayName !== "" && (
          <p className="secondary">Written by {brief.authorDisplayName}</p>
        )}
        <div className="actions coach-actions">
          <button type="button" className="btn" onClick={() => window.print()}>
            Print
          </button>
        </div>
      </section>
      <MatchWorth matchKey={matchKey} variant="coach" />
      <PlanBCard plan={planB} variant="coach" />
      <div className="coach-panels">
        <Panel
          side="red"
          heading={ours === "red" ? "Our alliance" : "Opponents"}
          rows={rows}
          brief={brief}
          config={config}
          plans={plans}
          notes={notes}
          ratings={ratings}
          noShows={noShows}
          threat={ours !== "red"}
        />
        <Panel
          side="blue"
          heading={ours === "blue" ? "Our alliance" : "Opponents"}
          rows={rows}
          brief={brief}
          config={config}
          plans={plans}
          notes={notes}
          ratings={ratings}
          noShows={noShows}
          threat={ours !== "blue"}
        />
      </div>
    </div>
  );
}

function ForecastLine({ forecast, ours }: { forecast: Forecast; ours: Side }) {
  const mine = ours === "red" ? forecast.redScore : forecast.blueScore;
  const theirs = ours === "red" ? forecast.blueScore : forecast.redScore;
  const win = ours === "red" ? forecast.redWin : 1 - forecast.redWin;
  return (
    <p>
      The Blue Alliance forecast: we score {Math.round(mine)}, they score{" "}
      {Math.round(theirs)}, our win chance {chanceText(win)}
    </p>
  );
}

function Threat({ rows }: { rows: RobotRow[] }) {
  const top = biggestThreat(rows);
  if (top === null) return null;
  return (
    <p>
      <span className="coach-strong">Biggest threat:</span> {top.team},{" "}
      {top.source === "EPA"
        ? `EPA ${Math.round(top.points)}`
        : `about ${Math.round(top.points)} points (scouted)`}
    </p>
  );
}

function Panel({
  side,
  heading,
  rows,
  brief,
  config,
  plans,
  notes,
  ratings,
  noShows,
  threat,
}: {
  side: Side;
  heading: string;
  rows: RobotRow[];
  brief: Brief;
  config: ScoutConfig;
  plans: Map<number, Plan>;
  notes: Map<number, TeamComment[]>;
  ratings: Map<number, TraitRating[]>;
  noShows: readonly NoShow[];
  threat: boolean;
}) {
  const robots = rows.filter((r) => r.side === side);
  return (
    <section className="coach-panel" data-side={side}>
      <div className="coach-title">
        <h3>{heading}</h3>
        <span className="tag" data-alliance={side}>
          {sideName[side]}
        </span>
      </div>
      {threat && <Threat rows={robots} />}
      {robots.map((r) => (
        <Robot
          key={r.team}
          row={r}
          brief={brief}
          config={config}
          plan={plans.get(r.team) ?? null}
          notes={notes.get(r.team) ?? []}
          ratings={ratings.get(r.team) ?? []}
          noShows={noShows.filter((n) => n.team === r.team)}
        />
      ))}
    </section>
  );
}

function Mark({ done }: { done: Resolved }) {
  return done.changed ? null : (
    <span className="coach-muted"> (recommended)</span>
  );
}

function Robot({
  row,
  brief,
  config,
  plan,
  notes,
  ratings,
  noShows,
}: {
  row: RobotRow;
  brief: Brief;
  config: ScoutConfig;
  plan: Plan | null;
  notes: TeamComment[];
  ratings: TraitRating[];
  noShows: readonly NoShow[];
}) {
  const [open, setOpen] = useState(false);
  const roles = brief.robotRoles[row.team] ?? {};
  const job = plan ? resolve(config, "job", plan.job, roles) : null;
  const start = plan?.start
    ? resolve(config, "start", plan.start, roles)
    : null;
  const climb = plan?.climb
    ? resolve(config, "climb", plan.climb, roles)
    : null;
  const picks = [
    { label: "Job", done: job },
    { label: "Start", done: start },
    { label: "Climb", done: climb },
  ];
  const reading = summaryLines(row);
  const note = notes.find((n) => n.source === "Team note");
  return (
    <div className="coach-robot">
      <p className="coach-robot-name">
        <TeamLink team={row.team} />
        {row.nickname !== "" && <span>{row.nickname}</span>}
      </p>
      <ul className="coach-plan" aria-label="Plan">
        {picks.map(({ label, done }) =>
          done ? (
            <li key={label} className="coach-strong">
              {label}: {done.value}
              <Mark done={done} />
            </li>
          ) : null,
        )}
      </ul>
      {climb && (
        <p className="coach-strong coach-climb">
          Climb?{" "}
          {climb.changed
            ? `You chose ${climb.value}. Data says ${climb.recommended.value}: ${climb.recommended.why}`
            : climb.recommended.why}
        </p>
      )}
      <p className="coach-muted">{expectedLine(row)}</p>
      <dl className="coach-info">
        {matchInfoRows(row, ratings, noShows).map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {note && (
        <p>
          <span className="coach-strong">Strategy note:</span> {note.text}
        </p>
      )}
      <div className="coach-scouts">
        <p className="coach-strong">What scouts said</p>
        {reading.length === 0 ? (
          <p className="coach-muted">Not enough scouted matches yet.</p>
        ) : (
          <Lines title="" lines={reading} />
        )}
        <button
          type="button"
          className="btn"
          disabled={notes.length === 0}
          onClick={() => setOpen(true)}
        >
          All scout comments ({notes.length})
        </button>
      </div>
      {open && (
        <CommentsSheet
          title={`${row.team}: all scout comments`}
          notes={notes}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
