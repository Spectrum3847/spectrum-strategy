import { useState } from "react";
import { Dialog } from "../announce/Dialog";
import { useAuth } from "../auth/AuthProvider";
import { useRoles } from "../auth/rolesContext";
import {
  maxNoteLength,
  type NoShow,
  type NoShowCause,
  type NoShowDraft,
  type NoShowReason,
  newNoShowReason,
  noShowPath,
  noShowReasons,
  noShowText,
} from "../data/noShows";
import { removeNoShowReason, saveNoShowReason } from "../data/useNoShows";
import { useOutbox } from "../outbox/useOutbox";
import { SaveState } from "../ui/SaveState";

function ReasonForm({
  item,
  onSave,
  onRemove,
  onClose,
}: {
  item: NoShow;
  onSave(reason: NoShowCause | null, note: string): void;
  onRemove: (() => void) | null;
  onClose(): void;
}) {
  const [reason, setReason] = useState(item.why?.reason ?? null);
  const [note, setNote] = useState(item.why?.note ?? "");
  return (
    <Dialog
      title={`Why ${item.team} was a no-show in ${item.label}`}
      lockBackdrop
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave(reason, note);
        }}
      >
        <fieldset className="match-field">
          <legend className="field-name">Reason</legend>
          <div className="chips">
            {(Object.keys(noShowReasons) as NoShowCause[]).map((key) => (
              <button
                key={key}
                type="button"
                className="chip"
                aria-pressed={reason === key}
                onClick={() => setReason(reason === key ? null : key)}
              >
                {noShowReasons[key]}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="match-field">
          <span className="field-name">Note</span>
          <input
            className="input"
            value={note}
            maxLength={maxNoteLength}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <p className="secondary">Pick a reason, write a note, or both.</p>
        <div className="actions">
          <button
            type="submit"
            className="btn primary"
            disabled={reason === null && note.trim() === ""}
          >
            Save
          </button>
          {onRemove && (
            <button type="button" className="btn" onClick={onRemove}>
              Remove reason
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

export function NoShowWhy({
  item,
  eventKey,
  canEdit,
}: {
  item: NoShow;
  eventKey: string;
  canEdit: boolean;
}) {
  const auth = useAuth();
  const roles = useRoles();
  const outbox = useOutbox();
  const [open, setOpen] = useState(false);
  const [removed, setRemoved] = useState<NoShowReason[]>([]);
  const [touched, setTouched] = useState(false);
  const [failed, setFailed] = useState(false);
  const { why } = item;
  const paths = (
    !why && removed.length > 0 ? removed.map((d) => d.id) : [item.id]
  ).map(noShowPath);
  const writes = outbox.filter((i) => paths.includes(i.path));
  const sent = writes.find((i) => i.status !== "in-database") ?? writes[0];
  const [shown] = removed;

  const draft = (
    reason: NoShowCause | null,
    note: string,
    matchKey = item.matchKey,
  ): NoShowDraft =>
    newNoShowReason({
      eventKey,
      matchKey,
      team: item.team,
      reason,
      note,
      uid: (auth.status === "signed-in" && auth.uid) || "",
      name: (roles.status === "ready" && roles.displayName) || "",
    });
  const run = async (write: Promise<void>) => {
    setOpen(false);
    setTouched(true);
    setFailed(false);
    try {
      await write;
    } catch {
      setFailed(true);
    }
  };
  const match = `${item.team} in ${item.label}`;

  return (
    <div className="noshow">
      <p>
        {why ? (
          noShowText(why)
        ) : (
          <span className="secondary">No reason yet</span>
        )}
        {why?.authorDisplayName && (
          <span className="secondary">{`, noted by ${why.authorDisplayName}`}</span>
        )}
      </p>
      {canEdit && (
        <div className="actions">
          <button
            type="button"
            className="btn"
            aria-label={`${why ? "Edit" : "Add"} reason: ${match} no-show`}
            onClick={() => setOpen(true)}
          >
            {why ? "Edit reason" : "Add reason"}
          </button>
        </div>
      )}
      {shown && !why && (
        <div className="notice-soft" role="status">
          <p>Reason removed.</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setRemoved([]);
              void run(
                saveNoShowReason(
                  draft(shown.reason, shown.note, shown.matchKey),
                ),
              );
            }}
          >
            Undo
          </button>
        </div>
      )}
      <SaveState
        sent={touched || sent?.status !== "in-database" ? sent : undefined}
        failed={failed}
        signedIn={auth.status === "signed-in"}
      />
      {open && (
        <ReasonForm
          item={item}
          onClose={() => setOpen(false)}
          onSave={(reason, note) => {
            setRemoved([]);
            void run(saveNoShowReason(draft(reason, note)));
          }}
          onRemove={
            why
              ? () => {
                  setRemoved(item.docs);
                  void run(
                    Promise.all(item.docs.map(removeNoShowReason)).then(
                      () => {},
                    ),
                  );
                }
              : null
          }
        />
      )}
    </div>
  );
}
