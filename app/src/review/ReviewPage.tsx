import { useMemo, useState } from "react";
import { useCalibration } from "../accuracy/OfficialProvider";
import { applyCorrections, applyReview } from "../corrections/apply";
import { CorrectionDelivery, useCorrector } from "../corrections/useCorrect";
import type { Correction, Review } from "../data/corrections";
import { matchLabel } from "../data/matchKey";
import { ModeTabs } from "../forms/ModeTabs";
import { useMyTeam } from "../now/myTeam";
import { flatten, layoutOf } from "../picks/pickList";
import { usePickLists } from "../picks/usePickLists";
import { cancelled, newRequest, rescoutId } from "../rescout/model";
import { RescoutList } from "../rescout/RescoutList";
import { saveRequest } from "../rescout/useRescouts";
import { allFields, type ScoutConfig } from "../scout/config";
import { stationCode } from "../scout/formState";
import type { Copy, ReviewEntry, ReviewProblem } from "../scout/review";
import { useScoutData } from "../scout/ScoutData";
import { hasGameRules } from "../settings/events";
import { displayValue } from "../team/format";
import { when } from "../team/Sections";
import { NoRules } from "../ui/NoRules";
import { saveReview } from "./save";
import {
  type Confidence,
  type Context,
  type Home,
  type Other,
  placeName,
  type Reason,
  type Suggestion,
  stationName,
  stationOfEntry,
  suggest,
} from "./suggest";
import { useReview } from "./useReview";
import "./review.css";

const keyTypes = new Set(["number", "counter", "boolean", "select"]);

function keyValues(config: ScoutConfig, entry: ReviewEntry): string[] {
  const out: string[] = [];
  for (const field of allFields(config)) {
    if (out.length === 3) break;
    if (!keyTypes.has(field.type) || field.code === stationCode) continue;
    const value = displayValue(field, entry.fieldValues[field.code]);
    if (value !== "") out.push(`${field.title.trim() || field.code}: ${value}`);
  }
  return out;
}

const savedAt = (entry: ReviewEntry) =>
  entry.updatedAt === "" ? "" : when(entry.updatedAt);

const placeText = (matchKey?: string | null, station?: string) =>
  [matchKey ? matchLabel(matchKey) : "Unplaced match", station]
    .filter(Boolean)
    .join(" ");

interface Act {
  can: boolean;
  busy: boolean;
  run(entry: ReviewEntry, change: Review): void;
  runAll(items: Array<[ReviewEntry, Review]>): void;
  take(problem: ReviewProblem, best: ReviewEntry, choice: Choice): void;
}

interface Choice {
  label: string;
  done: string;
  changes: Array<[ReviewEntry, Review]>;
  ask?: { home: Home; team: number; asked: Other["asked"] };
}

const confidenceText: Record<Confidence, string> = {
  clear: "Clear",
  probably: "Probably",
  unsure: "Not enough to say",
};

const scoutOf = (entry: ReviewEntry) => entry.scoutName || "Unnamed scout";

const sameKey = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function moveChoice(other: Other, home: Home): Choice {
  const { entry } = other.copy;
  const saved = entry.rawMatchKey ?? entry.tbaMatchKey ?? "";
  return {
    label: `Keep this one, move the other to ${placeName(home)}`,
    done: `Moved ${scoutOf(entry)}'s copy to ${placeName(home)}.`,
    changes: [
      [
        entry,
        {
          station: home.station,
          matchKey: sameKey(home.matchKey, saved) ? null : home.matchKey,
          teamNumber: home.teamNumber,
        },
      ],
    ],
  };
}

function rescoutChoice(
  problem: ReviewProblem,
  other: Other,
  home: Home,
  team: number,
): Choice {
  const where = sameKey(home.matchKey, problem.matchKey)
    ? stationName(home.station)
    : placeName(home);
  const who = other.asked?.name;
  return {
    label: who
      ? `Keep this one, ask ${who} to rescout ${where}`
      : `Keep this one, ask for a rescout of ${where}`,
    done: `Set aside ${scoutOf(other.copy.entry)}'s copy and asked for a rescout of ${where}.`,
    changes: [[other.copy.entry, { setAside: true }]],
    ask: { home, team, asked: other.asked },
  };
}

function choicesFor(
  problem: ReviewProblem,
  suggestion: Suggestion,
): { primary: Choice | null; rest: Choice[] } {
  const { confidence, others } = suggestion;
  const aside: Choice = {
    label:
      others.length === 1
        ? "Keep this one, set the other aside"
        : "Keep this one, set the others aside",
    done: "Set the other copy aside.",
    changes: others.map((o) => [o.copy.entry, { setAside: true }]),
  };
  const [other] = others;
  const home = other?.home;
  const team = home?.teamNumber;
  const paired =
    other && others.length === 1 && home?.free && typeof team === "number";
  const move = paired ? moveChoice(other, home) : null;
  const rescout = paired ? rescoutChoice(problem, other, home, team) : null;
  const action = others.length === 1 ? (other?.action ?? "aside") : "aside";
  const suggested =
    action === "move" ? move : action === "rescout" ? rescout : null;
  const primary = confidence === "unsure" ? null : (suggested ?? aside);
  const rest = [move, rescout, aside].filter(
    (c): c is Choice => c !== null && c !== primary,
  );
  return { primary, rest };
}

const reasonWords = { for: "For:", against: "Against:", note: "Note:" };

function ReasonMark({ kind }: { kind: Reason["kind"] }) {
  return (
    <svg
      className="rv-mark"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      {kind === "for" && <path d="M3 8.5l3.5 3.5L13 4.5" />}
      {kind === "against" && <path d="M4 4l8 8M12 4l-8 8" />}
      {kind === "note" && <path d="M4 8h8" />}
    </svg>
  );
}

function Reasons({ reasons }: { reasons: Reason[] }) {
  if (reasons.length === 0) return null;
  return (
    <ul className="plain rv-reasons">
      {reasons.map((r) => (
        <li key={r.text} data-kind={r.kind}>
          <ReasonMark kind={r.kind} />
          <span>
            <span className="sr-only">{reasonWords[r.kind]} </span>
            {r.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

const isAside = (choice: Choice) =>
  choice.changes.every(([, change]) => change.setAside === true);

function CopyRow({
  copy,
  problem,
  config,
  act,
  suggestion,
}: {
  copy: Copy;
  problem: ReviewProblem;
  config: ScoutConfig;
  act: Act;
  suggestion: Suggestion | null;
}) {
  const { entry } = copy;
  const isBest = suggestion?.best.copy.entry.id === entry.id;
  const other = suggestion?.others.find((o) => o.copy.entry.id === entry.id);
  const reasons = isBest
    ? (suggestion?.best.reasons ?? [])
    : (other?.reasons ?? []);
  const choices = isBest && suggestion ? choicesFor(problem, suggestion) : null;
  const plainKeep = !choices || choices.primary === null;
  const values = keyValues(config, entry);
  const others = problem.copies.filter((c) => c.entry.id !== entry.id);
  return (
    <li className="rv-copy">
      <div className="rv-copy-head">
        <strong>{scoutOf(entry)}</strong>
        <span>Team {entry.teamNumber}</span>
        <span className="secondary">{savedAt(entry)}</span>
        {isBest && suggestion.confidence !== "unsure" && (
          <span className="rv-tag">Suggested</span>
        )}
      </div>
      {values.length > 0 && <p className="secondary">{values.join(", ")}</p>}
      {copy.wrongTeam && problem.expectedTeam !== null && (
        <p className="rv-flag">
          The schedule has team {problem.expectedTeam} in {problem.station}.
        </p>
      )}
      <Reasons reasons={reasons} />
      {other?.worth && other.action === "rescout" && (
        <p className="secondary">{other.worth.text}</p>
      )}
      {act.can && (
        <div className="actions">
          {choices?.primary && (
            <button
              type="button"
              className="btn primary rv-choice"
              disabled={act.busy}
              onClick={() =>
                choices.primary && act.take(problem, entry, choices.primary)
              }
            >
              {choices.primary.label}
            </button>
          )}
          {choices?.rest.map(
            (choice) =>
              !(plainKeep && choice.ask === undefined && isAside(choice)) && (
                <button
                  key={choice.label}
                  type="button"
                  className="btn rv-choice"
                  disabled={act.busy}
                  onClick={() => act.take(problem, entry, choice)}
                >
                  {choice.label}
                </button>
              ),
          )}
          {problem.twoCopies && plainKeep && (
            <button
              type="button"
              className="btn"
              disabled={act.busy}
              onClick={() =>
                act.runAll(others.map((c) => [c.entry, { setAside: true }]))
              }
            >
              Keep this one
            </button>
          )}
          {copy.wrongTeam && problem.expectedTeam !== null && (
            <>
              <button
                type="button"
                className="btn"
                disabled={act.busy}
                onClick={() =>
                  act.run(entry, { teamNumber: problem.expectedTeam ?? 0 })
                }
              >
                {`Count it for team ${problem.expectedTeam}`}
              </button>
              <button
                type="button"
                className="btn"
                disabled={act.busy}
                onClick={() => act.run(entry, { teamNumber: entry.teamNumber })}
              >
                {`Keep team ${entry.teamNumber}`}
              </button>
            </>
          )}
        </div>
      )}
      <CorrectionDelivery entryId={entry.id} />
    </li>
  );
}

function Problem({
  problem,
  config,
  act,
  context,
}: {
  problem: ReviewProblem;
  config: ScoutConfig;
  act: Act;
  context: Context | null;
}) {
  const suggestion =
    problem.twoCopies && context ? suggest(problem, context) : null;
  const copies = suggestion
    ? [suggestion.best, ...suggestion.others].map((s) => s.copy)
    : problem.copies;
  return (
    <li className="rv-card">
      <h2>
        {problem.matchLabel}
        {problem.station !== "" && `, ${problem.station}`}
      </h2>
      <p className="secondary">
        {problem.twoCopies
          ? `${problem.copies.length} copies of this entry. Keep one and the rest are set aside.`
          : "The team does not match the schedule."}
        {problem.expectedTeam !== null &&
          ` The schedule has team ${problem.expectedTeam}.`}
      </p>
      {suggestion && (
        <p>
          Which copy belongs here:{" "}
          <strong>{confidenceText[suggestion.confidence]}</strong>
        </p>
      )}
      <ul className="plain rv-copies">
        {copies.map((copy) => (
          <CopyRow
            key={copy.entry.id}
            copy={copy}
            problem={problem}
            config={config}
            act={act}
            suggestion={suggestion}
          />
        ))}
      </ul>
    </li>
  );
}

export function ReviewPage() {
  const { config, schedule, shifts } = useScoutData();
  const { eventKey, state, corrections, entries, rescouts, ready, failed } =
    useReview();
  const { canCorrect, author } = useCorrector(eventKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [done, setDone] = useState<{ text: string; undo(): void } | null>(null);
  const { official } = useCalibration();
  const myTeam = useMyTeam();
  const lists = usePickLists();
  const context = useMemo((): Context => {
    const latest = [...lists.items].sort(
      (a, b) => b.updatedMs - a.updatedMs,
    )[0];
    return {
      config,
      schedule,
      shifts,
      official,
      myTeam,
      picked: new Set(latest ? flatten(layoutOf(latest).tiers) : []),
      counted: applyReview(applyCorrections(entries, corrections)),
    };
  }, [
    config,
    schedule,
    shifts,
    official,
    myTeam,
    lists.items,
    entries,
    corrections,
  ]);
  const byId = useMemo(
    () => new Map<string, Correction>(corrections.map((c) => [c.id, c])),
    [corrections],
  );

  async function attempt(work: () => Promise<void>) {
    setBusy(true);
    setError(false);
    setDone(null);
    try {
      await work();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const save = (entry: ReviewEntry, prev: Correction | null, change: Review) =>
    saveReview(entry, prev, eventKey, author, change);

  const runAll = (items: Array<[ReviewEntry, Review]>) =>
    attempt(async () => {
      for (const [entry, change] of items) {
        await save(entry, byId.get(entry.id) ?? null, change);
      }
    });

  const take = (problem: ReviewProblem, best: ReviewEntry, choice: Choice) =>
    attempt(async () => {
      const undo: Array<() => Promise<unknown>> = [];
      const offer = (text: string) =>
        setDone({
          text,
          undo: () =>
            void attempt(async () => {
              for (const step of undo) await step();
            }),
        });
      const kept = `Kept ${scoutOf(best)}'s copy for ${problem.matchLabel}.`;
      for (const [entry, change] of choice.changes) {
        const prev = byId.get(entry.id) ?? null;
        const next = await save(entry, prev, change);
        const back: Review = {
          ...(change.setAside !== undefined && {
            setAside: prev?.setAside ?? false,
          }),
          ...(change.teamNumber !== undefined && {
            teamNumber: prev?.teamNumber ?? null,
          }),
          ...(change.station !== undefined && {
            station: prev?.station ?? null,
          }),
          ...(change.matchKey !== undefined && {
            matchKey: prev?.matchKey ?? null,
          }),
        };
        undo.push(() => save(entry, next, back));
        offer(`${kept} ${choice.done}`);
      }
      if (choice.ask) {
        const { home, team, asked } = choice.ask;
        const id = rescoutId(home.matchKey, home.station);
        const prev = rescouts.items.find((r) => r.id === id) ?? null;
        const request = newRequest(
          {
            eventKey,
            matchKey: home.matchKey,
            station: home.station,
            teamNumber: team,
            reason: "missed",
            scoutUid: asked?.uid,
            scoutName: asked?.name,
          },
          prev,
          author,
          Date.now(),
        );
        await saveRequest(request);
        undo.push(() =>
          saveRequest(
            prev
              ? { ...prev, updatedMs: Math.max(Date.now(), request.updatedMs) }
              : cancelled(request, Date.now()),
          ),
        );
        offer(`${kept} ${choice.done}`);
      }
    });

  const act: Act = {
    can: canCorrect,
    busy,
    run: (entry, change) => void runAll([[entry, change]]),
    runAll: (items) => void runAll(items),
    take: (problem, best, choice) => void take(problem, best, choice),
  };

  return (
    <div className="review">
      <ModeTabs />
      <h1>Entries to review</h1>
      {eventKey === "" ? (
        <p className="secondary">Pick an event in Settings first.</p>
      ) : (
        <>
          {failed && (
            <div className="notice" role="alert">
              Could not read every entry. What is listed may be incomplete.
            </div>
          )}
          {error && (
            <div className="notice" role="alert">
              Could not save that choice. Try again.
            </div>
          )}
          {done && (
            <div className="notice rv-done" role="status">
              <span>{done.text}</span>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={done.undo}
              >
                Undo
              </button>
            </div>
          )}
          {!hasGameRules(eventKey) && (
            <NoRules eventKey={eventKey} hidden="review suggestions are" />
          )}
          {!ready ? (
            <p className="secondary">Loading entries.</p>
          ) : state.problems.length === 0 ? (
            <p className="secondary">
              Nothing to review. No two copies of one match and station, and
              every team matches the schedule.
            </p>
          ) : (
            <ul className="plain rv-list">
              {state.problems.map((problem) => (
                <Problem
                  key={problem.slot}
                  problem={problem}
                  config={config}
                  act={act}
                  context={hasGameRules(eventKey) ? context : null}
                />
              ))}
            </ul>
          )}
          {rescouts.failed && (
            <div className="notice" role="alert">
              Could not read the rescout requests.
            </div>
          )}
          <RescoutList
            requests={rescouts.items}
            entries={entries}
            corrections={corrections}
            canCancel={canCorrect}
          />
          {state.setAside.length > 0 && (
            <section aria-labelledby="rv-aside">
              <h2 id="rv-aside">Set aside</h2>
              <ul className="plain rv-list">
                {state.setAside.map((entry) => (
                  <li key={entry.id} className="rv-copy">
                    <div className="rv-copy-head">
                      <strong>
                        {entry.tbaMatchKey
                          ? matchLabel(entry.tbaMatchKey)
                          : "Unplaced match"}
                      </strong>
                      <span>{entry.scoutName || "Unnamed scout"}</span>
                      <span>Team {entry.teamNumber}</span>
                      <span className="secondary">{savedAt(entry)}</span>
                    </div>
                    {canCorrect && (
                      <div className="actions">
                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={() => act.run(entry, { setAside: false })}
                        >
                          Bring back
                        </button>
                      </div>
                    )}
                    <CorrectionDelivery entryId={entry.id} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {state.moved.length > 0 && (
            <section aria-labelledby="rv-moved">
              <h2 id="rv-moved">Moved</h2>
              <ul className="plain rv-list">
                {state.moved.map((entry) => (
                  <li key={entry.id} className="rv-copy">
                    <div className="rv-copy-head">
                      <strong>{scoutOf(entry)}</strong>
                      <span>
                        {`${placeText(entry.rawMatchKey, entry.rawStation)} to ${placeText(entry.tbaMatchKey, stationOfEntry(entry))}`}
                      </span>
                    </div>
                    {canCorrect && (
                      <div className="actions">
                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={() =>
                            act.run(entry, {
                              teamNumber: null,
                              station: null,
                              matchKey: null,
                            })
                          }
                        >
                          Move back
                        </button>
                      </div>
                    )}
                    <CorrectionDelivery entryId={entry.id} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {state.checked.length > 0 && (
            <section aria-labelledby="rv-checked">
              <h2 id="rv-checked">Team checked</h2>
              <ul className="plain rv-list">
                {state.checked.map(({ entry, team }) => (
                  <li key={entry.id} className="rv-copy">
                    <div className="rv-copy-head">
                      <strong>
                        {entry.tbaMatchKey
                          ? matchLabel(entry.tbaMatchKey)
                          : "Unplaced match"}
                      </strong>
                      <span>{entry.scoutName || "Unnamed scout"}</span>
                      <span>
                        {team === entry.teamNumber
                          ? `Team ${team}, kept`
                          : `Team ${entry.teamNumber}, counted for ${team}`}
                      </span>
                    </div>
                    {canCorrect && (
                      <div className="actions">
                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={() => act.run(entry, { teamNumber: null })}
                        >
                          Undo
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
