import { useMemo } from "react";
import type { TrackerData } from "./data";
import { withUs } from "./withUs";
import "./tracker.css";

const percent = (share: number) => `${Math.round(share * 100)}%`;

export function WithUs({
  data,
  team,
  us,
}: {
  data: TrackerData;
  team: number;
  us: number | null;
}) {
  const found = useMemo(() => withUs(data, team, us), [data, team, us]);
  if (!found) return null;
  return (
    <p className="notice-soft" role="status">
      <strong>{`With ${us}. `}</strong>
      {found.overlap === null || found.lowerThan === null
        ? "The tracker has no teleop map for this team."
        : `Teleop overlap ${percent(found.overlap)}. ${percent(found.lowerThan)} of the other ${found.of === 1 ? "team overlaps" : `${found.of} teams overlap`} with us more. Lower means less traffic with us.`}
      {found.autos &&
        ` ${found.autos.ok} of its ${found.autos.of} auto ${found.autos.of === 1 ? "option runs" : "options run"} beside one of ours with no clash.`}
    </p>
  );
}
