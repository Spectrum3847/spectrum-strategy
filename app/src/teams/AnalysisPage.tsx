import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useMyTeam } from "../now/myTeam";
import { allFields } from "../scout/config";
import { hasGameRules } from "../settings/events";
import { formatStat } from "../team/format";
import { entryMatchKey, groupByMatch, mean, outcomes } from "../team/stats";
import { ChartMotion } from "../ui/ChartMotion";
import { NoRules } from "../ui/NoRules";
import { TeamLink } from "../ui/TeamLink";
import { DataNotices } from "./parts";
import type { TeamRow } from "./rows";
import { useTeamData } from "./useTeamData";
import "./analysis.css";

export function quantile(sorted: number[], p: number): number {
  const i = (sorted.length - 1) * p;
  const low = Math.floor(i);
  return (
    (sorted[low] ?? 0) +
    ((sorted[Math.ceil(i)] ?? 0) - (sorted[low] ?? 0)) * (i - low)
  );
}

function Scatter({
  rows,
  x,
  y,
  label,
  named,
}: {
  rows: TeamRow[];
  x: (r: TeamRow) => number;
  y: (r: TeamRow) => number;
  label: string;
  named: Set<number>;
}) {
  const xmax = Math.max(1, ...rows.map(x));
  const ymax = Math.max(1, ...rows.map(y));
  return (
    <svg className="analysis-scatter" role="img" aria-label={label}>
      <svg
        x="8"
        y="16"
        width="92%"
        height="88%"
        overflow="visible"
        aria-hidden="true"
      >
        <line x1="0" x2="100%" y1="100%" y2="100%" stroke="currentColor" />
        <line x1="0" x2="0" y1="0" y2="100%" stroke="currentColor" />
        {rows.map((r) => {
          const right = x(r) / xmax;
          const cx = `${right * 100}%`;
          const cy = `${100 - (y(r) / ymax) * 100}%`;
          return (
            <g key={r.team} className="cm-fade">
              <circle cx={cx} cy={cy} r="4" fill="var(--accent)">
                <title>
                  {r.team}: {formatStat(x(r))}, {formatStat(y(r))}
                </title>
              </circle>
              {named.has(r.team) && (
                <text
                  x={cx}
                  y={cy}
                  dx={right > 0.75 ? -6 : 6}
                  dy="-4"
                  textAnchor={right > 0.75 ? "end" : "start"}
                  fill="currentColor"
                >
                  {r.team}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </svg>
  );
}

export const chartNames = (ranked: { team: number }[], us: number | null) =>
  new Set([...ranked.slice(0, 5).map((r) => r.team), ...(us ? [us] : [])]);

export function Analysis() {
  const data = useTeamData();
  const us = useMyTeam();
  const [count, setCount] = useState(24);
  const rows = data.rows.filter((r) => r.iqm.total !== null);
  const ranked = [...rows].sort(
    (a, b) => (b.iqm.total ?? 0) - (a.iqm.total ?? 0) || a.team - b.team,
  );
  const named = chartNames(ranked, us);
  const climbers = useMemo(() => {
    const fields = allFields(data.config).filter((f) =>
      ["eLow", "eMiddle", "eHigh"].includes(f.code),
    );
    return data.rows
      .map((r) => {
        const inputs = data.entries.items
          .filter((e) => e.teamNumber === r.team)
          .map((e) => ({
            id: e.id,
            matchKey: entryMatchKey(e),
            fieldValues: e.fieldValues,
          }));
        const groups = groupByMatch(inputs);
        const byField = fields.map((f) => ({
          code: f.code,
          results: outcomes(f, groups) ?? [],
        }));
        let attempts = 0;
        let made = 0;
        let high = 0;
        for (const group of groups) {
          const results = byField.map((f) => ({
            code: f.code,
            outcome: f.results.find((o) => o.key === group.key)?.outcome,
          }));
          if (
            results.some(
              (v) => v.outcome === "positive" || v.outcome === "failed",
            )
          )
            attempts++;
          if (results.some((v) => v.outcome === "positive")) made++;
          if (
            results.some((v) => v.code === "eHigh" && v.outcome === "positive")
          )
            high++;
        }
        return { team: r.team, attempts, made, high };
      })
      .filter((r) => r.attempts >= 3)
      .sort(
        (a, b) =>
          b.high / b.attempts - a.high / a.attempts ||
          b.made / b.attempts - a.made / a.attempts ||
          a.team - b.team,
      );
  }, [data.config, data.entries.items, data.rows]);
  const movers = rows
    .filter((r) => r.series.length >= 5)
    .map((r) => ({
      team: r.team,
      before: mean(r.series.slice(0, -3).map((p) => p.value)),
      recent: mean(r.series.slice(-3).map((p) => p.value)),
    }))
    .sort(
      (a, b) => b.recent - b.before - (a.recent - a.before) || a.team - b.team,
    );
  return (
    <div className="teams analysis">
      <header className="teams-head">
        <h1>Event analysis</h1>
        <Link className="link-btn" to="/teams">
          Back to teams
        </Link>
      </header>
      <DataNotices data={data} />
      {rows.length < 3 ? (
        <p>Analysis needs scouting data for at least 3 teams.</p>
      ) : (
        <>
          <section>
            <h2>Auto vs teleop</h2>
            <p className="secondary">
              Scouted IQM points. Auto is horizontal, teleop vertical.
            </p>
            <ChartMotion name="scatter:auto-teleop">
              <Scatter
                rows={rows}
                x={(r) => r.iqm.auto ?? 0}
                y={(r) => r.iqm.teleop ?? 0}
                label="Auto versus teleop IQM points"
                named={named}
              />
            </ChartMotion>
          </section>
          <section>
            <h2>Scoring vs consistency</h2>
            <p className="secondary">
              Mean points horizontally, standard deviation vertically. At least
              3 matches.
            </p>
            <ChartMotion name="scatter:consistency">
              <Scatter
                rows={rows.filter((r) => r.sd !== null)}
                x={(r) => mean(r.series.map((p) => p.value))}
                y={(r) => r.sd ?? 0}
                label="Mean points versus standard deviation"
                named={named}
              />
            </ChartMotion>
          </section>
          <section>
            <h2>Match score spread</h2>
            <label>
              Teams shown{" "}
              <select
                className="input"
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
              >
                {[16, 24, 32].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <ChartMotion name={`spread:${count}`}>
              <ul className="plain analysis-rows">
                {ranked.slice(0, count).map((r) => {
                  const values = r.series
                    .map((p) => p.value)
                    .sort((a, b) => a - b);
                  const max = Math.max(
                    1,
                    ...ranked.flatMap((team) =>
                      team.series.map((p) => p.value),
                    ),
                  );
                  return (
                    <li key={r.team}>
                      <TeamLink team={r.team} />
                      <svg
                        viewBox="0 0 300 28"
                        role="img"
                        aria-label={`Team ${r.team} match scores: ${values.map(formatStat).join(", ")}`}
                      >
                        <g className="cm-growx">
                          <line
                            x1={((values[0] ?? 0) / max) * 290}
                            x2={((values[values.length - 1] ?? 0) / max) * 290}
                            y1="14"
                            y2="14"
                            stroke="currentColor"
                          />
                          <rect
                            x={(quantile(values, 0.25) / max) * 290}
                            y="8"
                            width={Math.max(
                              1,
                              ((quantile(values, 0.75) -
                                quantile(values, 0.25)) /
                                max) *
                                290,
                            )}
                            height="12"
                            fill="var(--surface-2)"
                            stroke="currentColor"
                          />
                          <line
                            x1={(quantile(values, 0.5) / max) * 290}
                            x2={(quantile(values, 0.5) / max) * 290}
                            y1="8"
                            y2="20"
                            stroke="currentColor"
                          />
                        </g>
                        <g className="cm-fade">
                          {r.series.map((point) => (
                            <circle
                              key={point.key}
                              cx={(point.value / max) * 290}
                              cy="14"
                              r="3"
                              fill="var(--accent)"
                            />
                          ))}
                        </g>
                      </svg>
                      <span>
                        {formatStat(values[0] ?? 0)} /{" "}
                        {formatStat(quantile(values, 0.5))} /{" "}
                        {formatStat(values[values.length - 1] ?? 0)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </ChartMotion>
            <p className="secondary">
              Worst / median / best points. Each dot is one match.
            </p>
          </section>
          <section>
            <h2>IQM auto + teleop</h2>
            <ChartMotion name="iqm-bars">
              <ul className="plain analysis-rows">
                {[...rows]
                  .sort(
                    (a, b) =>
                      (b.iqm.auto ?? 0) +
                        (b.iqm.teleop ?? 0) -
                        (a.iqm.auto ?? 0) -
                        (a.iqm.teleop ?? 0) || a.team - b.team,
                  )
                  .map((r) => {
                    const max = Math.max(
                      1,
                      ...rows.map(
                        (v) => (v.iqm.auto ?? 0) + (v.iqm.teleop ?? 0),
                      ),
                    );
                    return (
                      <li key={r.team} data-us={r.team === us || undefined}>
                        <TeamLink team={r.team} />
                        <svg
                          viewBox="0 0 300 20"
                          role="img"
                          aria-label={`Auto ${formatStat(r.iqm.auto ?? 0)}, teleop ${formatStat(r.iqm.teleop ?? 0)} points`}
                        >
                          <g className="cm-growx">
                            <rect
                              width={((r.iqm.auto ?? 0) / max) * 290}
                              height="20"
                              fill="var(--phase-auto)"
                            />
                            <rect
                              x={((r.iqm.auto ?? 0) / max) * 290}
                              width={((r.iqm.teleop ?? 0) / max) * 290}
                              height="20"
                              fill="var(--phase-teleop)"
                            />
                          </g>
                        </svg>
                        <span>
                          {formatStat((r.iqm.auto ?? 0) + (r.iqm.teleop ?? 0))}{" "}
                          pts
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </ChartMotion>
          </section>
          <section>
            <h2>Biggest movers</h2>
            <p className="secondary">
              Mean scouted total points: earlier matches compared with the last
              3. At least 5 matches.
            </p>
            <ul>
              {movers.map((m) => (
                <li key={m.team}>
                  <TeamLink team={m.team} />: {formatStat(m.before)} to{" "}
                  {formatStat(m.recent)} pts (
                  {m.recent - m.before > 0 ? "+" : ""}
                  {formatStat(m.recent - m.before)} pts)
                </li>
              ))}
            </ul>
            {movers.length === 0 && <p>Not enough matches yet.</p>}
          </section>
          <section>
            <h2>Most reliable climbers</h2>
            {!hasGameRules(data.eventKey) ? (
              <NoRules eventKey={data.eventKey} hidden="climber analysis is" />
            ) : (
              <>
                <p className="secondary">
                  At least 3 attempts, sorted by L3 success rate.
                </p>
                <ul>
                  {climbers.map((c) => (
                    <li key={c.team}>
                      <TeamLink team={c.team} />: {c.high} L3 and {c.made} total
                      successes in {c.attempts} attempts
                    </li>
                  ))}
                </ul>
                {climbers.length === 0 && <p>Not enough climb attempts yet.</p>}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
