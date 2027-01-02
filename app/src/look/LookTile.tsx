import { useEffect, useMemo, useRef, useState } from "react";
import { CoverageRing, coverageLabel } from "./CoverageRing";
import { lookCoverage } from "./coverage";
import type { TeamLook } from "./document";
import { loadPreview } from "./preview";
import { playOrder } from "./select";
import "./look.css";

const turnMs = 7000;
const minFrameMs = 60;

export function LookTile({
  look,
  team,
  onOpen,
}: {
  look: TeamLook;
  team: number;
  onOpen(): void;
}) {
  const box = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const visible = useRef(false);
  const [wanted, setWanted] = useState(false);
  const [frames, setFrames] = useState<HTMLCanvasElement[] | null>(null);
  const [failed, setFailed] = useState(false);
  const coverage = useMemo(() => lookCoverage(look.photos), [look.photos]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      visible.current = true;
      setWanted(true);
      return;
    }
    const watch = new IntersectionObserver((entries) => {
      visible.current = entries.some((e) => e.isIntersecting);
      if (visible.current) setWanted(true);
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    setFailed(false);
    loadPreview(look).then(
      (loaded) => live && setFrames(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [wanted, look]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !frames) return;
    const order = playOrder(
      frames.map((_, i) => i),
      look.turnDeg >= 350,
    );
    let at = 0;
    const paint = () => {
      const frame = frames[order[at] ?? 0];
      const context = el.getContext("2d");
      if (!frame || !context) return;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(el.clientWidth * scale);
      const h = Math.round(el.clientHeight * scale);
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      context.clearRect(0, 0, w, h);
      const fit = Math.min(w / frame.width, h / frame.height);
      const fw = frame.width * fit;
      const fh = frame.height * fit;
      context.drawImage(frame, (w - fw) / 2, (h - fh) / 2, fw, fh);
    };
    paint();
    const still =
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = still
      ? 0
      : window.setInterval(
          () => {
            if (!visible.current || document.hidden) return;
            at = (at + 1) % order.length;
            paint();
          },
          Math.max(minFrameMs, turnMs / order.length),
        );
    const resized =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(paint);
    resized?.observe(el);
    return () => {
      window.clearInterval(timer);
      resized?.disconnect();
    };
  }, [frames, look.turnDeg]);

  return (
    <button
      ref={box}
      type="button"
      className="look-tile"
      aria-label={`Look around team ${team}'s robot, full screen${coverage ? `. ${coverageLabel(coverage)}` : ""}`}
      onClick={onOpen}
    >
      <canvas
        ref={canvas}
        className="look-tile-canvas"
        style={look.bg === "" ? undefined : { background: look.bg }}
      />
      {frames === null && (
        <span className="secondary look-note">
          {failed ? "Preview unavailable" : "Loading preview"}
        </span>
      )}
      <span className="look-tile-label">
        Look around
        {coverage && <CoverageRing coverage={coverage} size={32} />}
      </span>
    </button>
  );
}
