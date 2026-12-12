import { useEffect, useRef, useState } from "react";
import { useOutbox } from "../outbox/useOutbox";
import { DeliveryLine } from "../scout/ScoutForm";
import { TeamLink } from "../ui/TeamLink";
import {
  type Author,
  answers,
  applyDebrief,
  blockers,
  type Debrief,
  type DebriefPatch,
  emptyDebrief,
  isAnswered,
  maxQboxWhat,
  qboxAnswers,
  qboxOutcomes,
  qboxReasons,
  toggleBlocker,
} from "./model";
import { debriefPath, saveDebrief, useDebriefs } from "./useDebriefs";
import "./debrief.css";

const typingWaitMs = 800;

function Answers<T extends string>({
  name,
  value,
  disabled,
  onPick,
  options,
}: {
  name: string;
  value: string;
  disabled: boolean;
  onPick(answer: T): void;
  options: readonly T[];
}) {
  return (
    <fieldset className="chips">
      <legend className="sr-only">{name}</legend>
      {options.map((a) => (
        <button
          key={a}
          type="button"
          className="chip"
          aria-pressed={value === a}
          disabled={disabled}
          onClick={() => onPick(a)}
        >
          {a}
        </button>
      ))}
    </fieldset>
  );
}

export function DebriefCard({
  eventKey,
  matchId,
  label,
  partners,
  canEdit,
  signedIn,
  author,
}: {
  eventKey: string;
  matchId: string;
  label: string;
  partners: number[];
  canEdit: boolean;
  signedIn: boolean;
  author: Author;
}) {
  const feed = useDebriefs();
  const outbox = useOutbox();
  const stored =
    feed.items.find((d) => d.eventKey === eventKey && d.matchId === matchId) ??
    emptyDebrief(eventKey, matchId);
  const [draft, setDraft] = useState(stored);
  const latest = useRef(draft);
  const storedRef = useRef(stored);
  storedRef.current = stored;
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState<boolean | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (stored.updatedMs > latest.current.updatedMs) {
      latest.current = stored;
      setDraft(stored);
    }
  }, [stored]);

  const sent = outbox.find((i) => i.path === debriefPath(draft.id));
  const editable =
    canEdit && signedIn && author.uid !== "" && feed.ready && !feed.failed;

  const answer = async (patch: (base: Debrief) => DebriefPatch) => {
    const fresh = storedRef.current;
    const base =
      fresh.updatedMs > latest.current.updatedMs ? fresh : latest.current;
    const next = applyDebrief(base, patch(base), author, Date.now());
    latest.current = next;
    setDraft(next);
    setFailed(false);
    try {
      await saveDebrief(next, `Debrief for ${label}`);
    } catch {
      setFailed(true);
    }
  };

  const qbox = draft.qbox;
  const saveWhat = () => {
    clearTimeout(timer.current);
    if (typed === null) return;
    const what = typed;
    setTyped(null);
    void answer(() => ({ qbox: { what } }));
  };
  const typeWhat = (text: string) => {
    setTyped(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setTyped(null);
      void answer(() => ({ qbox: { what: text } }));
    }, typingWaitMs);
  };

  return (
    <section className="match-section">
      <details
        className="coach-view"
        open={opened ?? isAnswered(draft)}
        onToggle={(e) => setOpened(e.currentTarget.open)}
      >
        <summary>
          <h2>Drive coach's view, optional</h2>
          {isAnswered(draft) && <span className="secondary">Saved</span>}
        </summary>
        <div className="coach-body">
          <p className="secondary">
            Ask the drive coach after the match about what the stands cannot
            show: the plan and the partners at the driver station. Facts, not
            blame. The answers feed the next brief and the retrospective.
          </p>
          {!canEdit && (
            <p className="secondary">
              Only strategy leads and admins can write the debrief.
            </p>
          )}
          <fieldset className="debrief-q">
            <legend className="field-name">Did the plan work?</legend>
            <Answers
              options={answers}
              name="Did the plan work"
              value={draft.plan}
              disabled={!editable}
              onPick={(plan) => void answer(() => ({ plan }))}
            />
          </fieldset>
          <fieldset className="debrief-q">
            <legend className="field-name">
              What got in the way? Pick any.
            </legend>
            <div className="chips">
              {blockers.map((b) => (
                <button
                  key={b}
                  type="button"
                  className="chip"
                  aria-pressed={draft.blockers.includes(b)}
                  disabled={!editable}
                  onClick={() =>
                    void answer((base) => ({
                      blockers: toggleBlocker(base.blockers, b),
                    }))
                  }
                >
                  {b}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="debrief-q">
            <legend className="field-name">
              Did each partner do what they agreed?
            </legend>
            {partners.map((team) => (
              <div className="debrief-partner" key={team}>
                <TeamLink team={team} />
                <Answers
                  options={answers}
                  name={`Did ${team} follow the plan`}
                  value={draft.partners[team] ?? ""}
                  disabled={!editable}
                  onPick={(a) =>
                    void answer((base) => ({
                      partners: { ...base.partners, [team]: a },
                    }))
                  }
                />
              </div>
            ))}
          </fieldset>
          <fieldset className="debrief-q">
            <legend className="field-name">
              Did we go to the question box?
            </legend>
            <Answers
              name="Did we go to the question box"
              options={qboxAnswers}
              value={qbox?.went ?? ""}
              disabled={!editable}
              onPick={(went) => void answer(() => ({ qbox: { went } }))}
            />
            {qbox?.went === "Yes" && (
              <div className="debrief-qbox">
                <fieldset className="debrief-q">
                  <legend className="field-name">About what? Pick any.</legend>
                  <div className="chips">
                    {qboxReasons.map((r) => (
                      <button
                        key={r}
                        type="button"
                        className="chip"
                        aria-pressed={qbox.about.includes(r)}
                        disabled={!editable}
                        onClick={() =>
                          void answer((base) => {
                            const about = base.qbox?.about ?? [];
                            return {
                              qbox: {
                                about: about.includes(r)
                                  ? about.filter((x) => x !== r)
                                  : qboxReasons.filter(
                                      (x) => x === r || about.includes(x),
                                    ),
                              },
                            };
                          })
                        }
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label className="debrief-q">
                  <span className="field-name">What exactly?</span>
                  <input
                    className="input"
                    maxLength={maxQboxWhat}
                    readOnly={!editable}
                    value={typed ?? qbox.what}
                    onChange={(e) => typeWhat(e.target.value)}
                    onBlur={saveWhat}
                  />
                </label>
                <fieldset className="debrief-q">
                  <legend className="field-name">Outcome</legend>
                  <Answers
                    name="Question box outcome"
                    options={qboxOutcomes}
                    value={qbox.outcome}
                    disabled={!editable}
                    onPick={(outcome) =>
                      void answer(() => ({ qbox: { outcome } }))
                    }
                  />
                </fieldset>
              </div>
            )}
          </fieldset>
          {(sent || failed) && (
            <p className="match-delivery" role="status">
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
            </p>
          )}
          {feed.failed && (
            <p className="notice" role="status">
              Could not read the saved debrief. What shows may be out of date.
            </p>
          )}
        </div>
      </details>
    </section>
  );
}
