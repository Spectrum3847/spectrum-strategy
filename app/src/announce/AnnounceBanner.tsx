import { Link } from "react-router";
import { BellIcon } from "./AnnounceBell";
import { openInbox } from "./inboxState";
import { markRead, useInbox } from "./useAnnouncements";
import "./announce.css";

export function AnnounceBanner() {
  const { unread } = useInbox();
  const item = unread[0];
  if (!item) return null;
  const more = unread.length - 1;
  return (
    <section className="announce-banner" aria-label="New announcement">
      <div className="announce-banner-head">
        <BellIcon />
        <strong>{item.title}</strong>
        {item.group && <span className="secondary">For {item.group}</span>}
      </div>
      <p className="announce-text">{item.text}</p>
      <div className="actions">
        {item.href !== "" && (
          <Link
            className="btn primary"
            to={item.href}
            onClick={() => markRead([item.batch])}
          >
            Open
          </Link>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => markRead([item.batch])}
        >
          Dismiss
        </button>
        <button type="button" className="btn" onClick={openInbox}>
          {more > 0 ? `Open inbox, ${more} more` : "Open inbox"}
        </button>
      </div>
    </section>
  );
}
