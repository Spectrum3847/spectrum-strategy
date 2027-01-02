import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { AnnounceSend } from "../announce/AnnounceSend";
import { groupPitDraft, pitDraft } from "../announce/drafts";
import { useAuth } from "../auth/AuthProvider";
import { canWrite, isLead } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { readCache } from "../data/cache";
import { configSeason, hasForm, recordSeason } from "../data/formConfig";
import type { PitEntry } from "../data/parse";
import { useFormConfig, usePitEntries } from "../data/useCollections";
import { useTbaEvent } from "../data/useTbaEvent";
import { startValues } from "../forms/config";
import { deleteFormEntry, useCanDelete } from "../forms/deleteEntry";
import {
  deliveryAt,
  persistForm,
  persistMerge,
  unsentCount,
} from "../forms/delivery";
import { formEntryDocument, pitAnswersMerge } from "../forms/document";
import { EntryForm } from "../forms/EntryForm";
import { ownPitEntry, pitEntriesFor } from "../forms/entries";
import { useIsLead, useSettled } from "../forms/hooks";
import { parseTeamParam } from "../forms/kinds";
import {
  FilterChips,
  ListHead,
  OpenTeam,
  teamsMessage,
} from "../forms/ListParts";
import { ModeTabs } from "../forms/ModeTabs";
import { NoForm } from "../forms/NoForm";
import { useMyTeam } from "../now/myTeam";
import { useOutbox } from "../outbox/useOutbox";
import { PhotoSaveNote, PhotoStrip } from "../photos/PhotoStrip";
import { useEntryPhotos } from "../photos/useEntryPhotos";
import type { ScoutConfig, Values } from "../scout/config";
import { TrainingWriteError, useTrainingSession } from "../training/session";
import { sectionsFor } from "../trex/assignments";
import { useTrexTables } from "../trex/useAssignments";
import { useTraits } from "../trex/useTraits";
import { DeleteButton } from "../ui/DeleteButton";
import { TeamLink } from "../ui/TeamLink";
import { useOnline } from "../ui/useOnline";
import { groupTeams, type PitGroup, pitTeams } from "./groups";
import type { MessageInput } from "./message";
import {
  countKinds,
  isDone,
  kindLabel,
  type PitStatus,
  pitStatus,
  shotsOf,
} from "./status";
import { finishedMarks, unsavedMarks } from "./tryLater";
import { useTryLater } from "./useTryLater";

type Filter = "todo" | "done" | "all";

const noKeys: string[] = [];

function TeamRow({
  status,
  name,
  saving,
  onTryLater,
}: {
  status: PitStatus;
  name: string;
  saving: boolean;
  onTryLater: (() => void) | null;
}) {
  const detail = [
    status.questions ? "Questions done" : "Questions not done",
    `Photos ${status.shots}/${shotsOf}`,
    status.flagged ? "a photo needs a retake" : "",
  ].filter((t) => t !== "");
  return (
    <li className="todo-row">
      <span className="todo-team">
        <TeamLink team={status.team} />
      </span>
      <Link className="todo-open" to={`/scout/pit/${status.team}`}>
        <span className="todo-name">{name}</span>
        <span className="todo-state" data-done={isDone(status)}>
          {kindLabel[status.kind]}
          {status.away ? ", try later" : ""}
          {saving && !isDone(status) ? ", saving" : ""}
        </span>
        <span className="todo-note secondary">
          {detail.join(", ")}
          {status.scouts.length > 0 ? `. ${status.scouts.join(", ")}` : ""}
        </span>
      </Link>
      {!isDone(status) && onTryLater && (
        <button
          type="button"
          className="btn todo-later"
          aria-pressed={status.away}
          aria-label={`Try team ${status.team} later${saving ? ", saving" : ""}`}
          onClick={onTryLater}
        >
          Try later
        </button>
      )}
    </li>
  );
}

function NotifyGroup({
  group,
  status,
}: {
  group: PitGroup;
  status: MessageInput;
}) {
  const why = useId();
  if (group.members.length === 0) {
    return (
      <div className="pit-notify">
        <button type="button" className="btn" disabled aria-describedby={why}>
          Notify this group
        </button>
        <span id={why} className="secondary">
          No one is in this group yet.
        </span>
      </div>
    );
  }
  return (
    <div className="pit-notify">
      <AnnounceSend
        label="Notify this group"
        sendLabel="Send to this group"
        build={(accounts) => groupPitDraft({ group, accounts, status })}
      />
    </div>
  );
}

function PracticeCard({ team }: { team: number }) {
  return (
    <section className="pit-group pit-practice">
      <h2 className="pit-group-head">
        Practice: our robot <span className="pit-you">not counted</span>
      </h2>
      <p className="secondary">
        {`Try the photos and the bumper check on team ${team}. Delete the practice photos when you are done.`}
      </p>
      <Link className="btn" to={`/scout/pit/${team}`}>
        {`Open team ${team}`}
      </Link>
    </section>
  );
}

export function PitListRoute() {
  const auth = useAuth();
  const roles = useRoles();
  const { eventKey, teams, status } = useTbaEvent();
  const feed = usePitEntries();
  const settled = useSettled(feed);
  const outbox = useOutbox();
  const online = useOnline();
  const navigate = useNavigate();
  const tables = useTrexTables();
  const traits = useTraits().list.traits;
  const later = useTryLater(eventKey);
  const { clear: clearMark } = later;
  const [filter, setFilter] = useState<Filter>("todo");
  const [markError, setMarkError] = useState<string | null>(null);
  const me = roles.status === "ready" ? roles.displayName : "";
  const lead = roles.status === "ready" && isLead(roles.roles);
  const writer = roles.status === "ready" && canWrite(roles.roles);
  const ours = useMyTeam();
  const numbers = useMemo(
    () =>
      pitTeams(
        teams.map((t) => t.number),
        ours,
      ),
    [teams, ours],
  );
  const names = useMemo(
    () => new Map(teams.map((t) => [t.number, t.nickname])),
    [teams],
  );
  const statuses = useMemo(
    () =>
      new Map(
        numbers.map((n) => [n, pitStatus(n, feed.items, eventKey, later.away)]),
      ),
    [numbers, feed.items, eventKey, later.away],
  );
  const grouping = useMemo(
    () =>
      groupTeams(
        sectionsFor(
          traits,
          tables.assignments.columns,
          tables.teamList.columns,
        ),
        numbers,
        me,
        ours,
      ),
    [tables.assignments, tables.teamList, traits, numbers, me, ours],
  );
  const blocks = useMemo(() => {
    if (grouping.groups.length === 0) {
      return [
        {
          name: "All teams",
          teams: numbers,
          mine: false,
          members: [],
          trait: null,
        },
      ];
    }
    return grouping.unassigned.length > 0
      ? [
          ...grouping.groups,
          {
            name: "Not in a group",
            teams: grouping.unassigned,
            mine: false,
            members: [],
            trait: null,
          },
        ]
      : grouping.groups;
  }, [grouping, numbers]);
  const saving = useMemo(
    () => unsavedMarks(outbox, eventKey),
    [outbox, eventKey],
  );
  const cleared = useRef(new Set<number>());
  useEffect(() => {
    for (const team of cleared.current) {
      if (!later.marks.some((m) => m.team === team))
        cleared.current.delete(team);
    }
    if (!lead || !settled || !later.ready) return;
    const done = finishedMarks(later.marks, (t) => {
      const s = statuses.get(t);
      return s !== undefined && isDone(s);
    });
    for (const team of done) {
      if (cleared.current.has(team)) continue;
      cleared.current.add(team);
      clearMark(team).catch(() => cleared.current.delete(team));
    }
  }, [later.marks, later.ready, clearMark, statuses, settled, lead]);

  function toggleLater(s: PitStatus) {
    setMarkError(null);
    (s.away ? later.clear(s.team) : later.mark(s.team)).catch((e: unknown) =>
      setMarkError(
        e instanceof TrainingWriteError
          ? "Training mode does not save try later marks."
          : "Could not save the mark. Try again.",
      ),
    );
  }

  const all = [...statuses.values()];
  const counts = countKinds(all);
  const showOf = (s: PitStatus) =>
    filter === "all" ? true : filter === "done" ? isDone(s) : !isDone(s);
  const message = {
    event: eventKey,
    at: new Date().toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    }),
    status: statuses,
  };

  return (
    <div className="forms-page">
      <ModeTabs />
      <ListHead
        title="Pit scouting"
        eventKey={eventKey}
        online={online}
        unsent={unsentCount(outbox, "pit")}
      />
      {auth.status === "signed-out" && (
        <p className="notice-soft">Sign in to see which teams are done.</p>
      )}
      {feed.failed && (
        <p className="notice" role="alert">
          Could not read the pit entries. The list may be incomplete.
        </p>
      )}
      {markError && (
        <p className="notice" role="alert">
          {markError}
        </p>
      )}
      {numbers.length === 0 ? (
        <p className="secondary">{teamsMessage(eventKey, status)}</p>
      ) : !settled ? (
        <p className="secondary">Loading the pit entries.</p>
      ) : (
        <>
          <p className="progress">
            {counts.both} of {counts.total} done
          </p>
          <p className="secondary">
            {`${kindLabel.questions} ${counts.questions}, ${kindLabel.photos} ${counts.photos}, ${kindLabel.none} ${counts.none}${counts.away > 0 ? `, try later ${counts.away}` : ""}`}
          </p>
          <FilterChips<Filter>
            label="Show teams"
            value={filter}
            onPick={setFilter}
            options={[
              { key: "todo", text: `Not done (${counts.total - counts.both})` },
              { key: "done", text: `Done (${counts.both})` },
              { key: "all", text: `All (${counts.total})` },
            ]}
          />
          {grouping.groups.length > 0 && (
            <div className="actions">
              {lead && (
                <AnnounceSend
                  label="Notify groups"
                  build={(accounts) =>
                    pitDraft({
                      groups: grouping.groups,
                      unassigned: grouping.unassigned,
                      accounts,
                      status: message,
                    })
                  }
                />
              )}
            </div>
          )}
          {blocks.map((block) => {
            const sts = block.teams.flatMap((t) => {
              const s = statuses.get(t);
              return s ? [s] : [];
            });
            const shown = sts.filter(showOf);
            const done = sts.filter(isDone).length;
            return (
              <section
                key={block.name}
                className="pit-group"
                aria-label={block.name}
                data-mine={block.mine}
              >
                <h2
                  className="pit-group-head"
                  hidden={grouping.groups.length === 0}
                >
                  {block.name}
                  {block.mine && <span className="pit-you">Your group</span>}
                </h2>
                {grouping.groups.length > 0 && (
                  <p className="secondary">
                    {done} of {sts.length} done
                  </p>
                )}
                {lead && grouping.groups.length > 0 && (
                  <NotifyGroup group={block} status={message} />
                )}
                {shown.length === 0 ? (
                  <p className="secondary">No teams in this list.</p>
                ) : (
                  <ul className="todo">
                    {shown.map((s) => (
                      <TeamRow
                        key={s.team}
                        status={s}
                        name={names.get(s.team) ?? ""}
                        saving={saving.has(s.team)}
                        onTryLater={writer ? () => toggleLater(s) : null}
                      />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
          {grouping.notes.length > 0 && (
            <ul className="plain secondary">
              {grouping.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </>
      )}
      <PracticeCard team={ours} />
      <OpenTeam onOpen={(team) => navigate(`/scout/pit/${team}`)} />
    </div>
  );
}

export function PitFormRoute() {
  const params = useParams();
  const team = parseTeamParam(params.team);
  if (team === null) {
    return (
      <div className="forms-page">
        <p className="notice">That is not a team number.</p>
        <Link className="btn" to="/scout/pit">
          Pit list
        </Link>
      </div>
    );
  }
  return (
    <PitFormFor key={`${team}/${params.id ?? ""}`} team={team} id={params.id} />
  );
}

function PitFormFor({ team, id }: { team: number; id: string | undefined }) {
  const auth = useAuth();
  const lead = useIsLead();
  const { eventKey } = useTbaEvent();
  const feed = usePitEntries();
  const settled = useSettled(feed);
  const [loaded, setLoaded] = useState<{
    uid: string | null;
    entry: PitEntry | null;
  } | null>(null);
  const season = loaded?.entry
    ? recordSeason(loaded.entry.eventKey)
    : configSeason(eventKey);
  const config = useFormConfig("pit", season);

  useEffect(() => {
    if (!settled || (loaded !== null && loaded.uid === auth.uid)) return;
    setLoaded({
      uid: auth.uid,
      entry:
        id === undefined
          ? ownPitEntry(feed.items, team, auth.uid, eventKey)
          : (feed.items.find((e) => e.id === id && e.teamNumber === team) ??
            null),
    });
  }, [settled, loaded, feed.items, team, id, auth.uid, eventKey]);

  const back = (
    <Link className="btn back" to="/scout/pit">
      Pit list
    </Link>
  );
  if (loaded === null) {
    return (
      <div className="forms-page">
        {back}
        <p className="secondary">Loading the saved answers.</p>
      </div>
    );
  }
  if (id !== undefined && loaded.entry === null) {
    return (
      <div className="forms-page">
        {back}
        <p className="notice">That entry was not found.</p>
      </div>
    );
  }
  if (loaded.entry && loaded.entry.authorUid !== auth.uid && !lead) {
    return (
      <div className="forms-page">
        {back}
        <p className="notice">
          Only {loaded.entry.scoutName || "its author"} or a lead can change
          this entry.
        </p>
      </div>
    );
  }
  if (!hasForm(config)) {
    return (
      <div className="forms-page">
        {back}
        <NoForm season={season} />
      </div>
    );
  }
  const formKey = JSON.stringify(
    config.sections.map((s) => [s.name, s.fields.map((f) => f.code)]),
  );
  return (
    <PitFormBody
      key={formKey}
      team={team}
      config={config}
      existing={loaded.entry}
      entries={feed.items}
      lead={lead}
    />
  );
}

function PitFormBody(props: {
  team: number;
  config: ScoutConfig;
  existing: PitEntry | null;
  entries: PitEntry[];
  lead: boolean;
}) {
  const { team, config, existing, entries, lead } = props;
  const { eventKey, teams } = useTbaEvent();
  const auth = useAuth();
  const navigate = useNavigate();
  const canDelete = useCanDelete(existing?.authorUid);
  const outbox = useOutbox();
  const online = useOnline();
  const [newId] = useState(() => crypto.randomUUID());
  const created = useRef(false);
  const id = existing?.id ?? newId;
  const draftKey = `ss.form.draft.pit.${eventKey}.${team}${existing ? `.${existing.id}` : ""}`;
  const [start] = useState(() => {
    const draft = readCache<Values>(draftKey);
    return {
      initial: startValues(config, existing?.fieldValues ?? null, draft),
      restored: draft !== null,
    };
  });
  const signedIn = auth.status === "signed-in" && auth.uid !== null;
  const name = teams.find((t) => t.number === team)?.nickname;
  const editingOther = existing !== null && existing.authorUid !== auth.uid;
  const others = pitEntriesFor(entries, team, eventKey).filter(
    (e) => e.id !== id && e.authorUid !== auth.uid,
  );

  const training = useTrainingSession() !== null;
  const photoEntry = pitEntriesFor(entries, team, eventKey)[0] ?? null;
  const eventTeams = useMemo(() => teams.map((t) => t.number), [teams]);
  const ours = useMyTeam();
  const practice = team === ours;
  const photos = useEntryPhotos(
    {
      entryId: photoEntry?.id ?? null,
      team,
      eventKey,
      teams: eventTeams,
    },
    photoEntry?.photoKeys ?? noKeys,
    photoEntry?.photoViews ?? undefined,
  );

  async function save(values: Values) {
    const stored = entries.find((e) => e.id === id);
    const label = `Pit, team ${team}`;
    if (existing || stored || created.current) {
      await persistMerge(
        "pit",
        id,
        pitAnswersMerge(
          config,
          values,
          (stored ?? existing)?.stampMs,
          new Date(),
        ),
        label,
      );
      return;
    }
    const uid = auth.uid;
    if (!uid) throw new Error("Not signed in");
    await persistForm(
      "pit",
      formEntryDocument({
        kind: "pit",
        id,
        team,
        eventKey,
        config,
        values,
        authorUid: uid,
        authorDisplayName: auth.displayName || "",
        now: new Date(),
        photoKeys: [],
      }),
      label,
    );
    created.current = true;
  }

  return (
    <EntryForm
      config={config}
      initial={start.initial}
      restored={start.restored}
      draftKey={draftKey}
      entryId={id}
      title={`Team ${team}`}
      {...(name ? { subtitle: name } : {})}
      back={{ to: "/scout/pit", label: "Pit list" }}
      status={[
        eventKey || "No event",
        ...(practice ? ["Practice: not counted"] : []),
        editingOther
          ? `Editing ${existing.scoutName || "another scout"}'s entry`
          : existing
            ? "Editing your saved entry"
            : "New entry",
      ]}
      signedIn={signedIn}
      online={online}
      unsent={unsentCount(outbox, "pit")}
      deliveryOf={(entry) => deliveryAt(outbox, "pit", entry)}
      save={save}
      savedTitle={`Team ${team} saved`}
      notice={
        others.length > 0 &&
        (lead ? (
          <div className="other-entries">
            <p className="notice-soft">
              Other scouts' entries for this team. A lead can correct them.
            </p>
            {others.map((e) => (
              <Link
                key={e.id}
                className="btn"
                to={`/scout/pit/${team}/${e.id}`}
              >
                Edit {e.scoutName || "another scout"}'s entry
              </Link>
            ))}
          </div>
        ) : (
          <p className="notice-soft">
            Also scouted by{" "}
            {others.map((e) => e.scoutName || "another scout").join(", ")}.
            Saving adds your own entry.
          </p>
        ))
      }
      savedNote={<PhotoSaveNote photos={photos} />}
      after={
        <>
          <PhotoStrip
            photos={photos}
            {...(training
              ? { blocked: "Training mode does not take photos." }
              : {})}
          />
          {existing && canDelete && (
            <DeleteButton
              what={`pit entry for team ${team}`}
              prompt={`Delete the pit entry for team ${team}? Its photos are deleted too.`}
              onConfirm={async () => {
                await deleteFormEntry(
                  "pit",
                  existing.id,
                  `Pit deleted, team ${team}`,
                  existing.photoKeys,
                );
                navigate("/scout/pit");
              }}
            />
          )}
        </>
      }
    />
  );
}
