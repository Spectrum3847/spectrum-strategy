import { readCache, writeCache } from "../data/cache";
import { refreshStore } from "../data/refreshStore";
import { type Store, storeFor, useStore } from "../data/store";
import { teamKey } from "../data/tbaKey";
import { tbaGet } from "../scout/tba";
import { type MatchVideo, parseVideoList } from "./keys";

export type Videos = Record<string, MatchVideo[]>;

export function parseMatchVideos(raw: unknown): Videos {
  const out: Videos = {};
  if (!Array.isArray(raw)) return out;
  for (const match of raw) {
    if (typeof match !== "object" || match === null) continue;
    const { key, videos } = match as { key?: unknown; videos?: unknown };
    if (typeof key !== "string") continue;
    const list = parseVideoList(videos);
    if (list.length > 0) out[key] = list;
  }
  return out;
}

export interface MatchVideos {
  status: "none" | "loading" | "ready" | "failed";
  videos: Videos;
  checkedAt: string | null;
}

const idle: MatchVideos = { status: "none", videos: {}, checkedAt: null };
const cacheKey = (event: string) => `ss.match.videos.${event}`;
const refreshMs = 5 * 60_000;

interface Saved {
  videos: Videos;
  checkedAt: string;
}

function videoStore(eventKey: string): Store<MatchVideos> {
  const cached = readCache<Saved>(cacheKey(eventKey));
  const initial: MatchVideos = cached
    ? { status: "ready", ...cached }
    : { ...idle };
  return refreshStore(initial, refreshMs, async () => {
    const apiKey = await teamKey();
    if (!apiKey) throw new Error("No TBA key available");
    const saved: Saved = {
      videos: parseMatchVideos(
        await tbaGet(`/event/${encodeURIComponent(eventKey)}/matches`, apiKey),
      ),
      checkedAt: new Date().toISOString(),
    };
    writeCache(cacheKey(eventKey), saved);
    return { status: "ready", ...saved };
  });
}

export function useMatchVideos(eventKey: string): MatchVideos {
  const store =
    eventKey === ""
      ? null
      : storeFor(`match-videos:${eventKey}`, () => videoStore(eventKey));
  return useStore(store, idle);
}
