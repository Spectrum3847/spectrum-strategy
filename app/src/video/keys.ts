export interface MatchVideo {
  id: string;
  start: number;
}

const idPattern = /^[\w-]{6,20}$/;

export function parseVideoKey(key: unknown): MatchVideo | null {
  if (typeof key !== "string") return null;
  const text = key.trim();
  const cut = text.search(/[?&]/);
  const id = cut < 0 ? text : text.slice(0, cut);
  const query = cut < 0 ? "" : text.slice(cut + 1);
  if (!idPattern.test(id)) return null;
  const start = /(?:^|&)t=(\d+)/.exec(query)?.[1];
  return { id, start: start ? Number(start) : 0 };
}

export function parseVideoList(list: unknown): MatchVideo[] {
  if (!Array.isArray(list)) return [];
  const out: MatchVideo[] = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const { type, key } = item as { type?: unknown; key?: unknown };
    if (type !== "youtube") continue;
    const video = parseVideoKey(key);
    if (video && !out.some((v) => v.id === video.id)) out.push(video);
  }
  return out;
}

export const embedUrl = (v: MatchVideo) =>
  `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&playsinline=1${v.start > 0 ? `&start=${v.start}` : ""}`;

export const watchUrl = (v: MatchVideo) =>
  `https://www.youtube.com/watch?v=${v.id}${v.start > 0 ? `&t=${v.start}` : ""}`;

export const tbaMatchUrl = (matchKey: string) =>
  `https://www.thebluealliance.com/match/${encodeURIComponent(matchKey)}`;
