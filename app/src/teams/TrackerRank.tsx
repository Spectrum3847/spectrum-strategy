import { isTrackerKey, type TrackerKey, trackerDefs } from "../tracker/rankBy";
import { defaultSort, type Sort } from "./sort";

export interface Ranked {
  key: TrackerKey;
  label: string;
  figure: (team: number) => number | null;
  text: (team: number) => string | null;
}

export function TrackerRank({
  keys,
  sort,
  onSort,
}: {
  keys: TrackerKey[];
  sort: Sort;
  onSort: (sort: Sort) => void;
}) {
  const active = isTrackerKey(sort.key) ? sort.key : null;
  return (
    <div className="teams-field">
      <label className="label" htmlFor="teams-tracker">
        Rank by tracker
      </label>
      <div className="teams-sortrow">
        <select
          id="teams-tracker"
          className="input"
          value={active ?? ""}
          onChange={(e) => {
            const key = e.target.value;
            onSort(isTrackerKey(key) ? { key, reversed: false } : defaultSort);
          }}
        >
          <option value="">Not by tracker</option>
          {keys.map((key) => (
            <option key={key} value={key}>
              {trackerDefs[key].label}
            </option>
          ))}
        </select>
        {active && (
          <button
            type="button"
            className="btn"
            aria-pressed={sort.reversed}
            onClick={() => onSort({ ...sort, reversed: !sort.reversed })}
          >
            Reverse
          </button>
        )}
      </div>
    </div>
  );
}
