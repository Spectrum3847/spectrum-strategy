import { useMemo, useState } from "react";
import { useScoutData } from "../scout/ScoutData";
import {
  availableKeys,
  orderTeams,
  type TrackerKey,
  trackerDefs,
  trackerFigure,
} from "../tracker/rankBy";
import { useTracker } from "../tracker/useTracker";

export interface PoolRank {
  teams: number[];
  text: ((team: number) => string | null) | null;
  control: React.ReactNode;
  note: string | null;
}

export function usePoolRank(pool: number[], us: number | null): PoolRank {
  const { eventKey } = useScoutData();
  const data = useTracker(eventKey);
  const [key, setKey] = useState<TrackerKey | null>(null);
  const [reversed, setReversed] = useState(false);
  const keys = useMemo(() => (data ? availableKeys(data, us) : []), [data, us]);
  const active = key !== null && keys.includes(key) ? key : null;
  const figure = useMemo(
    () => (data && active ? trackerFigure(data, active, us) : null),
    [data, active, us],
  );
  const teams = useMemo(
    () =>
      active && figure ? orderTeams(pool, active, figure, reversed) : pool,
    [pool, active, figure, reversed],
  );
  if (!data || keys.length === 0) {
    return { teams: pool, text: null, control: null, note: null };
  }
  const missing = figure
    ? pool.filter((t) => t !== us && figure(t) === null).length
    : 0;
  return {
    teams,
    text:
      active && figure
        ? (team) => {
            const value = figure(team);
            return value === null ? null : trackerDefs[active].format(value);
          }
        : null,
    control: (
      <div className="pick-field">
        <label className="label" htmlFor="pool-tracker">
          Rank by tracker
        </label>
        <div className="pick-rankrow">
          <select
            id="pool-tracker"
            className="input"
            value={active ?? ""}
            onChange={(e) => {
              const next = keys.find((k) => k === e.target.value) ?? null;
              setKey(next);
              setReversed(false);
            }}
          >
            <option value="">Official ranking order</option>
            {keys.map((k) => (
              <option key={k} value={k}>
                {trackerDefs[k].label}
              </option>
            ))}
          </select>
          {active && (
            <button
              type="button"
              className="btn"
              aria-pressed={reversed}
              onClick={() => setReversed(!reversed)}
            >
              Reverse
            </button>
          )}
        </div>
      </div>
    ),
    note: active
      ? `${missing > 0 ? `${missing} ${missing === 1 ? "team has" : "teams have"} no tracker data for this and ${missing === 1 ? "follows" : "follow"} last. ` : ""}${trackerDefs[active].help}`
      : null,
  };
}
