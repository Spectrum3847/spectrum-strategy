import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { postMatchDraft } from "../announce/drafts";
import { sendDraft } from "../announce/send";
import { matchPath } from "../data/matchKey";
import type { EventEntry } from "../data/parse";
import type { AllianceFuel } from "../data/tbaBreakdown";
import { decisionLog, type LogMatch } from "../debrief/log";
import { matchIdOf } from "../match/brief";
import { formatTime } from "../now/matches";
import { useOutbox } from "../outbox/useOutbox";
import { useEventKind } from "../picks/eventType";
import { effectiveRules } from "../ranks/limits";
import type { ScoutConfig } from "../scout/config";
import { DeliveryLine } from "../scout/ScoutForm";
import { TeamLink } from "../ui/TeamLink";
import {
  bonusNote,
  plainText,
  reportFacts,
  reportLines,
  reportTitle,
  resultName,
} from "./facts";
import {
  type Author,
  applyReport,
  autoDones,
  changedSinceSent,
  climbs,
  emptyReport,
  goods,
  issues,
  lastPath,
  markSent,
  maxFuel,
  maxLine,
  maxNotes,
  type ReportPatch,
  reportFor,
  toggle,
} from "./model";
import { reportPath, saveReport, useRobotReports } from "./useRobotReports";
import "../debrief/debrief.css";
import "./robotreport.css";

const typingWaitMs = 800;

function Choice<T extends string>({
  name,
  options,
  value,
  disabled,
  onPick,
}: {
  name: string;
  options: readonly T[];
  value: string;
  disabled: boolean;
  onPick(option: T): void;
}) {
  return (
    <fieldset className="chips">
      <legend className="sr-only">{name}</legend>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          className="chip"
          aria-pressed={value === o}
          disabled={disabled}
          onClick={() => onPick(o)}
        >
          {o}
        </button>
      ))}
    </fieldset>
  );
}

const sendLabel = (r: { sentMs: number | null }, changed: boolean) =>
  r.sentMs === null
    ? "Send to mentors"
    : changed
      ? "Send update to mentors"
      : "Send again";

export function RobotReportCard({
  eventKey,
  match,
  label,
  us,
  config,
  entries,
  official,
  canEdit,
  signedIn,
  author,
}: {
  eventKey: string;
  match: LogMatch;
  label: string;
  us: number;
  config: ScoutConfig;
  entries: EventEntry[];
  official: AllianceFuel[];
  canEdit: boolean;
  signedIn: boolean;
  author: Author;
}) {
  const pathId = useId();
  const feed = useRobotReports();
  const outbox = useOutbox();
  const eventType = useEventKind(eventKey).type;
  const rules = useMemo(
    () => effectiveRules(official, eventType),
    [official, eventType],
  );
  const matchId = matchIdOf(eventKey, match.key);
  const stored = reportFor(feed.items, eventKey, matchId);
  const [draft, setDraft] = useState(
    () => stored ?? emptyReport(eventKey, matchId),
  );
  const latest = useRef(draft);
  const storedRef = useRef(stored);
  storedRef.current = stored;
  const pending = useRef<ReportPatch>({});
  const base = useRef(draft.updatedMs);
  const unsaved = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [typing, setTyping] = useState<{
    auto: string | null;
    tele: string | null;
  }>({ auto: null, tele: null });
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);

  const row = useMemo(
    () =>
      decisionLog({
        us,
        eventKey,
        config,
        matches: [match],
        official,
        rules,
        snapshots: [],
        debriefs: [],
        reports: [],
        entries,
        redWin: new Map(),
      })[0] ?? null,
    [us, eventKey, config, match, official, rules, entries],
  );

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!unsaved.current) return;
    unsaved.current = false;
    const fresh = storedRef.current;
    const mine = latest.current;
    const next =
      fresh && fresh.updatedMs > base.current
        ? applyReport(
            fresh,
            pending.current,
            { uid: mine.authorUid, displayName: mine.authorDisplayName },
            Date.now(),
          )
        : mine;
    pending.current = {};
    latest.current = next;
    base.current = next.updatedMs;
    setDraft(next);
    saveReport(next, `Robot report for ${label}`).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  }, [label]);

  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", hidden);
      flush();
    };
  }, [flush]);

  useEffect(() => {
    if (
      stored &&
      !unsaved.current &&
      stored.updatedMs > latest.current.updatedMs
    ) {
      latest.current = stored;
      base.current = stored.updatedMs;
      setDraft(stored);
    }
  }, [stored]);

  const editable =
    canEdit &&
    signedIn &&
    author.uid !== "" &&
    feed.ready &&
    !feed.failed &&
    !sending;
  const change = (patch: ReportPatch, waitMs = 0) => {
    const next = applyReport(latest.current, patch, author, Date.now());
    latest.current = next;
    pending.current = { ...pending.current, ...patch };
    setDraft(next);
    setFailed(false);
    unsaved.current = true;
    clearTimeout(timer.current);
    if (waitMs === 0) flush();
    else timer.current = setTimeout(flush, waitMs);
  };

  if (row === null) return null;

  const queued = outbox.find((i) => i.path === reportPath(draft.id));
  const changed = changedSinceSent(draft);
  const f = reportFacts(row, us, draft.updatedMs > 0 ? draft : null);
  const lines = reportLines(f);
  const previous = lastPath(feed.items, eventKey, matchId);

  const fuelBox = (
    key: "auto" | "tele",
    name: string,
    value: number | null,
    fromScouting: boolean,
    patch: (n: number | null) => ReportPatch,
  ) => (
    <div className="robot-field">
      <label className="field-name" htmlFor={`${pathId}-${key}`}>
        {name}
      </label>
      <input
        id={`${pathId}-${key}`}
        className="input"
        type="number"
        inputMode="numeric"
        min={0}
        max={maxFuel}
        readOnly={!editable}
        value={typing[key] ?? String(value ?? "")}
        onChange={(e) => {
          const text = e.target.value;
          setTyping({ ...typing, [key]: text });
          const n = Number(text);
          if (e.target.validity.badInput) return;
          if (text.trim() === "") change(patch(null), typingWaitMs);
          else if (Number.isFinite(n)) {
            const kept = Math.min(maxFuel, Math.max(0, Math.round(n)));
            change(patch(kept), typingWaitMs);
          }
        }}
        onBlur={() => {
          flush();
          setTyping({ ...typing, [key]: null });
        }}
      />
      {fromScouting && <span className="secondary">From our scouting</span>}
    </div>
  );

  const send = async () => {
    flush();
    const fresh = storedRef.current;
    const current =
      fresh && fresh.updatedMs > latest.current.updatedMs
        ? fresh
        : latest.current;
    const sentFacts = reportFacts(
      row,
      us,
      current.updatedMs > 0 ? current : null,
    );
    setSending(true);
    setSendFailed(false);
    try {
      await sendDraft(
        postMatchDraft({
          title: reportTitle(sentFacts),
          text: plainText(reportLines(sentFacts)),
          href: matchPath(match.key),
        }),
        { eventKey, sender: author },
      );
    } catch {
      setSendFailed(true);
      setSending(false);
      return;
    }
    const next = markSent(current, author, Date.now());
    latest.current = next;
    base.current = next.updatedMs;
    setDraft(next);
    setSending(false);
    saveReport(next, `Robot report for ${label}`).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  };

  return (
    <section className="match-section robot-report" aria-labelledby="robot-h">
      <div className="match-section-head">
        <h2 id="robot-h">Robot report</h2>
        <span className="secondary">{f.filed ? "Saved" : "Not filed yet"}</span>
      </div>
      <p className="secondary">
        The data analyst's report on our robot, watched from the stands. The
        result and ranking points come from the official data. Fuel and climb
        start from our scouting. Change anything you saw differently.
      </p>
      {!canEdit && (
        <p className="secondary">
          Only strategy leads and admins can write the robot report.
        </p>
      )}
      <p>
        <strong>
          {resultName[f.result]} {f.ours} to {f.theirs}.
        </strong>{" "}
        {f.rp} ranking {f.rp === 1 ? "point" : "points"}
        {bonusNote(f)}.
        {f.partners.length > 0 && (
          <>
            {" "}
            With{" "}
            {f.partners.map((t, i) => (
              <span key={t}>
                {i > 0 && " and "}
                <TeamLink team={t} />
              </span>
            ))}
            .
          </>
        )}
      </p>

      <div className="robot-field">
        <label className="field-name" htmlFor={pathId}>
          Auto path
        </label>
        <input
          id={pathId}
          className="input"
          maxLength={maxLine}
          readOnly={!editable}
          value={draft.autoPath}
          onChange={(e) => change({ autoPath: e.target.value }, typingWaitMs)}
          onBlur={flush}
        />
        {editable && draft.autoPath === "" && previous !== "" && (
          <div className="robot-last">
            <button
              type="button"
              className="chip"
              onClick={() => change({ autoPath: previous })}
            >
              Same as last
            </button>
            <span className="secondary">{previous}</span>
          </div>
        )}
      </div>

      <fieldset className="debrief-q">
        <legend className="field-name">Did the auto sequence finish?</legend>
        <Choice
          name="Auto sequence finished"
          options={autoDones}
          value={draft.autoDone}
          disabled={!editable}
          onPick={(autoDone) => change({ autoDone })}
        />
      </fieldset>

      <div className="robot-pair">
        {fuelBox("auto", "Auto fuel", f.autoFuel, f.fromScouting.auto, (n) => ({
          autoFuel: n,
        }))}
        {fuelBox(
          "tele",
          "Teleop fuel",
          f.teleFuel,
          f.fromScouting.tele,
          (n) => ({
            teleFuel: n,
          }),
        )}
      </div>

      <fieldset className="debrief-q">
        <legend className="field-name">Endgame climb</legend>
        <Choice
          name="Climb level"
          options={climbs}
          value={f.climb}
          disabled={!editable}
          onPick={(climb) => change({ climb })}
        />
        {f.fromScouting.climb && (
          <span className="secondary">From our scouting</span>
        )}
      </fieldset>

      <fieldset className="debrief-q">
        <legend className="field-name">What went wrong? Pick any.</legend>
        <div className="chips">
          {issues.map((i) => (
            <button
              key={i}
              type="button"
              className="chip"
              aria-pressed={draft.issues.includes(i)}
              disabled={!editable}
              onClick={() => change({ issues: toggle(draft.issues, i) })}
            >
              {i}
            </button>
          ))}
        </div>
        {draft.issues.length > 0 && (
          <label className="robot-field">
            <span className="secondary">When did it happen? Optional.</span>
            <input
              className="input"
              maxLength={maxLine}
              readOnly={!editable}
              value={draft.when}
              onChange={(e) => change({ when: e.target.value }, typingWaitMs)}
              onBlur={flush}
            />
          </label>
        )}
      </fieldset>

      <fieldset className="debrief-q">
        <legend className="field-name">What went well? Pick any.</legend>
        <div className="chips">
          {goods.map((g) => (
            <button
              key={g}
              type="button"
              className="chip"
              aria-pressed={draft.good.includes(g)}
              disabled={!editable}
              onClick={() => change({ good: toggle(draft.good, g) })}
            >
              {g}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="robot-field">
        <span className="field-name">Notes</span>
        <textarea
          className="input"
          rows={3}
          maxLength={maxNotes}
          readOnly={!editable}
          value={draft.notes}
          onChange={(e) => change({ notes: e.target.value }, typingWaitMs)}
          onBlur={flush}
        />
      </label>

      {f.partners.length > 0 && (
        <details className="robot-details">
          <summary>Partner notes, optional</summary>
          <div className="robot-partners">
            {f.partners.map((team) => (
              <label className="robot-field" key={team}>
                <span className="field-name">{team}</span>
                <input
                  className="input"
                  maxLength={maxLine}
                  readOnly={!editable}
                  value={draft.partnerNotes[team] ?? ""}
                  onChange={(e) =>
                    change(
                      {
                        partnerNotes: {
                          ...latest.current.partnerNotes,
                          [team]: e.target.value,
                        },
                      },
                      typingWaitMs,
                    )
                  }
                  onBlur={flush}
                />
              </label>
            ))}
          </div>
        </details>
      )}

      <details className="robot-details">
        <summary>Preview of the text</summary>
        <pre className="robot-preview">{plainText(lines)}</pre>
      </details>

      <div className="actions">
        <button
          type="button"
          className="btn primary"
          disabled={!editable}
          onClick={() => void send()}
        >
          {sendLabel(draft, changed)}
        </button>
        <span
          className="robot-sent"
          role="status"
          data-state={
            sendFailed
              ? "failed"
              : draft.sentMs === null
                ? "unsent"
                : changed
                  ? "changed"
                  : "sent"
          }
        >
          {sendFailed
            ? "Could not send. Try again."
            : draft.sentMs === null
              ? "Not sent to the mentors yet."
              : `Sent to the mentors at ${formatTime(draft.sentMs / 1000, new Date())}.${changed ? " Changed since." : ""}`}
        </span>
      </div>
      <p className="secondary">
        The mentors get the text above in the app, with a link to this match.
      </p>
      {canEdit && !signedIn && (
        <p className="secondary">Sign in to save the report.</p>
      )}
      {(queued || failed) && (
        <p className="match-delivery" role="status">
          {failed ? (
            <span className="state" data-state="refused">
              Could not save on this device. Try again.
            </span>
          ) : (
            <DeliveryLine
              delivery={
                queued
                  ? {
                      status: queued.status,
                      ...(queued.error ? { error: queued.error } : {}),
                    }
                  : undefined
              }
              signedIn={signedIn}
            />
          )}
        </p>
      )}
      {feed.failed && (
        <p className="notice" role="status">
          Could not read the saved report. What shows may be out of date.
        </p>
      )}
    </section>
  );
}
