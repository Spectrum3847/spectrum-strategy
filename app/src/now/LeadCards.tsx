import { useMemo } from "react";
import { Link } from "react-router";
import { useCorrectedEntries } from "../corrections/useCorrectedEntries";
import { useCorrectedPit } from "../corrections/useCorrectedRecords";
import { matchLabel } from "../data/matchKey";
import { useFormConfig } from "../data/useCollections";
import { useTbaEvent } from "../data/useTbaEvent";
import { Reading } from "../match/Glance";
import { buildRobots } from "../match/robots";
import { useEpa } from "../match/useOutside";
import { useScoutData } from "../scout/ScoutData";
import { formatStat } from "../team/format";
import type { PhaseMatch } from "../team/stats";
import { Sparkline } from "../teams/parts";
import { buildRows } from "../teams/rows";
import { rowDelay } from "../ui/chartMotion";
import { TeamLink } from "../ui/TeamLink";
import { useChartMotion, useRowMotion } from "../ui/useChartMotion";
import { ourSoFar, points, topScouted } from "./ourTeam";
import { PhaseLegend } from "./PhaseChart";
import { phases } from "./phases";
import { Section } from "./sections";
import "../team/team.css";

const slot = 40;
const height = 150;
const top = 22;
const bottom = 26;

function MatchBars({ bars, team }: { bars: PhaseMatch[]; team: number }) {
  const motion = useChartMotion(`sofar:${team}`);
  const width = bars.length * slot;
  const max = Math.max(...bars.map((b) => b.total), 1);
  const plot = height - top - bottom;
  const description = bars
    .map(
      (b) =>
        `${matchLabel(b.key)} ${formatStat(b.total)} (auto ${formatStat(b.auto)}, teleop ${formatStat(b.teleop)}, endgame ${formatStat(b.endgame)})`,
    )
    .join(", ");
  return (
    <div className="team-scroll">
      <svg
        {...motion}
        className="team-chart"
        viewBox={`0 0 ${width} ${height}`}
        style={{
          width: "100%",
          minWidth: bars.length * 30,
          maxWidth: bars.length * 48,
        }}
        role="img"
        aria-label={`Points per match: ${description}`}
      >
        <line
          x1={0}
          x2={width}
          y1={height - bottom}
          y2={height - bottom}
          className="team-chart-base"
        />
        {bars.map((b, i) => {
          const x = i * slot + slot / 2;
          let floor = height - bottom;
          return (
            <g key={b.key}>
              {[
                { value: b.auto, color: phases[0].color },
                { value: b.teleop, color: phases[1].color },
                { value: b.endgame, color: phases[2].color },
              ].map((part, p) => {
                const h = (part.value / max) * plot;
                floor -= h;
                return h > 0 ? (
                  <rect
                    key={phases[p]?.key}
                    x={x - 11}
                    y={floor}
                    width={22}
                    height={h}
                    fill={part.color}
                    className="sofar-seg cm-grow"
                  />
                ) : null;
              })}
              <text
                x={x}
                y={floor - 5}
                textAnchor="middle"
                className="team-chart-value cm-fade"
              >
                {formatStat(b.total)}
              </text>
              <text
                x={x}
                y={height - 8}
                textAnchor="middle"
                className="team-chart-label"
              >
                {matchLabel(b.key)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function OurTeamSoFar({
  eventKey,
  team,
}: {
  eventKey: string;
  team: number;
}) {
  const { config } = useScoutData();
  const entries = useCorrectedEntries(eventKey);
  const pit = useCorrectedPit();
  const pitConfig = useFormConfig("pit");
  const epa = useEpa(eventKey);
  const so = useMemo(
    () => ourSoFar(config, entries.items, team),
    [config, entries.items, team],
  );
  const row = useMemo(
    () =>
      buildRobots({
        config,
        pitConfig,
        matchKey: "",
        red: [team],
        blue: [],
        entries: entries.items,
        pit: pit.items,
        nicknames: new Map(),
        epa: epa.data,
      })[0] ?? null,
    [config, pitConfig, team, entries.items, pit.items, epa.data],
  );
  const figures: [string, string][] = [
    ["Typical points", points(so.typical)],
    ["Best match", points(so.best)],
    ["Matches scouted", String(so.matches)],
    [
      "Without a breakdown",
      so.reliability ? `${so.reliability.ok}/${so.reliability.of}` : "--",
    ],
    ["EPA", points(row?.epa ?? null)],
  ];
  return (
    <Section id="sofar-h" title={`Team ${team} so far`}>
      {entries.failed && (
        <p className="notice-soft" role="status">
          Could not read the latest scout entries. These figures may be
          incomplete.
        </p>
      )}
      {so.matches === 0 ? (
        <p className="secondary">No match of ours has been scouted yet.</p>
      ) : (
        <>
          <dl className="figures">
            {figures.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {so.bars.length > 0 && (
            <>
              <h3>Points per match</h3>
              <MatchBars bars={so.bars} team={team} />
              <PhaseLegend last="Endgame" />
            </>
          )}
          {row && (
            <>
              <h3>What scouts said</h3>
              <Reading row={row} />
            </>
          )}
        </>
      )}
      <div className="actions">
        <Link className="btn" to={`/teams/${team}`}>
          Team page
        </Link>
      </div>
    </Section>
  );
}

export function EventSnapshot({ eventKey }: { eventKey: string }) {
  const { config } = useScoutData();
  const tba = useTbaEvent();
  const entries = useCorrectedEntries(eventKey);
  const epa = useEpa(eventKey);
  const rows = useMemo(
    () =>
      topScouted(
        buildRows({
          config,
          teams: tba.teams,
          rankings: tba.rankings,
          entries: entries.items,
          epa: epa.data,
        }),
      ),
    [config, tba.teams, tba.rankings, entries.items, epa.data],
  );
  const motion = useRowMotion(`rows:snapshot:${eventKey}`);
  return (
    <Section id="snapshot-h" title="Event snapshot">
      {rows.length === 0 ? (
        <p className="secondary">No team has been scouted yet.</p>
      ) : (
        <>
          <p className="secondary">
            The five teams with the most typical points from our scouting.
          </p>
          <ol className="plain snapshot" {...motion}>
            {rows.map((r, i) => (
              <li key={r.team} className="cm-row" style={rowDelay(i)}>
                <span className="snapshot-place">{i + 1}</span>
                <TeamLink team={r.team} />
                <span className="secondary snapshot-name">{r.nickname}</span>
                <Sparkline
                  series={r.series}
                  name={`snapshot:${eventKey}:${r.team}`}
                />
                <strong className="snapshot-points">{points(r.total)}</strong>
              </li>
            ))}
          </ol>
        </>
      )}
      <div className="actions">
        <Link className="btn" to="/teams">
          All teams
        </Link>
      </div>
    </Section>
  );
}
