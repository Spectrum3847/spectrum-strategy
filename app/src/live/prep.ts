import { matchLabel, matchPath } from "../data/matchKey";
import { checkpoints, countdown, inPrepWindow, type Phase } from "./timing";

export type BriefState = "unknown" | "due" | "ready";

export const briefHref = (matchKey: string) =>
  `${matchPath(matchKey)}?tab=brief`;

export const prepLinkLabel = (matchKey: string) =>
  `Prep ${matchLabel(matchKey)}`;

export function pillHidden(pathname: string, matchKey: string): boolean {
  if (pathname === "/") return true;
  const m = /^\/matches\/([^/]+)\/?$/.exec(pathname);
  if (m === null) return false;
  try {
    return (
      decodeURIComponent(m[1] as string).toLowerCase() ===
      matchKey.toLowerCase()
    );
  } catch {
    return false;
  }
}

export interface Pill {
  label: string;
  line: string;
  brief: BriefState;
  href: string;
}

export function pillOf(matchKey: string, p: Phase, brief: BriefState): Pill {
  const prep = inPrepWindow(p.step);
  const next = p.next === null ? null : checkpoints[p.step + 1];
  const line =
    next === null || next === undefined
      ? "Match started"
      : p.until === null
        ? `${next.label} next`
        : p.until > 0
          ? `${next.label} in ${countdown(p.until)}`
          : `${next.label} due`;
  return {
    label: matchLabel(matchKey),
    line,
    brief: prep ? brief : "unknown",
    href: prep ? briefHref(matchKey) : matchPath(matchKey),
  };
}
