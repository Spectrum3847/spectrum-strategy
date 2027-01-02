import { Link } from "react-router";
import { matchLabel, matchOrder, matchPath } from "../data/matchKey";
import { type NoShow, noShowText } from "../data/noShows";
import { useNoShows } from "../data/useNoShows";
import { useTbaEvent } from "../data/useTbaEvent";
import { useMyTeam } from "../now/myTeam";
import { useScoutData } from "../scout/ScoutData";
import { TeamLink } from "../ui/TeamLink";
import { NoShowWhy } from "./NoShowReason";
import "../team/team.css";

const readFailed = (
  <p className="notice-soft" role="status">
    No-show reasons could not be read, so some may be missing.
  </p>
);

function MatchName({ item }: { item: NoShow }) {
  return item.link ? (
    <Link className="link-btn" to={matchPath(item.link)}>
      {item.label}
    </Link>
  ) : (
    <strong>{item.label}</strong>
  );
}

export function TeamNoShows({
  team,
  eventKey,
  matches,
}: {
  team: number;
  eventKey: string;
  matches: number;
}) {
  const noShows = useNoShows(eventKey);
  const mine = noShows.items.filter((i) => i.team === team);
  if (mine.length === 0) return null;
  return (
    <section className="team-section" aria-labelledby="team-noshows">
      <h2 id="team-noshows">No-shows</h2>
      <p className="secondary">{`${mine.length} of ${matches} scouted matches`}</p>
      {noShows.failed && readFailed}
      <ul className="team-list">
        {mine.map((item) => (
          <li key={item.at}>
            <MatchName item={item} />
            <NoShowWhy
              item={item}
              eventKey={eventKey}
              canEdit={noShows.canEdit}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function NoShowPrep({
  matchKey,
  red,
  blue,
}: {
  matchKey: string;
  red: number[];
  blue: number[];
}) {
  const { eventKey } = useScoutData();
  const us = useMyTeam();
  const noShows = useNoShows(eventKey);
  if (us === null || (!red.includes(us) && !blue.includes(us))) return null;
  const [partners, opponents] = red.includes(us) ? [red, blue] : [blue, red];
  const before = noShows.items.filter((i) => i.order < matchOrder(matchKey));
  const of = (team: number) => before.filter((i) => i.team === team);
  const check = partners.filter((t) => t !== us && of(t).length > 0);
  const watch = opponents.filter((t) => of(t).length > 0);
  if (check.length === 0 && watch.length === 0) return null;
  const label = matchLabel(matchKey);
  return (
    <div className="notice-soft">
      {noShows.failed && readFailed}
      {check.map((team) => (
        <div key={team}>
          <p>
            <strong>
              Check on <TeamLink team={team} /> before {label}
            </strong>
            . It was a no-show earlier. Is the robot ready, and can we help?
          </p>
          <ul className="team-list">
            {of(team).map((item) => (
              <li key={item.at}>
                <MatchName item={item} />
                <NoShowWhy
                  item={item}
                  eventKey={eventKey}
                  canEdit={noShows.canEdit}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
      {watch.length > 0 && (
        <p className="secondary">
          {`Opponents with an earlier no-show: ${watch
            .map(
              (team) =>
                `${team} (${of(team)
                  .map((i) =>
                    i.why ? `${i.label}, ${noShowText(i.why)}` : i.label,
                  )
                  .join("; ")})`,
            )
            .join(", ")}.`}
        </p>
      )}
    </div>
  );
}

export function NoShowList() {
  const { eventKey } = useScoutData();
  const us = useMyTeam();
  const tba = useTbaEvent();
  const noShows = useNoShows(eventKey);
  const items = [...noShows.items].sort(
    (a, b) => b.order - a.order || a.team - b.team,
  );
  const teams = new Set(items.map((i) => i.team)).size;
  const unexplained = items.filter((i) => !i.why).length;
  const next = (team: number) => {
    if (us === null || team === us) return "";
    const match = tba.matches.find((m) => {
      const all = [...m.red, ...m.blue];
      return m.redScore === null && all.includes(us) && all.includes(team);
    });
    if (!match) return "";
    const partner = match.red.includes(us) === match.red.includes(team);
    return `${partner ? "Our partner" : "Against us"} in ${matchLabel(match.key)}`;
  };
  return (
    <div className="db-body">
      <p className="secondary">
        Every match at the event, not only ours. It only knows the matches
        scouts marked.
      </p>
      {noShows.failed && readFailed}
      {items.length === 0 ? (
        <p className="secondary" role="status">
          No scout has marked a no-show at this event.
        </p>
      ) : (
        <>
          <p className="secondary">{`No-shows: ${items.length}. Teams: ${teams}. Without a reason: ${unexplained}.`}</p>
          <ul className="team-list">
            {items.map((item) => (
              <li key={`${item.team} ${item.at}`}>
                <TeamLink team={item.team} /> <MatchName item={item} />{" "}
                <span className="secondary">{next(item.team)}</span>
                <NoShowWhy
                  item={item}
                  eventKey={eventKey}
                  canEdit={noShows.canEdit}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
