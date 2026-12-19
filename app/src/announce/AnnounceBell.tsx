import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { isLead } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { formatTime } from "../now/matches";
import { notificationPermission, requestPermission } from "../push/client";
import { AnnounceSend } from "./AnnounceSend";
import { Dialog } from "./Dialog";
import { noteDraft } from "./drafts";
import { closeInbox, openInbox, useInboxOpen } from "./inboxState";
import { limits, type Received } from "./model";
import { useAnnouncementAlerts } from "./useAlerts";
import { markRead, useInbox } from "./useAnnouncements";
import "./announce.css";

export function BellIcon() {
  return (
    <svg
      className="announce-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4" />
    </svg>
  );
}

const when = (iso: string) => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? "" : formatTime(ms / 1000, new Date());
};

function Item({ item, fresh }: { item: Received; fresh: boolean }) {
  return (
    <li className="announce-item" data-fresh={fresh}>
      <div className="announce-meta">
        <strong>{item.title}</strong>
        {fresh && <span className="announce-new">New</span>}
        <span className="secondary">
          {[
            item.group && `For ${item.group}`,
            item.authorName,
            when(item.updatedAt),
          ]
            .filter(Boolean)
            .join(", ")}
        </span>
      </div>
      <p className="announce-text">{item.text}</p>
      {item.href !== "" && (
        <Link className="btn" to={item.href} onClick={closeInbox}>
          Open
        </Link>
      )}
    </li>
  );
}

function NewNote({ onDone }: { onDone(): void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const ready = title.trim() !== "" && text.trim() !== "";
  return (
    <form
      className="announce-new-form"
      onSubmit={(e) => {
        e.preventDefault();
      }}
    >
      <label className="field-name" htmlFor="announce-title">
        Title
      </label>
      <input
        id="announce-title"
        className="input"
        maxLength={limits.title}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <label className="field-name" htmlFor="announce-text">
        Message
      </label>
      <textarea
        id="announce-text"
        className="input"
        rows={4}
        maxLength={limits.text}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="actions">
        {ready && (
          <AnnounceSend
            label="Preview and send"
            className="btn primary"
            build={() => noteDraft(title.trim(), text.trim())}
          />
        )}
        <button type="button" className="btn" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function NotifyPrompt() {
  const [permission, setPermission] = useState(notificationPermission);
  const [message, setMessage] = useState("");
  if (permission === "granted" || permission === "unsupported") return null;
  if (permission === "denied") {
    return (
      <p className="notice-soft">
        Notifications are blocked for this app. Allow them in your browser or
        device settings.
      </p>
    );
  }
  return (
    <div className="notice-soft announce-notify">
      <strong>Get these as notifications</strong>
      <button
        type="button"
        className="btn primary"
        onClick={async () => {
          const result = await requestPermission();
          setPermission(notificationPermission());
          setMessage(result.ok ? "" : result.message);
        }}
      >
        Turn on
      </button>
      {message !== "" && <p role="status">{message}</p>}
    </div>
  );
}

function Inbox() {
  const roles = useRoles();
  const { received, unread } = useInbox();
  const [fresh, setFresh] = useState(() => new Set(unread.map((u) => u.batch)));
  const [writing, setWriting] = useState(false);
  const lead = roles.status === "ready" && isLead(roles.roles);

  const batches = received.map((r) => r.batch).join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: batches stands for received
  useEffect(() => {
    if (unread.length > 0) {
      setFresh((had) => new Set([...had, ...unread.map((u) => u.batch)]));
    }
    if (received.length > 0) markRead(received.map((r) => r.batch));
  }, [batches]);

  return (
    <Dialog title="Announcements" onClose={closeInbox} lockBackdrop={writing}>
      {lead && !writing && (
        <div className="actions">
          <button
            type="button"
            className="btn"
            onClick={() => setWriting(true)}
          >
            New
          </button>
        </div>
      )}
      {writing && <NewNote onDone={() => setWriting(false)} />}
      <NotifyPrompt />
      {received.length === 0 ? (
        <p className="secondary">No announcements yet.</p>
      ) : (
        <ul className="plain announce-list">
          {received.map((r) => (
            <Item key={r.batch} item={r} fresh={fresh.has(r.batch)} />
          ))}
        </ul>
      )}
    </Dialog>
  );
}

export function AnnounceBell() {
  const { unread } = useInbox();
  useAnnouncementAlerts();
  const open = useInboxOpen();
  const button = useRef<HTMLButtonElement>(null);
  const count = unread.length;
  return (
    <>
      <button
        ref={button}
        type="button"
        className="announce-bell"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          count > 0 ? `Announcements, ${count} unread` : "Announcements"
        }
        onClick={openInbox}
      >
        <BellIcon />
        {count > 0 && (
          <span className="announce-count" aria-hidden="true">
            {count}
          </span>
        )}
      </button>
      {open && <Inbox />}
    </>
  );
}
