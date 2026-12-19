import "../ranks/ranks.css";
import type { PlanB } from "./planB";

export function PlanBCard({
  plan,
  variant,
}: {
  plan: PlanB;
  variant: "editor" | "coach";
}) {
  if (plan.lines.length === 0 && plan.checks.length === 0) return null;
  const coach = variant === "coach";
  const body = (
    <>
      <h2 id={`planb-${variant}-h`}>Plan B</h2>
      {plan.lines.length > 0 && (
        <ul className="plain worth-list">
          {plan.lines.map((l) => (
            <li key={l.when}>
              <strong>{l.when}:</strong> {l.action}
              {!coach && <span className="secondary"> From {l.why}.</span>}
            </li>
          ))}
        </ul>
      )}
      {plan.checks.length > 0 && (
        <ul className="plain worth-list">
          {plan.checks.map((c) => (
            <li key={c}>
              <strong>Check:</strong> {c}
            </li>
          ))}
        </ul>
      )}
    </>
  );
  return coach ? (
    <section className="coach-head" aria-labelledby="planb-coach-h">
      {body}
    </section>
  ) : (
    <section className="plan-b" aria-labelledby="planb-editor-h">
      {body}
    </section>
  );
}
