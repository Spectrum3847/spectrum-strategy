import { Link } from "react-router";
import { hasGameRules } from "../settings/events";
import { NoRules } from "../ui/NoRules";
import { minMatches } from "./predictionCheck";
import { usePredictionCheck } from "./usePredictionCheck";

export function PredictionLine() {
  const { eventKey, ready, checks, firstWithMatches } = usePredictionCheck();
  if (!hasGameRules(eventKey)) {
    return <NoRules eventKey={eventKey} hidden="the prediction check is" />;
  }
  const check = checks[firstWithMatches];
  const text = !ready
    ? "Checking the predictions."
    : check.n === 0
      ? "Predictions: checked once a match is played."
      : check.enough
        ? `Predictions so far: the favourite won ${check.right} of ${check.n} (${Math.round((check.right / check.n) * 100)}%)${check.error !== null ? `, scores off by ${Math.round(check.error)} points on average` : ""}.`
        : `Predictions: too early to judge, ${check.n} played and ${minMatches} needed.`;
  return (
    <p className="secondary pred-line">
      {text}{" "}
      <Link className="link-btn" to="/scout/accuracy/predictions">
        Prediction check
      </Link>
    </p>
  );
}
