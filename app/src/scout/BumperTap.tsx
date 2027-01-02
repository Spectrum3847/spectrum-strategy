import type { Ref } from "react";
import type { ScheduledMatch } from "./schedule";

export interface Tap {
  team: number;
  kept: boolean;
}

export function BumperTap({
  match,
  expected,
  tap,
  missing,
  onTap,
  ref,
}: {
  match: ScheduledMatch;
  expected: number;
  tap: Tap | null;
  missing: boolean;
  onTap(tap: Tap): void;
  ref?: Ref<HTMLFieldSetElement>;
}) {
  const alliances = [
    ["red", match.red],
    ["blue", match.blue],
  ] as const;
  const other = tap !== null && tap.team !== expected ? tap : null;
  return (
    <fieldset
      ref={ref}
      className="field bumper-tap"
      data-missing={missing ? "true" : undefined}
    >
      <legend className="sr-only">Bumper number</legend>
      <p className="field-name">
        Look at your robot. Which number is on its bumpers?
      </p>
      {missing && !other && (
        <p className="bumper-missing">Not answered yet. Tap one to save.</p>
      )}
      <div className="bumper-grid">
        {alliances.flatMap(([alliance, teams]) =>
          teams.map((team) => (
            <button
              key={`${alliance}-${team}`}
              type="button"
              className="bumper-btn"
              data-alliance={alliance}
              aria-pressed={tap?.team === team}
              onClick={() => onTap({ team, kept: false })}
            >
              {team}
              <span className="sr-only">, {alliance} alliance</span>
            </button>
          )),
        )}
      </div>
      {other && (
        <div className="notice-soft" role="alert">
          {other.kept ? (
            <p>{`Scouting team ${other.team} instead of team ${expected}.`}</p>
          ) : (
            <>
              <p>{`That is not your robot. Find ${expected}.`}</p>
              <div className="actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => onTap({ team: other.team, kept: true })}
                >
                  {`Keep scouting ${other.team}`}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </fieldset>
  );
}
