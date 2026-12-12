import { type ReactNode, useMemo, useState } from "react";
import { Link } from "react-router";
import { useCalibration } from "../accuracy/OfficialProvider";
import { usePredictionCheck } from "../accuracy/usePredictionCheck";
import { useAuth } from "../auth/AuthProvider";
import { isLead } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { useCorrectedEntries } from "../corrections/useCorrectedEntries";
import { matchPath } from "../data/matchKey";
import { useTbaEvent } from "../data/useTbaEvent";
import { ModeTabs } from "../forms/ModeTabs";
import { useMyTeam } from "../now/myTeam";
import { useOutbox } from "../outbox/useOutbox";
import { useEventKind } from "../picks/eventType";
import { effectiveRules } from "../ranks/limits";
import { useProjection } from "../ranks/ProjectionProvider";
import { percent } from "../ranks/stakes";
import { reportFacts } from "../robotreport/facts";
import { RobotReports } from "../robotreport/RobotReports";
import { summarise } from "../robotreport/summary";
import { useRobotReports } from "../robotreport/useRobotReports";
import { useScoutData } from "../scout/ScoutData";
import { DeliveryLine } from "../scout/ScoutForm";
import { TeamLink } from "../ui/TeamLink";
import { decisionLog, type LogRow, qboxSummary, tally } from "./log";
import {
  type Author,
  emptyLessons,
  followedOf,
  maxLesson,
  maxLessons,
  partnerRecord,
} from "./model";
import { QboxCard } from "./QboxCard";
import {
  lessonsPath,
  saveLessons,
  useDebriefs,
  useLessons,
  useSnapshots,
} from "./useDebriefs";
import "../accuracy/accuracy.css";
import "./debrief.css";

const lessonSlots = ["first", "second", "third"] as const;
const resultName = { W: "Won", L: "Lost", T: "Tied" } as const;

function planText(row: LogRow): string {
  if (!row.planned) {
    return row.hasSnapshot
      ? "No plan for our robot"
      : "No brief was marked ready";
  }
  const parts = [row.planned.job, row.planned.climb].filter((p) => p !== "");
  return `${parts.join(", ")}${row.planned.changed ? " (changed by a lead)" : ""}`;
}

function didText(row: LogRow): string {
  if (!row.did) return "Not scouted";
  const fuel = row.did.fuel === null ? "" : `${row.did.fuel} fuel, `;
  return `${fuel}${row.did.climb === "None" ? "no climb" : row.did.climb}${row.did.died ? ", died" : ""}`;
}

function bonusText(row: LogRow): string {
  const got = row.bonuses.filter((b) => b.got).map((b) => b.label);
  if (got.length > 0) return got.join(", ");
  return row.bonuses.some((b) => b.got === null) ? "bonus unknown" : "no bonus";
}

function coachText(row: LogRow): string {
  const d = row.debrief;
  if (!d || d.plan === "") return "";
  const blockers = d.blockers.filter((b) => b !== "Nothing");
  return `Drive coach: plan worked ${d.plan.toLowerCase()}${blockers.length > 0 ? `, in the way: ${blockers.join(", ")}` : ""}`;
}

function reportText(row: LogRow): string {
  const issues = row.report?.issues ?? [];
  return issues.length > 0 ? issues.join(", ") : "no issues marked";
}

function Lessons({
  eventKey,
  eventName,
  canEdit,
  signedIn,
  author,
}: {
  eventKey: string;
  eventName: string;
  canEdit: boolean;
  signedIn: boolean;
  author: Author;
}) {
  const feed = useLessons();
  const outbox = useOutbox();
  const stored =
    feed.items.find((l) => l.eventKey === eventKey) ??
    emptyLessons(eventKey, eventName);
  const [items, setItems] = useState(() =>
    Array.from({ length: maxLessons }, (_, i) => stored.items[i] ?? ""),
  );
  const [dirty, setDirty] = useState(false);
  const [failed, setFailed] = useState(false);
  const sent = outbox.find((i) => i.path === lessonsPath(eventKey));
  const shown = dirty
    ? items
    : Array.from({ length: maxLessons }, (_, i) => stored.items[i] ?? "");

  const save = async () => {
    setFailed(false);
    try {
      await saveLessons(stored, items, author, "Lessons for next event");
      setDirty(false);
    } catch {
      setFailed(true);
    }
  };

  return (
    <section className="pc-section" aria-labelledby="retro-lessons-h">
      <h2 id="retro-lessons-h">Change for next event</h2>
      <p className="secondary">
        Up to three things to do differently. They show on Now at the next
        event.
      </p>
      <div className="retro-lessons">
        {lessonSlots.map((slot, i) => (
          <label className="retro-field" key={slot}>
            <span className="field-name">Change {i + 1}</span>
            <input
              className="input"
              maxLength={maxLesson}
              readOnly={!canEdit || !feed.ready || feed.failed}
              value={shown[i] ?? ""}
              onChange={(e) => {
                setItems(shown.map((v, at) => (at === i ? e.target.value : v)));
                setDirty(true);
              }}
            />
          </label>
        ))}
      </div>
      {canEdit && (
        <div className="actions">
          <button
            type="button"
            className="btn primary"
            disabled={
              !dirty ||
              !signedIn ||
              author.uid === "" ||
              !feed.ready ||
              feed.failed
            }
            onClick={() => void save()}
          >
            Save changes
          </button>
          {(sent || failed) && (
            <span className="match-delivery" role="status">
              {failed ? (
                <span className="state" data-state="refused">
                  Could not save on this device. Try again.
                </span>
              ) : (
                <DeliveryLine
                  delivery={
                    sent
                      ? {
                          status: sent.status,
                          ...(sent.error ? { error: sent.error } : {}),
                        }
                      : undefined
                  }
                  signedIn={signedIn}
                />
              )}
            </span>
          )}
        </div>
      )}
      {feed.failed && (
        <p className="notice" role="status">
          Could not read the saved lessons.
        </p>
      )}
    </section>
  );
}

function Tile({
  name,
  value,
  note,
}: {
  name: string;
  value: string;
  note: ReactNode;
}) {
  return (
    <li>
      <span className="secondary">{name}</span>
      <strong>{value}</strong>
      <span className="secondary">{note}</span>
    </li>
  );
}

export function Retrospective() {
  const auth = useAuth();
  const roles = useRoles();
  const { eventKey, config } = useScoutData();
  const tba = useTbaEvent();
  const us = useMyTeam();
  const entries = useCorrectedEntries(eventKey);
  const { official } = useCalibration();
  const projection = useProjection();
  const debriefs = useDebriefs();
  const reports = useRobotReports();
  const snapshots = useSnapshots();
  const check = usePredictionCheck();
  const eventType = useEventKind(eventKey).type;
  const rules = useMemo(
    () => effectiveRules(official, eventType),
    [official, eventType],
  );

  const redWin = useMemo(() => {
    const out = new Map<string, number>();
    for (const row of check.checks[check.firstWithMatches].rows) {
      out.set(row.key.toLowerCase(), row.redWin);
    }
    return out;
  }, [check.checks, check.firstWithMatches]);

  const rows = useMemo(
    () =>
      us === null
        ? []
        : decisionLog({
            us,
            eventKey,
            config,
            matches: tba.matches,
            official,
            rules,
            snapshots: snapshots.items,
            debriefs: debriefs.items,
            reports: reports.items,
            entries: entries.items,
            redWin,
          }),
    [
      us,
      eventKey,
      config,
      tba.matches,
      official,
      rules,
      snapshots.items,
      debriefs.items,
      reports.items,
      entries.items,
      redWin,
    ],
  );
  const t = useMemo(() => tally(rows), [rows]);
  const robot = useMemo(
    () => summarise(us === null ? [] : rows.map((r) => reportFacts(r, us))),
    [rows, us],
  );
  const qbox = useMemo(() => qboxSummary(rows), [rows]);
  const partners = useMemo(() => {
    const teams = new Set<number>();
    for (const d of debriefs.items) {
      if (d.eventKey !== eventKey) continue;
      for (const team of Object.keys(d.partners)) teams.add(Number(team));
    }
    return [...teams]
      .map((team) => ({
        team,
        record: partnerRecord(debriefs.items, eventKey, team),
      }))
      .sort(
        (a, b) =>
          b.record.no - a.record.no || b.record.partly - a.record.partly,
      );
  }, [debriefs.items, eventKey]);

  const lead = roles.status === "ready" && isLead(roles.roles);
  const signedIn = auth.status === "signed-in" && auth.uid !== null;
  const author = {
    uid: auth.uid ?? "",
    displayName:
      (roles.status === "ready" ? roles.displayName : "") ||
      auth.displayName ||
      "",
  };
  const mine = us === null ? undefined : projection?.teams.get(us);
  const forecasts = check.checks[check.firstWithMatches];

  return (
    <div className="accuracy">
      <ModeTabs />
      <header className="acc-head">
        <h1>Retrospective</h1>
        <Link className="btn" to="/scout/accuracy/predictions">
          Prediction check
        </Link>
      </header>
      <p className="acc-intro">
        What we decided before each of our matches and how it turned out. For
        learning, not blame. The plan for each match is what the brief said when
        it was marked ready.
      </p>
      {eventKey === "" || us === null ? (
        <p className="secondary">
          Choose an event and set your team number in Settings first.
        </p>
      ) : (
        <>
          <ul className="plain pc-tiles">
            <Tile
              name="Our record"
              value={`${t.record.W}-${t.record.L}-${t.record.T}`}
              note={`${rows.length} played`}
            />
            <Tile
              name="Ranking points"
              value={mine ? String(Math.round(mine.rpNow)) : "--"}
              note={
                mine
                  ? `likely rank ${mine.median}, ${mine.lo} to ${mine.hi}`
                  : "no projection yet"
              }
            />
            <Tile
              name="Forecasts"
              value={
                forecasts.n > 0 ? `${forecasts.right} of ${forecasts.n}` : "--"
              }
              note={
                forecasts.n > 0
                  ? `favourite won${forecasts.error !== null ? `, score miss ${Math.round(forecasts.error)}` : ""}`
                  : "no played matches"
              }
            />
            <Tile
              name="Robot reports"
              value={`${robot.filed.length} of ${robot.played}`}
              note={
                robot.autoKnown > 0
                  ? `auto finished ${robot.autoFull} of ${robot.autoKnown}`
                  : "written on each match page"
              }
            />
            <Tile
              name="Plan worked"
              value={t.debriefed > 0 ? `${t.plan.Yes} of ${t.debriefed}` : "--"}
              note={
                t.debriefed > 0
                  ? `${t.plan.Partly} partly, ${t.plan.No} no, per the drive coach`
                  : "drive coach view, optional"
              }
            />
          </ul>

          <RobotReports
            summary={robot}
            us={us}
            eventName={eventKey}
            eventKey={eventKey}
            sender={lead && signedIn ? author : null}
          />

          <section className="pc-section" aria-labelledby="retro-log-h">
            <h2 id="retro-log-h">Decision log: our matches</h2>
            {rows.length === 0 ? (
              <p className="secondary">No match of ours is played yet.</p>
            ) : (
              <ul className="plain pc-rows">
                {rows.map((r) => (
                  <li key={r.key}>
                    <div className="pc-top">
                      <Link className="pc-label" to={matchPath(r.key)}>
                        {r.label}
                      </Link>
                      <span>
                        {resultName[r.result]} {r.ours} to {r.theirs}
                      </span>
                      <span className="secondary">
                        Win chance before:{" "}
                        {r.winBefore === null ? "--" : percent(r.winBefore)}
                      </span>
                      <span className="secondary">
                        {r.rp} ranking {r.rp === 1 ? "point" : "points"} (
                        {bonusText(r)})
                      </span>
                    </div>
                    {r.note && <p className="secondary">{r.note}</p>}
                    <p>
                      <strong>Plan for us:</strong> {planText(r)}.{" "}
                      <strong>Did:</strong> {didText(r)}
                      {r.climbCall && `. Climb call: ${r.climbCall}`}.
                    </p>
                    <p>
                      <strong>Robot report:</strong>{" "}
                      {r.report ? (
                        reportText(r)
                      ) : (
                        <Link className="retro-add" to={matchPath(r.key)}>
                          Add the report
                        </Link>
                      )}
                    </p>
                    {coachText(r) !== "" && (
                      <p className="secondary">{coachText(r)}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {t.climbCalls.length > 0 && (
              <p className="secondary">
                Climb calls:{" "}
                {t.climbCalls.map(([c, n]) => `${n} ${c}`).join(", ")}. Made
                means the planned level, kept means a planned no climb that we
                kept.
              </p>
            )}
            {(debriefs.failed || snapshots.failed || reports.failed) && (
              <p className="notice" role="status">
                Could not read all the saved briefs, debriefs and reports. Some
                rows may be missing.
              </p>
            )}
          </section>

          <section className="pc-section" aria-labelledby="retro-way-h">
            <h2 id="retro-way-h">What got in the way, per the drive coach</h2>
            {t.blockers.length === 0 ? (
              <p className="secondary">
                Nothing yet. It comes from the optional drive coach view on each
                match page.
              </p>
            ) : (
              <ul className="plain retro-count">
                {t.blockers.map(([name, n]) => (
                  <li key={name}>
                    {name}: <strong>{n}</strong>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="pc-section" aria-labelledby="retro-partners-h">
            <h2 id="retro-partners-h">Did partners follow the plan?</h2>
            {partners.length === 0 ? (
              <p className="secondary">
                Nothing yet. It comes from the drive coach view on each match
                page.
              </p>
            ) : (
              <ul className="plain pc-rows">
                {partners.map(({ team, record }) => (
                  <li key={team}>
                    <div className="pc-top">
                      <TeamLink team={team} />
                      <strong>
                        {record.yes} of {followedOf(record)}
                      </strong>
                      {record.list.length > 0 && (
                        <span className="secondary">
                          Not fully in{" "}
                          {record.list
                            .map(
                              (x) =>
                                `${x.matchId.replace(/^qm/i, "Q")} (${x.answer.toLowerCase()})`,
                            )
                            .join(", ")}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <QboxCard summary={qbox} />

          <Lessons
            key={eventKey}
            eventKey={eventKey}
            eventName={eventKey}
            canEdit={lead}
            signedIn={signedIn}
            author={author}
          />
        </>
      )}
    </div>
  );
}
