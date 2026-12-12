import { tbaMatchUrl } from "./keys";
import type { MatchVideos } from "./matchVideos";
import { playMatch } from "./playerStore";
import "./video.css";

export function PlayButton({
  eventKey,
  match,
  label,
  videos,
  team = null,
  onPlay,
}: {
  eventKey: string;
  match: { key: string; red: number[]; blue: number[] };
  label: string;
  videos: MatchVideos;
  team?: number | null;
  onPlay?: (() => void) | undefined;
}) {
  const list = videos.videos[match.key];
  if (list && list.length > 0) {
    const watching = team !== null ? `, watching team ${team}` : "";
    return (
      <button
        type="button"
        className="btn play-btn"
        aria-label={`Play ${label} video${watching}`}
        onClick={() => {
          if (playMatch({ eventKey, label, ...match }, list, team)) onPlay?.();
        }}
      >
        Play
      </button>
    );
  }
  if (videos.status !== "ready") return null;
  return (
    <a
      className="play-none"
      href={tbaMatchUrl(match.key)}
      target="_blank"
      rel="noopener noreferrer"
    >
      No video yet{" "}
      <span className="sr-only">
        for {label}. Opens the match on The Blue Alliance.
      </span>
    </a>
  );
}
