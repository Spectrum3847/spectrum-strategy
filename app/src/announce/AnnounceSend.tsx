import { useRef, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { useTbaEvent } from "../data/useTbaEvent";
import type { OutboxItem } from "../outbox/outbox";
import { useOutbox } from "../outbox/useOutbox";
import { useProfiles } from "../users/useProfiles";
import { Dialog } from "./Dialog";
import type { Account } from "./drafts";
import type { Draft } from "./model";
import { sendDraft } from "./send";

export function sentSummary(outbox: readonly OutboxItem[], ids: string[]) {
  const mine = outbox.filter((i) => ids.some((id) => i.path.endsWith(id)));
  const inDatabase =
    ids.length -
    mine.length +
    mine.filter((i) => i.status === "in-database").length;
  const refused = mine.filter((i) => i.status === "refused").length;
  return {
    inDatabase,
    refused,
    waiting: ids.length - inDatabase - refused,
    total: ids.length,
  };
}

export function Preview({ draft }: { draft: Draft }) {
  const shown = draft.audiences.slice(0, draft.exampleLimit);
  const more = draft.audiences.length - shown.length;
  return (
    <div className="announce-preview">
      {shown.map((a, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: two audiences can share a name
        <section key={`${a.group}:${i}`} className="announce-aud">
          <h3>{a.group}</h3>
          {a.uids.length === 0 ? (
            <p className="notice-soft">
              No member is matched to an account, so this message is not sent.
            </p>
          ) : (
            <p className="secondary">
              {a.uids.length === 1 ? "1 account" : `${a.uids.length} accounts`}
            </p>
          )}
          {a.unmatched.length > 0 && (
            <p className="notice-soft">
              {`No single account named ${a.unmatched.join(", ")}. They get the general message.`}
            </p>
          )}
          <p className="announce-text">{a.text}</p>
        </section>
      ))}
      {more > 0 && (
        <p className="secondary">
          {`${more} more ${more === 1 ? "person gets" : "people get"} their own text, written the same way.`}
        </p>
      )}
      {draft.notes?.map((n) => (
        <p key={n} className="notice-soft">
          {n}
        </p>
      ))}
      {draft.general.trim() !== "" && (
        <section className="announce-aud">
          <h3>{draft.audiences.length > 0 ? "Everyone else" : "Everyone"}</h3>
          <p className="announce-text">{draft.general}</p>
        </section>
      )}
    </div>
  );
}

export function AnnounceSend({
  label,
  build,
  className = "btn",
  sendLabel = "Send to everyone",
  beforeOpen,
}: {
  label: string;
  build(accounts: Account[]): Draft;
  className?: string;
  sendLabel?: string;
  beforeOpen?(): void;
}) {
  const auth = useAuth();
  const { eventKey } = useTbaEvent();
  const profiles = useProfiles(0);
  const outbox = useOutbox();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [ids, setIds] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const latest = useRef({ build, profiles });
  latest.current = { build, profiles };
  const show = () => {
    const accounts = latest.current.profiles.items
      .filter((p) => p.canonicalUid === null)
      .map((p) => ({ uid: p.uid, displayName: p.displayName }));
    setDraft(latest.current.build(accounts));
    setIds(null);
    setError("");
  };
  const open = () => {
    if (!beforeOpen) return show();
    beforeOpen();
    setTimeout(show, 0);
  };
  const close = () => setDraft(null);

  async function send() {
    if (!draft || auth.uid === null) {
      setError("Sign in again to send.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      setIds(
        await sendDraft(draft, {
          eventKey,
          sender: { uid: auth.uid, displayName: auth.displayName ?? "" },
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send.");
    } finally {
      setBusy(false);
    }
  }

  const summary = ids ? sentSummary(outbox, ids) : null;
  const nobody =
    draft !== null &&
    draft.general.trim() === "" &&
    draft.audiences.every((a) => a.uids.length === 0);

  return (
    <>
      <button type="button" className={className} onClick={open}>
        {label}
      </button>
      {draft && (
        <Dialog title={draft.title} onClose={close}>
          <p className="secondary">
            {ids
              ? "Sent. Members see it in the bell and as a banner."
              : "This is what people get. Check it, then send."}
          </p>
          <Preview draft={draft} />
          {error && (
            <p className="notice" role="alert">
              {error}
            </p>
          )}
          {summary && (
            <p className="secondary" role="status">
              {summary.refused > 0
                ? `${summary.refused} of ${summary.total} refused by the database.`
                : summary.waiting > 0
                  ? `${summary.inDatabase} of ${summary.total} in the database. The rest is on this device and sends when it can.`
                  : `All ${summary.total} in the database.`}
            </p>
          )}
          <div className="actions">
            {!ids && (
              <button
                type="button"
                className="btn primary"
                disabled={busy || nobody || auth.uid === null}
                onClick={() => void send()}
              >
                {sendLabel}
              </button>
            )}
            <button
              type="button"
              className="btn"
              data-autofocus
              onClick={close}
            >
              {ids ? "Done" : "Cancel"}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
