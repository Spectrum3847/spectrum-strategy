import { useEffect, useLayoutEffect, useRef } from "react";
import { Link, useLocation } from "react-router";
import { canOpenMatchPage } from "../auth/roles";
import { useRoles } from "../auth/rolesContext";
import { matchPath } from "../data/matchKey";
import { useScoutData } from "../scout/ScoutData";
import { embedUrl, watchUrl } from "./keys";
import {
  closeVideo,
  type Playing,
  selectVideo,
  usePlaying,
} from "./playerStore";
import "./video.css";

const wideQuery = "(min-width: 1280px)";

function Dock({ playing }: { playing: Playing }) {
  const ref = useRef<HTMLElement>(null);
  const roles = useRoles();
  const { pathname } = useLocation();
  const { matchKey, label, team, side, videos, index } = playing;
  const video = videos[index] ?? videos[0];
  const canOpen = roles.status === "ready" && canOpenMatchPage(roles.roles);
  const onMatchPage = pathname.toLowerCase() === matchPath(matchKey);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement.style;
    const apply = () =>
      root.setProperty(
        "--video-dock-h",
        window.matchMedia?.(wideQuery).matches ? "0px" : `${el.offsetHeight}px`,
      );
    apply();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(apply);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      root.removeProperty("--video-dock-h");
    };
  }, []);

  if (!video) return null;
  return (
    <section
      className="video-dock"
      aria-label="Match video"
      tabIndex={-1}
      ref={ref}
    >
      <div className="video-bar">
        <p className="video-title">
          <strong>{label}</strong>
          {team !== null && side !== null && (
            <>
              <span className="tag" data-alliance={side}>
                {side === "red" ? "Red" : "Blue"}
              </span>
              <span>Watching {team}</span>
            </>
          )}
          <span className="secondary">
            {playing.red.join(" ")} vs {playing.blue.join(" ")}
          </span>
        </p>
        <div className="video-actions">
          {videos.length > 1 &&
            videos.map((v, i) => (
              <button
                key={v.id}
                type="button"
                className="btn"
                aria-pressed={i === index}
                onClick={() => selectVideo(i)}
              >
                Video {i + 1}
              </button>
            ))}
          {canOpen && !onMatchPage && (
            <Link className="btn" to={matchPath(matchKey)}>
              Match
            </Link>
          )}
          <a
            className="btn"
            href={watchUrl(video)}
            target="_blank"
            rel="noopener noreferrer"
          >
            YouTube
          </a>
          <button
            type="button"
            className="btn video-close"
            aria-label="Close video"
            onClick={closeVideo}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </div>
      <iframe
        className="video-frame"
        title={`${label} match video`}
        src={embedUrl(video)}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
      />
    </section>
  );
}

export function VideoPlayer() {
  const playing = usePlaying();
  const { eventKey } = useScoutData();

  useEffect(() => {
    if (playing && playing.eventKey !== eventKey) closeVideo();
  }, [playing, eventKey]);

  return playing ? <Dock playing={playing} /> : null;
}
