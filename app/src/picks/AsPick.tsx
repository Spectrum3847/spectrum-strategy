import { formatStat } from "../team/format";
import type { TeamFacts } from "./facts";
import { Fact } from "./parts";
import { Tiebreakers } from "./Tiebreakers";
import { tiebreakers } from "./tiebreakers";
import { minMatches, slotValue, weightsFor } from "./value";
import "./picks.css";

export function AsPick({
  facts,
  season,
}: {
  facts: TeamFacts;
  season: number | null;
}) {
  const first = slotValue(facts, "first", season);
  const second = slotValue(facts, "second", season);
  if (first === null || second === null) {
    if (tiebreakers(facts).length === 0) return null;
    const scouted = facts.played ?? facts.matches ?? 0;
    return (
      <section className="team-section" aria-labelledby="team-as-pick">
        <h2 id="team-as-pick">As a pick</h2>
        <p className="secondary">
          Pick values show after {minMatches} scouted matches ({scouted} so
          far).
        </p>
        <Tiebreakers facts={facts} />
      </section>
    );
  }
  return (
    <section className="team-section" aria-labelledby="team-as-pick">
      <h2 id="team-as-pick">As a pick</h2>
      <dl className="pick-fact-list">
        <Fact label="1st-pick value" value={formatStat(first)} />
        <Fact label="2nd-pick value" value={formatStat(second)} />
      </dl>
      <p className="secondary">
        A first pick is judged on auto, teleop and part of the endgame. A second
        pick is judged mostly on teleop. {weightsFor(season).note} A third pick
        usually replaces the second pick, so it is judged on the same value.
      </p>
      <Tiebreakers facts={facts} />
    </section>
  );
}
