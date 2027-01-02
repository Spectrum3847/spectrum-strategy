import { useSyncExternalStore } from "react";
import { chooseVideo, type Side } from "./choose";
import type { MatchVideo } from "./keys";

export interface Playing {
  eventKey: string;
  matchKey: string;
  label: string;
  red: number[];
  blue: number[];
  videos: MatchVideo[];
  index: number;
  team: number | null;
  side: Side | null;
}

export interface PlayableMatch {
  eventKey: string;
  key: string;
  label: string;
  red: number[];
  blue: number[];
}

let current: Playing | null = null;
const listeners = new Set<() => void>();

const set = (next: Playing | null) => {
  current = next;
  for (const notify of listeners) notify();
};

export function playMatch(
  match: PlayableMatch,
  videos: MatchVideo[],
  team: number | null = null,
  index = 0,
): boolean {
  const target = chooseVideo(match, videos, team, index);
  if (!target) return false;
  set({
    eventKey: match.eventKey,
    matchKey: match.key,
    label: match.label,
    red: match.red,
    blue: match.blue,
    videos,
    index: target.index,
    team: target.team,
    side: target.side,
  });
  return true;
}

export function selectVideo(index: number) {
  if (current) set({ ...current, index });
}

export const closeVideo = () => set(null);

export const focusVideo = () =>
  document.querySelector<HTMLElement>(".video-dock")?.focus();

export const nowPlaying = () => current;

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

export const usePlaying = () =>
  useSyncExternalStore(subscribe, nowPlaying, () => null);
