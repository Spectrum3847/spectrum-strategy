import { type ReactNode, useMemo } from "react";
import { Link } from "react-router";
import { useCalibration } from "../accuracy/OfficialProvider";
import { lowCaptureCount, scaleNote } from "../accuracy/scale";
import { useCorrectedEntries } from "../corrections/useCorrectedEntries";
import { useCorrectedPit } from "../corrections/useCorrectedRecords";
import { useEventEntries } from "../data/entries";
import { parseMatchKey } from "../data/matchKey";
import { skipFor, skipReasons } from "../data/skips";
import { useFormConfig, usePitEntries } from "../data/useCollections";
import { useSkips } from "../data/useSkips";
import { useTbaEvent } from "../data/useTbaEvent";
import { matchIdOf } from "../match/brief";
import { RobotGlance } from "../match/Glance";
import { Prediction } from "../match/MatchTab";
import { buildRobots } from "../match/robots";
import { useBriefs } from "../match/useBriefs";
import { useEpa, useForecasts } from "../match/useOutside";
import { NoShowPrep } from "../noshow/NoShowViews";
import { useOutbox } from "../outbox/useOutbox";
import { pitTeams } from "../pit/groups";
import { countKinds, pitStatus } from "../pit/status";
import { useTryLater } from "../pit/useTryLater";
import { isOwed, reportFor } from "../robotreport/model";
import { useRobotReports } from "../robotreport/useRobotReports";
import { useScoutData } from "../scout/ScoutData";
import type { ScheduledMatch } from "../scout/schedule";
import { hasGameRules } from "../settings/events";
import { NoRules } from "../ui/NoRules";
import { TeamLink } from "../ui/TeamLink";
import { attentionLines } from "./attention";
import {
  type BriefStatus,
  briefStatus,
  coverage,
  coverageWindow,
  type LastResult,
  lastResult,
} from "./lead";
import { useMyTeam } from "./myTeam";
import { PhaseChart } from "./PhaseChart";
import { phaseSplit } from "./phases";
import { Section } from "./sections";
import "../match/match.css";

const briefText: Record<BriefStatus, string> = {
  ready: "Ready",
  draft: "Draft, not marked ready yet",
  none: "No brief yet",
};

export function NextMatchExtras({
  matchKey,
  red,
  blue,
  eventKey,
  team,
}: {
  matchKey: string;
  red: number[];
  blue: number[];
  eventKey: string;
  team: number;
}) {
  const { config } = useScoutData();
  const entries = useCorrectedEntries(eventKey);
  const pit = useCorrectedPit();
  const pitConfig = useFormConfig("pit");
  const epa = useEpa(eventKey);
  const forecasts = useForecasts(eventKey);
  const briefs = useBriefs();
  const rows = useMemo(
    () =>
      buildRobots({
        config,
        pitConfig,
        matchKey,
        red,
        blue,
        entries: entries.items,
        pit: pit.items,
        nicknames: new Map(),
        epa: epa.data,
      }),
    [
      config,
      pitConfig,
      matchKey,
      red,
      blue,
      entries.items,
      pit.items,
      epa.data,
    ],
  );
  const forecast =
    forecasts.data?.[matchKey] ?? forecasts.data?.[matchKey.toLowerCase()];
  const ours = red.includes(team) ? "red" : blue.includes(team) ? "blue" : null;
  const { scale } = useCalibration();
  const k = scale?.k ?? 1;

  const brief =
    briefs.failed && briefs.items.length === 0
      ? "Briefs could not be read."
      : !briefs.ready
        ? "Reading briefs."
        : briefText[briefStatus(briefs.items, eventKey, matchKey)];

  return (
    <>
      <NoShowPrep matchKey={matchKey} red={red} blue={blue} />
      <h3>All six robots</h3>
      {entries.failed && (
        <p className="notice-soft" role="status">
          Could not read the latest scout entries. The numbers may be
          incomplete.
        </p>
      )}
      <RobotGlance rows={rows} us={team} ours={ours} matchKey={matchKey} />
      {hasGameRules(eventKey) ? (
        <>
          {ours !== null && (
            <PhaseChart
              ours={phaseSplit(
                rows.filter((r) => r.side === ours),
                k,
              )}
              theirs={phaseSplit(
                rows.filter((r) => r.side !== ours),
                k,
              )}
              name={matchKey}
              note={scaleNote(scale)}
            />
          )}
          <h3>Predicted score</h3>
          <Prediction
            rows={rows}
            epa={epa}
            forecast={forecast ?? null}
            forecasts={forecasts}
            scale={scale}
          />
        </>
      ) : (
        <NoRules eventKey={eventKey} hidden="predictions are" />
      )}
      <h3>Brief</h3>
      <p>{brief}</p>
    </>
  );
}

export function LastMatch({
  result,
  link,
}: {
  result: LastResult;
  link: boolean;
}) {
  const verb = { won: "Won", lost: "Lost", tied: "Tied" }[result.outcome];
  return (
    <Section id="last-h" title="Our last match">
      <p className="now-label">
        {link ? (
          <Link className="later-label" to={`/matches/${result.match.key}`}>
            {result.label}
          </Link>
        ) : (
          result.label
        )}
        <span className="now-away">
          {verb} {result.ours} to {result.theirs}
        </span>
      </p>
      <p className="secondary">
        We played{" "}
        <span className="tag" data-alliance={result.alliance.toLowerCase()}>
          {result.alliance}
        </span>
      </p>
    </Section>
  );
}

export function Coverage({
  schedule,
  eventKey,
}: {
  schedule: ScheduledMatch[];
  eventKey: string;
}) {
  const entries = useEventEntries(eventKey);
  const skips = useSkips(eventKey);
  const result = useMemo(
    () => coverage(schedule, entries.items),
    [schedule, entries.items],
  );
  const unknown = entries.failed && entries.items.length === 0;

  let body: ReactNode;
  if (unknown) {
    body = <p>Could not read the scout entries, so coverage is unknown.</p>;
  } else if (!entries.ready) {
    body = <p className="secondary">Reading scout entries.</p>;
  } else if (result.through === null) {
    body = (
      <p className="secondary">
        No qualification match has been played yet, so there is nothing to
        check.
      </p>
    );
  } else if (result.gaps.length === 0) {
    body = (
      <p>
        Every robot in Q{result.from} to Q{result.through} has a scout entry.
      </p>
    );
  } else {
    body = (
      <>
        <p>
          {result.robots} {result.robots === 1 ? "robot has" : "robots have"} no
          scout entry in the last {coverageWindow} played qualification matches
          (Q{result.from} to Q{result.through}).
        </p>
        <ul className="plain gaps">
          {result.gaps.map((g) => {
            const reasons = new Map(
              g.teams.flatMap((team) => {
                const red = g.match.red.indexOf(team);
                const station =
                  red >= 0
                    ? `R${red + 1}`
                    : `B${g.match.blue.indexOf(team) + 1}`;
                const skip = skipFor(skips.items, g.match, station);
                return skip ? [[team, skipReasons[skip.reason]] as const] : [];
              }),
            );
            const missing = g.teams.filter((t) => !reasons.has(t));
            return (
              <li key={g.match.key}>
                <Link className="later-label" to={`/matches/${g.match.key}`}>
                  {g.label}
                </Link>
                {missing.length > 0 && (
                  <span className="secondary">not scouted</span>
                )}
                {missing.map((t) => (
                  <TeamLink key={t} team={t} />
                ))}
                {[...reasons].map(([t, reason]) => (
                  <span key={t}>
                    <TeamLink team={t} />{" "}
                    <span className="secondary">skipped: {reason}</span>
                  </span>
                ))}
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  return (
    <Section id="coverage-h" title="Scouting coverage">
      {entries.failed && !unknown && (
        <p className="notice-soft" role="status">
          Could not read the latest scout entries. This may be incomplete.
        </p>
      )}
      {body}
    </Section>
  );
}

export function NeedsAttention({
  schedule,
  eventKey,
}: {
  schedule: ScheduledMatch[];
  eventKey: string;
}) {
  const entries = useEventEntries(eventKey);
  const outbox = useOutbox();
  const pit = usePitEntries();
  const tba = useTbaEvent();
  const later = useTryLater(eventKey);
  const ours = useMyTeam();
  const result = useMemo(
    () => coverage(schedule, entries.items),
    [schedule, entries.items],
  );
  const numbers = useMemo(
    () =>
      pitTeams(
        tba.teams.map((t) => t.number),
        ours,
      ),
    [tba.teams, ours],
  );
  const counts = useMemo(
    () =>
      countKinds(
        numbers.map((n) => pitStatus(n, pit.items, eventKey, later.away)),
      ),
    [numbers, pit.items, eventKey, later.away],
  );
  const { official, captures } = useCalibration();
  const reports = useRobotReports();
  const last =
    ours === null
      ? null
      : lastResult(
          schedule.filter((m) => parseMatchKey(m.key)?.level === "qm"),
          ours,
        );
  const lastReport =
    last === null
      ? null
      : reportFor(reports.items, eventKey, matchIdOf(eventKey, last.match.key));
  const owed = last !== null && reports.ready && isOwed(lastReport);
  const mine = outbox.filter((i) => i.path.startsWith("scoutEntries/"));
  const entriesKnown =
    entries.ready && !(entries.failed && entries.items.length === 0);
  const pitKnown = pit.ready && numbers.length > 0;
  const lines = attentionLines({
    unsent: mine.filter(
      (i) => i.status === "on-device" || i.status === "sending",
    ).length,
    refused: mine.filter((i) => i.status === "refused").length,
    gaps: entriesKnown
      ? { robots: result.robots, matches: result.gaps.map((g) => g.label) }
      : null,
    lowCapture: lowCaptureCount(captures, official),
    pit: pitKnown ? counts : null,
    report:
      owed && last
        ? { label: last.label, key: last.match.key, filed: lastReport !== null }
        : null,
  });

  return (
    <Section id="attention-h" title="Needs attention">
      {entries.failed && (
        <p className="notice-soft" role="status">
          Could not read the scout entries, so unscouted robots may be missing
          here.
        </p>
      )}
      {pit.failed && (
        <p className="notice-soft" role="status">
          Could not read the pit entries, so pit progress may be missing here.
        </p>
      )}
      {lines.length === 0 ? (
        <p>Nothing needs attention.</p>
      ) : (
        <ul className="plain attention">
          {lines.map((l) => (
            <li key={l.id} className="attention-item">
              <span className="attention-text">{l.text}</span>
              {l.here ? (
                <a className="btn" href={l.to}>
                  {l.label}
                </a>
              ) : (
                <Link className="btn" to={l.to}>
                  {l.label}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
