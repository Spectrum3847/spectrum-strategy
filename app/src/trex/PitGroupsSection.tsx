import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { AnnounceSend } from "../announce/AnnounceSend";
import { groupsDraft } from "../announce/drafts";
import { usePitEntries } from "../data/useCollections";
import { useTbaEvent } from "../data/useTbaEvent";
import { FilterChips } from "../forms/ListParts";
import { useMyTeam } from "../now/myTeam";
import { useOutbox } from "../outbox/useOutbox";
import { dealTeams, groupTeams, pitTeams } from "../pit/groups";
import { isDone, pitStatus } from "../pit/status";
import type { Section } from "./assignments";
import { Badge } from "./TraitParts";
import { type Drafts, TraitsEditor, unsavedTraits } from "./TraitsEditor";
import { DeliveryLines, moveLimits, SectionEditor } from "./TrexEditor";
import { retiredTraits, traitColorSlot } from "./traitList";
import { useGroups } from "./useGroups";
import "./trex.css";

export type TrexView = "groups" | "traits";

const isTeam = (s: string) => /^\d{1,5}$/.test(s.trim());

function GroupCard({
  section,
  teams,
  slot,
  done,
  total,
  onEdit,
}: {
  section: Section;
  teams: string[];
  slot: number | null;
  done: number;
  total: number;
  onEdit(): void;
}) {
  return (
    <li className="trex-assign">
      <div className="trex-card-head">
        {slot !== null && <Badge label={section.name} slot={slot} />}
        <h3>{section.name || "Untitled"}</h3>
        <span className="secondary trex-pit-count">
          {`${done}/${total} pit done`}
        </span>
        <button
          type="button"
          className="btn trex-edit-btn"
          aria-label={`Edit ${section.name}`}
          onClick={onEdit}
        >
          Edit
        </button>
      </div>
      <p className="secondary">
        {section.scouters.length === 0
          ? "No one assigned yet"
          : section.scouters.join(", ")}
      </p>
      <p className="secondary">
        {teams.length === 0
          ? "No pit teams yet"
          : `Pit teams: ${teams.join(", ")}`}
      </p>
    </li>
  );
}

export function PitGroupsSection({
  view = "groups",
  onView = () => {},
}: {
  view?: TrexView;
  onView?(view: TrexView): void;
}) {
  const { teams, eventKey } = useTbaEvent();
  const groups = useGroups();
  const { tables, edits, sections, counts } = groups;
  const traits = groups.traitEdits.traits;
  const pit = usePitEntries();
  const outbox = useOutbox();
  const root = useRef<HTMLElement>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Drafts>({});
  const ours = useMyTeam();
  const numbers = useMemo(
    () =>
      pitTeams(
        teams.map((t) => t.number),
        ours,
      ),
    [teams, ours],
  );
  const grouping = groupTeams(sections, numbers, "", ours);
  const ready = edits.problem === null && edits.canSave;
  const retired = retiredTraits(traits);
  const unsaved = unsavedTraits(traits, drafts);
  useEffect(() => {
    if (view === "traits") root.current?.scrollIntoView?.({ block: "start" });
  }, [view]);
  const idOf = (s: Section, i: number) =>
    s.trait ?? `${s.assignmentKey}:${s.teamKey}:${i}`;

  const pitProgress = (s: Section) => {
    const own = [
      ...new Set(
        s.teams
          .filter(isTeam)
          .map(Number)
          .filter((n) => numbers.includes(n)),
      ),
    ];
    return {
      total: own.length,
      done: own.filter((n) => isDone(pitStatus(n, pit.items, eventKey))).length,
    };
  };

  const saveTyped = () => {
    const el = document.activeElement;
    if (el instanceof HTMLElement && root.current?.contains(el)) el.blur();
  };

  return (
    <section
      className="sched-groups"
      aria-labelledby="sched-groups-h"
      ref={root}
    >
      <h2 id="sched-groups-h">T-REx</h2>
      {groups.error && (
        <p className="notice" role="alert">
          {groups.error}
        </p>
      )}
      {!ready ? (
        <p className="secondary">
          {tables.failed
            ? "Could not read the T-REx groups."
            : tables.ready && edits.problem
              ? edits.problem
              : "Loading the groups. Sign in to edit them."}
        </p>
      ) : (
        <>
          <div className="trex-views">
            <FilterChips<TrexView>
              label="T-REx view"
              value={view}
              onPick={onView}
              options={[
                { key: "groups", text: "Groups & pit teams" },
                { key: "traits", text: "Traits & rating guide" },
              ]}
            />
            {grouping.groups.length > 0 && (
              <AnnounceSend
                label="Notify everyone"
                beforeOpen={saveTyped}
                build={(accounts) =>
                  groupsDraft({
                    groups: grouping.groups,
                    unassigned: grouping.unassigned,
                    traits,
                    accounts,
                    eventKey,
                  })
                }
              />
            )}
          </div>

          {view === "traits" ? (
            <>
              <p className="secondary">
                Traits are kept across events: what each looks for and what a 1,
                a 3 and a 5 look like. Each active trait is one group on the
                other view.
              </p>
              {unsaved.length > 0 && (
                <p className="notice-soft" role="status">
                  {`Notify everyone sends the saved text. Not saved yet: ${unsaved.map((t) => t.label).join(", ")}.`}
                </p>
              )}
              <TraitsEditor
                groups={groups}
                drafts={drafts}
                setDrafts={setDrafts}
              />
            </>
          ) : (
            <>
              <p className="secondary">
                Each group scouts its own pit teams. The pit list in Scout shows
                a status board by group, with each scouter's own group first.
                Each change is saved as you make it.
              </p>
              {grouping.unassigned.length > 0 && sections.length > 0 && (
                <p className="notice-soft">
                  {`Not in any group: ${grouping.unassigned.join(", ")}.`}
                </p>
              )}
              {grouping.notes.map((n) => (
                <p key={n} className="notice-soft">
                  {n}
                </p>
              ))}
              <div className="trex-toolbar">
                {sections.length > 0 && numbers.length > 0 && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      void edits.save("teamList", (columns) =>
                        dealTeams(columns, sections, numbers, () =>
                          crypto.randomUUID(),
                        ),
                      )
                    }
                  >
                    Split the event's teams evenly
                  </button>
                )}
                <button
                  type="button"
                  className="btn"
                  onClick={() => onView("traits")}
                >
                  Edit traits
                </button>
                <Link className="btn" to="/scout/pit">
                  Pit status
                </Link>
              </div>
              {sections.length === 0 ? (
                <p className="secondary">
                  No T-REx traits yet. Add one in Traits & rating guide.
                </p>
              ) : (
                <ul className="plain trex-assigns">
                  {sections.map((s, i) => {
                    const id = idOf(s, i);
                    return editing === id ? (
                      <SectionEditor
                        key={id}
                        section={s}
                        {...moveLimits(sections, i)}
                        groups={groups}
                        membersOnly
                        onDone={() => setEditing(null)}
                      />
                    ) : (
                      <GroupCard
                        key={id}
                        section={s}
                        teams={s.teams.filter(
                          (t) => !(isTeam(t) && Number(t) === ours),
                        )}
                        slot={
                          s.trait === null
                            ? null
                            : traitColorSlot(traits, s.trait)
                        }
                        {...pitProgress(s)}
                        onEdit={() => setEditing(id)}
                      />
                    );
                  })}
                </ul>
              )}
              {retired.length > 0 && (
                <p className="secondary trex-retired">
                  {`Retired traits (no group): ${retired.map((t) => `${t.label} (${counts.get(t.key) ?? 0})`).join(", ")}. Restore them in Traits & rating guide.`}
                </p>
              )}
              <DeliveryLines outbox={outbox} />
            </>
          )}
        </>
      )}
    </section>
  );
}
