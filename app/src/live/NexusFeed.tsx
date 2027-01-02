import { Section } from "../now/sections";
import { TeamLink } from "../ui/TeamLink";
import { useLive } from "./useLive";
import "./live.css";

export function NexusFeed() {
  const { snapshot } = useLive();
  if (!snapshot) return null;
  const { announcements, partsRequests } = snapshot;
  if (announcements.length === 0 && partsRequests.length === 0) return null;
  return (
    <Section id="nexus-h" title="From the event">
      {announcements.length > 0 && (
        <>
          <h3>Announcements</h3>
          <ul className="plain live-feed">
            {announcements.map((a) => (
              <li key={a.id || a.text}>{a.text}</li>
            ))}
          </ul>
        </>
      )}
      {partsRequests.length > 0 && (
        <>
          <h3>Parts requests</h3>
          <ul className="plain live-feed">
            {partsRequests.map((r) => (
              <li key={r.id || r.text}>
                {r.team !== null && <TeamLink team={r.team} />}
                <span>{r.text}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="secondary">
        From{" "}
        <a href="https://frc.nexus" target="_blank" rel="noreferrer">
          FRC Nexus
        </a>
        .
      </p>
    </Section>
  );
}
