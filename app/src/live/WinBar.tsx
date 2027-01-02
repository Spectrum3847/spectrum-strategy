import { useForecasts } from "../match/useOutside";
import { useScoutData } from "../scout/ScoutData";
import { chancePair } from "../team/format";
import { oddsFor, type Side } from "./odds";
import "./live.css";

const name = (side: Side) => (side === "red" ? "Red" : "Blue");

export function WinBar({ matchKey, side }: { matchKey: string; side: Side }) {
  const { eventKey } = useScoutData();
  const forecasts = useForecasts(eventKey).data;
  const forecast =
    forecasts?.[matchKey] ?? forecasts?.[matchKey.toLowerCase()] ?? null;
  if (!forecast) return null;
  const odds = oddsFor(forecast, side);
  const other: Side = side === "red" ? "blue" : "red";
  const [us, them] = chancePair(odds.win);
  return (
    <div className="win">
      <div className="win-labels">
        <span>
          <strong>
            Us ({name(side)}) {us}
          </strong>
          <span>{Math.round(odds.ours)} points</span>
        </span>
        <span>
          <strong>
            {them} Them ({name(other)})
          </strong>
          <span>{Math.round(odds.theirs)} points</span>
        </span>
      </div>
      <div
        className="win-bar"
        role="img"
        aria-label={`Win chance: us ${us}, them ${them}`}
      >
        <span data-alliance={side} style={{ flexGrow: odds.win }} />
        <span data-alliance={other} style={{ flexGrow: 1 - odds.win }} />
      </div>
      <p className="secondary">
        Win chance and predicted score from The Blue Alliance.
      </p>
    </div>
  );
}
