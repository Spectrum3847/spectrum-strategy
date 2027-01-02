import type { ReactNode } from "react";
import { Link } from "react-router";
import { formatTime } from "../now/matches";
import { useScoutData } from "../scout/ScoutData";
import type { ScheduledMatch } from "../scout/schedule";
import { shortLabel } from "./nexus";
import { briefHref, prepLinkLabel } from "./prep";
import { sourceText, staleText } from "./text";
import {
  checkpoints,
  countdown,
  fieldLine,
  inPrepWindow,
  matchTiming,
  phase,
} from "./timing";
import { useClock, useLive } from "./useLive";
import { usePrep } from "./usePrep";
import "./live.css";

export function Check() {
  return (
    <svg
      className="live-check"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function LiveStrip({
  match,
  team,
  title,
  children,
}: {
  match: ScheduledMatch;
  team: number;
  title?: string;
  children?: ReactNode;
}) {
  const { schedule } = useScoutData();
  const live = useLive();
  const now = useClock();
  const prep = usePrep();
  const timing = matchTiming(match, schedule, live.snapshot);
  if (!timing) return children ?? null;

  const at = (ms: number | null) =>
    ms === null ? "unknown" : formatTime(ms / 1000, new Date(now));
  const p = phase(timing, now);
  const next = p.next === null ? null : checkpoints[p.step + 1];
  const queuing = live.snapshot?.nowQueuing;
  const pit = live.pits[team];
  const notes = [
    timing.status ? `Nexus status: ${timing.status}` : null,
    queuing ? `Now queuing: ${shortLabel(queuing)}` : null,
    fieldLine(timing.behindMin),
    pit ? `Our pit is ${pit}` : null,
  ].filter((n): n is string => n !== null);
  const problem = staleText(timing, live);
  const brief = prep.briefState(match.key);
  const savedMs = prep.savedMs(match.key);

  const strip = (
    <div className="live">
      <p className="live-main" role="timer" aria-live="off">
        {next ? (
          <>
            <span>
              {next.label}
              {p.until === null ? " next" : p.until > 0 ? " in" : " due"}
            </span>{" "}
            {p.until !== null && p.until > 0 && (
              <span className="live-time">{countdown(p.until)}</span>
            )}
          </>
        ) : (
          "Match started"
        )}
      </p>
      {inPrepWindow(p.step) && brief !== "unknown" && (
        <div className="live-prep" data-state={brief}>
          {brief === "ready" ? (
            <>
              <p>
                <Check />
                Brief ready for the mentors
                {savedMs > 0 &&
                  `, last saved at ${formatTime(savedMs / 1000, new Date(now))}`}
                .
              </p>
              <Link className="btn" to={briefHref(match.key)}>
                Open brief
              </Link>
            </>
          ) : (
            <>
              <p>
                <strong>Time to prep.</strong> Fill in the brief, then mark it
                ready to send it to the mentors.
              </p>
              <Link className="btn primary" to={briefHref(match.key)}>
                {prepLinkLabel(match.key)}
              </Link>
            </>
          )}
        </div>
      )}
      {children}
      <ol className="live-steps">
        {checkpoints.map((c, i) => {
          const state =
            i <= p.step ? "done" : i === p.step + 1 ? "next" : "todo";
          return (
            <li key={c.key} data-state={state}>
              <span className="live-step-name">
                {c.label}
                {state === "done" && <Check />}
              </span>
              <span className="live-step-time">{at(timing.times[c.key])}</span>
              {state !== "todo" && (
                <span className="sr-only">
                  {state === "done" ? "Passed" : "Next"}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {notes.length > 0 && (
        <ul className="plain live-notes secondary">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <p className="secondary live-source">
        {sourceText(timing, now)}
        {timing.source === "nexus" && (
          <>
            {" "}
            <a href="https://frc.nexus" target="_blank" rel="noreferrer">
              frc.nexus
            </a>
          </>
        )}
        {problem && ` ${problem}`}
      </p>
    </div>
  );
  return title ? (
    <section className="match-section" aria-labelledby="live-h">
      <h2 id="live-h">{title}</h2>
      {strip}
    </section>
  ) : (
    strip
  );
}
