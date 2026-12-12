import type { MatchVideo } from "./keys";

export type Side = "red" | "blue";

export interface PlayTarget {
  video: MatchVideo;
  index: number;
  team: number | null;
  side: Side | null;
}

export function chooseVideo(
  match: { red: number[]; blue: number[] },
  videos: MatchVideo[],
  team: number | null,
  index = 0,
): PlayTarget | null {
  if (videos.length === 0) return null;
  const at = Math.min(Math.max(index, 0), videos.length - 1);
  const side: Side | null =
    team === null
      ? null
      : match.red.includes(team)
        ? "red"
        : match.blue.includes(team)
          ? "blue"
          : null;
  return {
    video: videos[at] as MatchVideo,
    index: at,
    team: side === null ? null : team,
    side,
  };
}

export interface Coverage {
  played: number;
  withVideo: number;
}

export function videoCoverage(
  playedKeys: string[],
  videos: Record<string, MatchVideo[]>,
): Coverage {
  return {
    played: playedKeys.length,
    withVideo: playedKeys.filter((k) => (videos[k]?.length ?? 0) > 0).length,
  };
}

export function coverageText({ played, withVideo }: Coverage): string {
  if (played === 0) return "No match has been played yet.";
  return `Video for ${withVideo} of ${played} played ${played === 1 ? "match" : "matches"}.`;
}

export function teamCoverageText({
  played,
  withVideo,
}: Coverage): string | null {
  if (played === 0) return null;
  return `${withVideo} of ${played} played ${played === 1 ? "match has" : "matches have"} video.`;
}
