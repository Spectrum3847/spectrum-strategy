import { useProjection } from "./ProjectionProvider";
import {
  bonusesInReach,
  bonusLine,
  projectionNotes,
  stakesOf,
  winLossLine,
} from "./stakes";
import "./ranks.css";

export function MatchWorth({
  matchKey,
  variant,
}: {
  matchKey: string;
  variant: "page" | "coach";
}) {
  const projection = useProjection();
  const stake = stakesOf(projection, matchKey);
  if (!projection || !stake) return null;
  const reach = bonusesInReach(stake);
  const notes = projectionNotes(projection);
  const body = (
    <>
      <h2 id="worth-h">What this match is worth</h2>
      <p className={variant === "coach" ? "coach-strong" : undefined}>
        {winLossLine(stake)}
      </p>
      {reach.length > 0 && (
        <>
          <p className={variant === "coach" ? "coach-strong" : "now-label-sm"}>
            Bonus points in reach
          </p>
          <ul className="plain worth-list">
            {reach.map((b) => (
              <li key={b.id}>{bonusLine(b)}</li>
            ))}
          </ul>
        </>
      )}
      <p className={variant === "coach" ? "coach-muted" : "secondary"}>
        Top-8 chance from {projection.runs.toLocaleString()} simulated runs of
        the rest of qualifications. {notes.join(" ")}
      </p>
    </>
  );
  return variant === "coach" ? (
    <section className="coach-head" aria-labelledby="worth-h">
      {body}
    </section>
  ) : (
    <section className="match-section" aria-labelledby="worth-h">
      {body}
    </section>
  );
}
