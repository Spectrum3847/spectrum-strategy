import { useEffect, useMemo, useRef, useState } from "react";
import { CoverageRing } from "./CoverageRing";
import { gapText, lookCoverage, thinText, turnText } from "./coverage";
import type { TeamLook } from "./document";
import { createViewer, type Viewer, type ViewerStatus } from "./viewer";
import "../photos/photos.css";
import "./look.css";

export function LookViewer({
  look,
  team,
  onClose,
}: {
  look: TeamLook;
  team: number;
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const [status, setStatus] = useState<ViewerStatus>("loading");
  const [photo, setPhoto] = useState(0);
  const coverage = useMemo(() => lookCoverage(look.photos), [look.photos]);
  const gap = gapText(coverage);
  const thin = thinText(coverage);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", "");
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on id and stamp
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const made = createViewer(el, look, {
      onShow: setPhoto,
      onStatus: setStatus,
    });
    viewer.current = made;
    el.focus();
    return () => {
      made.dispose();
      viewer.current = null;
    };
  }, [look.id, look.updatedMs]);

  const close = () => {
    const el = dialog.current;
    if (el && typeof el.close === "function") el.close();
    else onClose();
  };

  return (
    <dialog
      ref={dialog}
      className="photo-viewer"
      aria-label={`Team ${team} look-around`}
      onClose={onClose}
    >
      <div className="pv-bar">
        <p className="pv-title">
          <strong>{`Team ${team} look-around`}</strong>
          <span className="secondary">
            {` ${look.photos.length} photos, ${turnText(coverage?.seenDeg ?? look.turnDeg)}`}
          </span>
        </p>
        <button type="button" className="btn primary" onClick={close}>
          Close
        </button>
      </div>
      <div className="pv-stage look-stage" data-bg={look.bg !== ""}>
        <canvas
          ref={canvas}
          className="look-canvas"
          style={look.bg === "" ? undefined : { background: look.bg }}
          tabIndex={0}
          aria-label={`Team ${team} robot. Drag or use the arrow keys to turn it.`}
        />
        {status !== "ready" && (
          <p className="secondary look-note" role="status">
            {status === "loading"
              ? "Loading photos"
              : "The photos could not be loaded. Check the connection and try again."}
          </p>
        )}
      </div>
      <div className="pv-foot">
        {coverage && (
          <div className="cov-box">
            <CoverageRing coverage={coverage} size={64} />
            <div className="cov-text">
              <p>
                <strong>{`Photos ${turnText(coverage.seenDeg)}`}</strong>
              </p>
              <p className={gap ? "cov-gap" : "secondary"}>
                {gap ?? "No big gaps"}
              </p>
              {thin && <p className="secondary">{thin}</p>}
              <p className="secondary">Low lap inside, from above outside.</p>
            </div>
          </div>
        )}
        <div className="actions">
          <button
            type="button"
            className="btn"
            onClick={() => viewer.current?.reset()}
          >
            Reset
          </button>
        </div>
        <output className="secondary">
          {`Photo ${photo + 1} of ${look.photos.length}`}
        </output>
        <p className="secondary pv-help">
          Drag to turn the robot. Pinch, scroll or double-tap to zoom.
        </p>
      </div>
    </dialog>
  );
}
