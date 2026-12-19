import { type ReactNode, useMemo } from "react";
import { matchIdOf } from "../match/brief";
import type { TrackerData } from "./data";
import type { Alliance } from "./frame";
import type { MatchTeams, Picks } from "./plan";
import { planFor } from "./saved";
import { type StartHint, startHints } from "./startHint";
import { useAutoPlans } from "./useAutoPlans";
import { useTracker } from "./useTracker";

const none = new Map<number, StartHint>();
const noPicks: Picks = {};

interface Props {
  eventKey: string;
  matchKey: string;
  match: MatchTeams;
  ours: Alliance;
  options: string[];
  children: (hints: Map<number, StartHint>) => ReactNode;
}

export function StartHints(props: Props) {
  const data = useTracker(props.eventKey);
  return data === null ? (
    props.children(none)
  ) : (
    <WithData data={data} {...props} />
  );
}

function WithData({
  data,
  eventKey,
  matchKey,
  match,
  ours,
  options,
  children,
}: Props & { data: TrackerData }) {
  const feed = useAutoPlans();
  const picks =
    planFor(feed.items, eventKey, matchIdOf(eventKey, matchKey))?.picks ??
    noPicks;
  const hints = useMemo(
    () => startHints(data, match, ours, picks, options),
    [data, match, ours, picks, options],
  );
  return children(hints);
}
