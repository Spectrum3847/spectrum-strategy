import type { TrackerData } from "./data";

export function Source({ data }: { data: TrackerData }) {
  return (
    <p className="secondary" title={data.run}>
      {`RobotTracker, ${data.name || data.event}, built ${data.built.slice(0, 10)}`}
    </p>
  );
}
