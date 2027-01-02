import { useMemo } from "react";
import { Link } from "react-router";
import { type AreaFacts, areaFacts } from "./areas";
import { type MatchTeams, sideOf } from "./plan";
import { useTracker } from "./useTracker";
import "./tracker.css";

const percent = (share: number) => `${Math.round(share * 100)}%`;

export function areaSentences(facts: AreaFacts): string[] {
  const out: string[] = [];
  const { pair, often } = facts;
  if (pair) {
    out.push(
      pair.crowded
        ? `${pair.a} and ${pair.b} play the same teleop areas: ${percent(pair.overlap)} of their time, more overlap than ${Math.floor(pair.rank * 100)}% of pairs here.`
        : facts.missing.length > 0
          ? `No two of our robots with tracker data share more teleop area than usual (none for ${facts.missing.join(", ")}).`
          : "No two of our robots share more teleop area than usual.",
    );
  }
  if (often.length > 0) {
    out.push(
      `Possible defense from opponents: ${often
        .map(
          (o) =>
            `${o.team} (near their opponents in ${o.matches}${o.of === null ? "" : ` of ${o.of}`} matches)`,
        )
        .join(", ")}.`,
    );
  }
  return out;
}

export function AreaCheckView({
  facts,
  previewTo,
}: {
  facts: AreaFacts;
  previewTo: string | null;
}) {
  const sentences = areaSentences(facts);
  if (sentences.length === 0) return null;
  return (
    <p className="notice-soft trk-check" role="status">
      <strong>Areas. </strong>
      {sentences.join(" ")}{" "}
      {previewTo && <Link to={previewTo}>Open the maps</Link>}
    </p>
  );
}

export function AreaCheck({
  eventKey,
  match,
  us,
  previewTo,
}: {
  eventKey: string;
  match: MatchTeams;
  us: number | null;
  previewTo: string | null;
}) {
  const data = useTracker(eventKey);
  const ours = sideOf(match, us);
  const facts = useMemo(
    () =>
      data && ours
        ? areaFacts(data, match[ours], match[ours === "red" ? "blue" : "red"])
        : null,
    [data, match, ours],
  );
  if (!facts) return null;
  return <AreaCheckView facts={facts} previewTo={previewTo} />;
}
