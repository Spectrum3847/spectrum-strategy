import { longAgo, type Source } from "../freshness/freshness";
import type { MatchTiming } from "./timing";
import type { Live } from "./useLive";

export function sourceText(t: MatchTiming, now: number): string {
  return t.source === "nexus"
    ? `Times from FRC Nexus, updated ${longAgo(t.asOf, now)}.`
    : "Estimated from The Blue Alliance's predicted start and the field's pace.";
}

export function staleText(t: MatchTiming, live: Live): string | null {
  return t.source === "nexus" && live.status === "failed"
    ? "Could not reach Nexus just now. These are its last times."
    : null;
}

export function nexusSource(live: Live): Source {
  const base = {
    name: "Live queue times (FRC Nexus)",
    updatedMs: live.snapshot?.asOf ?? null,
  };
  switch (live.status) {
    case "none":
      return { ...base, status: "Not loaded yet", level: "idle" };
    case "unset":
      return {
        ...base,
        status:
          "Not set up, so times are estimated. An admin adds the Nexus key.",
        level: "idle",
      };
    case "ready":
      return { ...base, status: "Live", level: "ok", live: true };
    case "failed":
      switch (live.failure) {
        case "key":
          return {
            ...base,
            status: "Nexus did not accept the team key. An admin checks it.",
            level: "warn",
          };
        case "event":
          return {
            ...base,
            status: "This event is not on Nexus, so times are estimated.",
            level: "idle",
          };
        case "network":
          return { ...base, status: "No connection", level: "idle" };
        default:
          return { ...base, status: "Nexus did not answer", level: "warn" };
      }
  }
}
