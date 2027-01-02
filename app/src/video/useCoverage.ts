import { coverageText, videoCoverage } from "./choose";
import { useMatchVideos } from "./matchVideos";

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function useVideoCoverage(
  eventKey: string,
  playedKeys: string[],
): string | null {
  const { status, videos, checkedAt } = useMatchVideos(eventKey);
  if (eventKey === "") return null;
  if (status === "failed") {
    return "Match video could not be loaded. Check the connection.";
  }
  if (status !== "ready") return "Checking The Blue Alliance for match video.";
  if (playedKeys.length === 0) return null;
  const line = coverageText(videoCoverage(playedKeys, videos));
  return checkedAt ? `${line} Checked ${clock(checkedAt)}.` : line;
}
