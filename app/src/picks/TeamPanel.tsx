import { Link } from "react-router";
import type { EventEntry } from "../data/parse";
import type { EventMatch } from "../data/tbaEvent";
import { followedOf, partnerRecord } from "../debrief/model";
import { useDebriefs } from "../debrief/useDebriefs";
import { PhotoGallery } from "../photos/PhotoGallery";
import { useProjection } from "../ranks/ProjectionProvider";
import { percent } from "../ranks/stakes";
import { formatStat } from "../team/format";
import { Lines, MatchesSection } from "../team/Sections";
import { useMatchVideos } from "../video/matchVideos";
import "../team/team.css";
import type { TeamFacts } from "./facts";
import { describe as describeIncidents } from "./incidents";
import { defenderShare } from "./insights";

export interface PanelData {
  eventKey: string;
  matches: EventMatch[];
  entries: EventEntry[];
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="pick-fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

const yesNo = (v: boolean | null | undefined) =>
  v === null || v === undefined ? "Not answered" : v ? "Yes" : "No";

export function TeamPanel({
  team,
  nickname,
  facts,
  where,
  data,
  titled = true,
  onBack,
  onRemove,
  onPlay,
}: {
  team: number;
  nickname: string;
  facts: TeamFacts;
  where: string | null;
  data: PanelData;
  titled?: boolean;
  onBack?: (() => void) | undefined;
  onRemove?: (() => void) | undefined;
  onPlay?: (() => void) | undefined;
}) {
  const videos = useMatchVideos(data.eventKey);
  const captain = useProjection()?.teams.get(team)?.pTop8;
  const record = partnerRecord(useDebriefs().items, data.eventKey, team);
  const followed = followedOf(record);
  const scouted = new Set(
    data.entries.flatMap((e) =>
      e.teamNumber === team && e.tbaMatchKey
        ? [e.tbaMatchKey.toLowerCase()]
        : [],
    ),
  );
  const summary = facts.summary;
  const trend = summary?.trend ? [summary.trend.line] : [];
  const said =
    trend.length +
    (summary?.strengths.length ?? 0) +
    (summary?.concerns.length ?? 0) +
    (summary?.roles.length ?? 0);
  const climbs = facts.l3 && facts.l3.attempts > 0 ? facts.l3 : null;
  const inc = facts.incidents;
  return (
    <div className="pick-team">
      <div className="pick-team-head">
        {titled ? (
          <h2>
            Team {team}
            {nickname !== "" && <span className="secondary"> {nickname}</span>}
          </h2>
        ) : (
          nickname !== "" && <p className="secondary">{nickname}</p>
        )}
        <div className="actions">
          {onBack && (
            <button type="button" className="btn" onClick={onBack}>
              Back
            </button>
          )}
          {onRemove && (
            <button type="button" className="btn" onClick={onRemove}>
              Remove from list
            </button>
          )}
          <Link className="btn" to={`/teams/${team}`}>
            Team page
          </Link>
        </div>
      </div>
      <p className="secondary">{where ?? "Not on the list"}</p>

      <dl className="pick-fact-list">
        <Fact
          label="Score"
          value={
            facts.typical === null
              ? "Not scouted"
              : `${formatStat(facts.typical)}${facts.se !== null ? ` ±${formatStat(facts.se)}` : ""} (n=${facts.n})`
          }
        />
        {facts.autoIqm != null && (
          <Fact label="Auto" value={formatStat(facts.autoIqm)} />
        )}
        {facts.rank !== null && (
          <Fact label="Rank" value={String(facts.rank)} />
        )}
        {facts.epa !== null && facts.epa > 0 && (
          <Fact label="EPA" value={formatStat(facts.epa)} />
        )}
        <Fact
          label="High climb"
          value={
            climbs
              ? `${climbs.successes} of ${climbs.attempts} attempts`
              : "None tried"
          }
        />
        <Fact
          label="Red and yellow cards"
          value={
            inc && inc.red.length + inc.yellow.length + inc.unknown.length > 0
              ? describeIncidents({ ...inc, died: [] })
              : "None"
          }
        />
        <Fact
          label="Died or disconnected"
          value={inc && inc.died.length > 0 ? inc.died.join(", ") : "None"}
        />
        {captain !== undefined && (
          <Fact label="Captain chance" value={percent(captain)} />
        )}
        {followed > 0 && (
          <Fact
            label="Followed our plan"
            value={`${record.yes} of ${followed}${record.partly > 0 ? ` (${record.partly} partly)` : ""}`}
          />
        )}
        <Fact label="Drivetrain" value={facts.drivetrain || "No pit entry"} />
        <Fact label="Fits under the trench" value={yesNo(facts.trench)} />
        {(facts.defenseShare ?? 0) >= defenderShare && (
          <Fact
            label="Plays defense"
            value={`${Math.round((facts.defenseShare ?? 0) * 100)}% of matches`}
          />
        )}
      </dl>

      <section className="pick-team-block" aria-label="What scouts said">
        <h3>What scouts said</h3>
        {summary && said > 0 ? (
          <>
            <Lines title="Trend" lines={trend} />
            <Lines title="Strengths" lines={summary.strengths} />
            <Lines title="Concerns" lines={summary.concerns} />
            <Lines title="Roles" lines={summary.roles} />
          </>
        ) : (
          <p className="secondary">Not enough scouted matches for a summary.</p>
        )}
      </section>

      <PhotoGallery photos={facts.photos} team={team} />
      <MatchesSection
        team={team}
        eventKey={data.eventKey}
        matches={data.matches}
        scouted={scouted}
        videos={videos}
        onPlay={onPlay}
      />
    </div>
  );
}
