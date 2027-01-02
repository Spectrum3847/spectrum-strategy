import { noFacts, type TeamFacts } from "./facts";
import {
  currentOf,
  type Filter,
  listSize,
  needsLook,
  type Suggestion,
  shown,
  spotSlack,
} from "./insights";
import type { Layout } from "./pickList";
import { Tiebreakers } from "./Tiebreakers";

const filters: [Filter, string][] = [
  ["look", "Need a look"],
  ["unranked", "Not ranked"],
  ["all", "All"],
];

export function Insights({
  layout,
  list,
  facts,
  rounds,
  filter,
  onFilter,
  confirming,
  onConfirming,
  onSelect,
  onMove,
  onUseAll,
}: {
  layout: Layout;
  list: Suggestion[];
  facts: Map<number, TeamFacts>;
  rounds: number;
  filter: Filter;
  onFilter(filter: Filter): void;
  confirming: boolean;
  onConfirming(confirming: boolean): void;
  onSelect(team: number): void;
  onMove(s: Suggestion): void;
  onUseAll(): void;
}) {
  const name = (tier: number) => layout.tiers[tier]?.name ?? "";
  const visible = shown(list, layout, filter);
  const count = (f: Filter) => shown(list, layout, f).length;
  return (
    <div className="pick-insights">
      <p className="secondary">
        {`Where each of the top ${listSize(rounds)} teams should go and why. The first tier goes by 1st-pick value, the rest by 2nd-pick value. Advice only: you decide.`}
      </p>
      {list.length === 0 ? (
        <p className="secondary">
          No team has enough scouted matches for a suggestion yet.
        </p>
      ) : (
        <>
          <fieldset className="chips" aria-label="Show">
            {filters.map(([id, label]) => (
              <button
                type="button"
                className="chip"
                key={id}
                aria-pressed={filter === id}
                onClick={() => onFilter(id)}
              >
                {`${label} (${count(id)})`}
              </button>
            ))}
          </fieldset>
          {confirming ? (
            <fieldset className="pick-confirm">
              <legend className="sr-only">Use all suggestions</legend>
              <p>
                {`Replace the list with the ${list.length} suggested teams? Do not pick stays. Gaps and teams with no suggestion leave the list.`}
              </p>
              <div className="actions">
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    onUseAll();
                    onConfirming(false);
                  }}
                >
                  Use suggestions
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => onConfirming(false)}
                >
                  Cancel
                </button>
              </div>
            </fieldset>
          ) : (
            <button
              type="button"
              className="btn"
              onClick={() => onConfirming(true)}
            >
              Use all suggestions
            </button>
          )}
          {visible.length === 0 ? (
            <p className="secondary" role="status">
              {filter === "look"
                ? `Every team is where the suggestions put it, within ${spotSlack} spots.`
                : "No teams here."}
            </p>
          ) : (
            <ol className="plain pick-insight-list">
              {visible.map((s) => {
                const now = currentOf(layout, s.team);
                const off = needsLook(s, now);
                const summary = facts.get(s.team)?.summary;
                const said = [
                  summary?.trend?.line.text,
                  ...(summary?.strengths.slice(0, 2).map((l) => l.text) ?? []),
                  ...(summary?.concerns.slice(0, 2).map((l) => l.text) ?? []),
                ].filter((t): t is string => !!t);
                return (
                  <li className="pick-insight" key={s.team}>
                    <div className="pick-main">
                      <button
                        type="button"
                        className="btn"
                        aria-label={`Details for ${s.team}`}
                        onClick={() => onSelect(s.team)}
                      >
                        {s.team}
                      </button>
                      <p className="pick-insight-spot">
                        <strong>{`${name(s.tier)} #${s.pos}`}</strong>
                        <span className="secondary">
                          {now
                            ? `now ${name(now.tier)} #${now.spot}`
                            : "now not ranked"}
                        </span>
                      </p>
                      {off ? (
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Move ${s.team} to ${name(s.tier)} #${s.pos}`}
                          onClick={() => onMove(s)}
                        >
                          Move
                        </button>
                      ) : (
                        <span className="secondary">In place</span>
                      )}
                    </div>
                    <p className="pick-insight-why">{s.reason}</p>
                    <Tiebreakers
                      facts={facts.get(s.team) ?? noFacts}
                      slot={s.slot}
                    />
                    {said.map((t) => (
                      <p className="secondary" key={t}>
                        {t}
                      </p>
                    ))}
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
