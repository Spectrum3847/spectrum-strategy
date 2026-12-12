import { useMemo } from "react";
import { Link } from "react-router";
import { matchIdOf } from "../match/brief";
import { autoCheck, type AutoCheck as Check } from "./check";
import type { Field, TrackerData } from "./data";
import { type MatchTeams, type Picks, sideOf } from "./plan";
import { planFor } from "./saved";
import { issueText } from "./text";
import { useAutoPlans } from "./useAutoPlans";
import { useTracker } from "./useTracker";
import "./tracker.css";

export function AutoCheckView({
  check,
  field,
  previewTo,
}: {
  check: Check;
  field: Field;
  previewTo: string | null;
}) {
  const unknown = check.missing.length > 0;
  const allUnknown = check.missing.length >= 3;
  return (
    <p className="notice-soft trk-check" role="status">
      <strong>Auto check. </strong>
      {allUnknown
        ? ""
        : check.issues.length > 0
          ? `${check.issues.map((p) => issueText(p, field)).join("; ")}. `
          : "Our autos do not cross or share a start spot. "}
      {check.cleanPlan && "A plan with no clashes exists. "}
      {unknown && `No tracker data for ${check.missing.join(", ")}. `}
      {previewTo && <Link to={previewTo}>Open the auto preview</Link>}
    </p>
  );
}

const noPicks: Picks = {};

interface AutoCheckProps {
  eventKey: string;
  matchKey: string;
  match: MatchTeams;
  us: number | null;
  previewTo: string | null;
}

export function AutoCheck(props: AutoCheckProps) {
  const data = useTracker(props.eventKey);
  return data === null ? null : <SavedCheck data={data} {...props} />;
}

function SavedCheck({
  eventKey,
  matchKey,
  match,
  us,
  previewTo,
  data,
}: AutoCheckProps & { data: TrackerData }) {
  const feed = useAutoPlans();
  const ours = sideOf(match, us);
  const picks =
    planFor(feed.items, eventKey, matchIdOf(eventKey, matchKey))?.picks ??
    noPicks;
  const check = useMemo(
    () => (ours ? autoCheck(data, match, ours, picks) : null),
    [data, match, ours, picks],
  );
  if (!check) return null;
  return (
    <AutoCheckView check={check} field={data.field} previewTo={previewTo} />
  );
}
