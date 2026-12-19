import type { TrackerData } from "./data";
import type { Plan } from "./finder";
import { routineName, routinesOf } from "./routines";
import { issueText } from "./text";

function describe(data: TrackerData, plan: Plan): string {
  return plan.robots
    .map((r) => {
      if (!r.choice) return `${r.team}: no data`;
      const once =
        routinesOf(data, r.team).find((x) => x.name === r.choice?.routine)
          ?.runs === 1;
      const zone = r.run?.startZone ? ` (${r.run.startZone})` : "";
      return `${r.team}: ${routineName(r.choice.routine)}, ${r.choice.side} side${zone}${once ? ", seen once" : ""}`;
    })
    .join("; ");
}

export function PlanFinder({
  data,
  plans,
  inUse,
  onFind,
  onUse,
}: {
  data: TrackerData;
  plans: Plan[] | null;
  inUse(plan: Plan): boolean;
  onFind(): void;
  onUse(plan: Plan): void;
}) {
  return (
    <div className="trk-finder">
      <h3>Plan finder</h3>
      <p className="secondary">
        Tries every routine and side our three robots have run.
      </p>
      <div className="actions">
        <button type="button" className="btn" onClick={onFind}>
          Find the cleanest plan
        </button>
      </div>
      {plans && (
        <ol className="plain trk-plans">
          {plans.map((plan, i) => (
            <li key={describe(data, plan)}>
              <p>
                <strong>
                  {plan.issues.length === 0
                    ? "No clashes. "
                    : i === 0
                      ? "Fewest clashes. "
                      : "Next best. "}
                </strong>
                {describe(data, plan)}
              </p>
              {plan.issues.length > 0 && (
                <p className="secondary">
                  {plan.issues.map((p) => issueText(p, data.field)).join("; ")}
                </p>
              )}
              {inUse(plan) ? (
                <p className="secondary">Showing this plan.</p>
              ) : (
                <button
                  type="button"
                  className="btn"
                  onClick={() => onUse(plan)}
                >
                  Use this plan
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
