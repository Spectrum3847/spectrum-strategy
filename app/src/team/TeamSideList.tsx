import { useEffect, useMemo, useRef } from "react";
import { Link } from "react-router";
import { ofSeason } from "../data/formConfig";
import { usePitEntries } from "../data/useCollections";
import { hasGameRules } from "../settings/events";
import { newestPit } from "../teams/compare";
import { evaluateFilters } from "../teams/filters";
import { useTeamData } from "../teams/useTeamData";
import { maxFlags, sideItems } from "./sideList";

export function TeamSideList({ current }: { current: number }) {
  const { config, eventKey, rows, entries } = useTeamData();
  const pit = usePitEntries();
  const results = useMemo(
    () =>
      evaluateFilters({
        config,
        teams: hasGameRules(eventKey) ? rows.map((r) => r.team) : [],
        entries: entries.items,
        pit: newestPit(ofSeason(pit.items, eventKey)),
      }),
    [config, eventKey, rows, entries.items, pit.items],
  );
  const items = useMemo(() => sideItems(rows, results), [rows, results]);
  const list = useRef<HTMLOListElement>(null);
  const listed = items.some((i) => i.team === current);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `listed` and `current` are the triggers.
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!box || !row) return;
    box.scrollTop = row.offsetTop - (box.clientHeight - row.offsetHeight) / 2;
  }, [current, listed]);

  return (
    <aside className="team-side" aria-label="Event teams">
      <p className="label">Event teams, by scouted score else EPA</p>
      {items.length === 0 ? (
        <p className="secondary">No event teams yet.</p>
      ) : (
        <ol className="team-side-list" ref={list}>
          {items.map((item) => (
            <li key={item.team}>
              <Link
                className="team-side-row"
                to={`/teams/${item.team}`}
                aria-current={item.team === current ? "page" : undefined}
              >
                <span className="team-side-place">{item.place}</span>
                <strong className="team-side-number">{item.team}</strong>
                <span
                  className="team-side-flags secondary"
                  title={item.flags.join(", ")}
                >
                  {item.flags.slice(0, maxFlags).join(" · ")}
                </span>
                <span className="team-side-headline">{item.headline}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
