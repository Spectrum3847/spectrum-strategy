import { Link, useLocation } from "react-router";
import { useScoutData } from "../scout/ScoutData";
import { Check } from "./LiveStrip";
import { pillHidden, pillOf } from "./prep";
import { matchTiming, phase } from "./timing";
import { useClock, useLive } from "./useLive";
import { useOurUpcoming, usePrep } from "./usePrep";
import "./live.css";

export function CountdownPill() {
  const { pathname } = useLocation();
  const { schedule } = useScoutData();
  const live = useLive();
  const now = useClock();
  const prep = usePrep();
  const next = useOurUpcoming()[0];
  if (!prep.lead || !next || pillHidden(pathname, next.key)) return null;
  const timing = matchTiming(next, schedule, live.snapshot);
  if (!timing) return null;
  const pill = pillOf(next.key, phase(timing, now), prep.briefState(next.key));
  return (
    <Link
      className="live-pill"
      to={pill.href}
      data-brief={pill.brief}
      aria-label={`${pill.label}. ${pill.brief === "due" ? "Brief due. " : pill.brief === "ready" ? "Brief ready. " : ""}${pill.line}.`}
    >
      <span className="live-pill-match">{pill.label}</span>
      {pill.brief === "due" && <span className="live-pill-tag">Brief due</span>}
      {pill.brief === "ready" && (
        <span className="live-pill-tag">
          <Check />
          Brief ready
        </span>
      )}
      <span className="live-pill-line">{pill.line}</span>
    </Link>
  );
}
