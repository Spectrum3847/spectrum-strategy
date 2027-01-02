import { useProjection } from "./ProjectionProvider";
import { captainTagFrom, percent } from "./stakes";

export function CaptainChance({ team }: { team: number }) {
  const chance = useProjection()?.teams.get(team)?.pTop8 ?? 0;
  if (chance < captainTagFrom) return null;
  return (
    <p
      className="pick-taken"
      title="Share of simulated runs of the remaining qualifications where this team finishes top 8"
    >
      Captain chance {percent(chance)}
    </p>
  );
}
