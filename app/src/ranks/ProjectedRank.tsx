import { Link } from "react-router";
import { matchLabel, matchPath } from "../data/matchKey";
import { Section } from "../now/sections";
import { TeamLink } from "../ui/TeamLink";
import { useProjection } from "./ProjectionProvider";
import { biggestStakes, percent, projectionNotes, tieNote } from "./stakes";
import "./ranks.css";

const captainsShown = 10;
const biggestFrom = 0.05;

export function ProjectedRank({ team }: { team: number }) {
  const projection = useProjection();
  const mine = projection?.teams.get(team);
  if (!projection || !mine) return null;
  const biggest = biggestStakes(projection)[0];
  const captains = [...projection.teams]
    .sort(([, a], [, b]) => b.pTop8 - a.pTop8 || a.median - b.median)
    .slice(0, captainsShown);
  const range =
    mine.lo === mine.hi
      ? `rank ${mine.lo} in 8 runs of 10`
      : `ranks ${mine.lo} to ${mine.hi} in 8 runs of 10`;
  return (
    <Section id="projection-h" title="Projected rank">
      <p className="now-label">
        Likely rank {mine.median}
        <span className="now-away">{range}</span>
      </p>
      <p>
        Top 8, so an alliance captain: {percent(mine.pTop8)}. Top 4:{" "}
        {percent(mine.pTop4)}. First: {percent(mine.pTop1)}.
      </p>
      <p>
        Ranking points: {Math.round(mine.rpNow)} now, about{" "}
        {Math.round(mine.meanRp)} expected at the end.
      </p>
      {projection.ours.length > 0 ? (
        <>
          <h3>Our remaining matches</h3>
          <ol className="plain rank-matches">
            {projection.ours.map((m) => (
              <li key={m.key}>
                <div className="later-main">
                  <Link className="later-label" to={matchPath(m.key)}>
                    {matchLabel(m.key)}
                  </Link>
                  {biggest &&
                    m.key === biggest.key &&
                    (biggest.swing ?? 0) >= biggestFrom && (
                      <span className="tag">Biggest stakes</span>
                    )}
                </div>
                <p className="secondary">
                  Win chance {percent(m.pWin)}. Top 8 if we win{" "}
                  {percent(m.top8Win)}, if we lose {percent(m.top8Loss)}.
                </p>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="secondary">No qualification matches are left for us.</p>
      )}
      <details className="rank-more">
        <summary>Likely captains</summary>
        <ol className="plain rank-captains">
          {captains.map(([number, t]) => (
            <li key={number}>
              <TeamLink team={number} />
              <span className="grow secondary">
                Likely rank {t.median}, {t.lo} to {t.hi}
              </span>
              <span className="chance">{percent(t.pTop8)}</span>
            </li>
          ))}
        </ol>
      </details>
      <p className="secondary">
        From {projection.runs.toLocaleString()} simulated runs of the{" "}
        {projection.remaining} remaining qualification matches.{" "}
        {[...projectionNotes(projection), tieNote].join(" ")}
      </p>
    </Section>
  );
}
