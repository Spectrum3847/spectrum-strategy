import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { BumperNote } from "../bumper/BumperNote";
import type { BumperTarget } from "../bumper/service";
import {
  addPoint,
  bumperInRange,
  clampBumperIn,
  inchesText,
  measure,
  type Point,
  readBumperIn,
  writeBumperIn,
} from "./ruler";
import { type PhotoSource, useSrc } from "./useSrc";
import {
  clampPan,
  doubleTapScale,
  fitSize,
  home,
  isTap,
  type Pose,
  pinchScale,
  type Size,
  stepIndex,
  swipeStep,
  wheelScale,
  zoomAt,
} from "./viewerMath";
import "./photos.css";

export interface ViewerPhoto {
  id: string;
  source: PhotoSource;
  label: string;
  detail?: string;
  bumper?: BumperTarget;
}

const buttonZoom = 1.5;

export function PhotoViewer({
  photos,
  start,
  onClose,
  onDelete,
}: {
  photos: readonly ViewerPhoto[];
  start: number;
  onClose(): void;
  onDelete?: (photo: ViewerPhoto) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const [confirming, setConfirming] = useState(false);
  const [natural, setNatural] = useState<Size>({ w: 0, h: 0 });
  const [box, setBox] = useState<Size>({ w: 0, h: 0 });
  const [pose, setPose] = useState<Pose>(home);
  const poseRef = useRef(pose);
  poseRef.current = pose;
  const img = useRef<HTMLImageElement>(null);
  const [measuring, setMeasuring] = useState(false);
  const [points, setPoints] = useState<Point[]>([]);
  const [bumperText, setBumperText] = useState(() => String(readBumperIn()));
  const bumperIn = clampBumperIn(Number(bumperText));
  const measuringRef = useRef(measuring);
  measuringRef.current = measuring;
  const shownId = photos[Math.min(index, photos.length - 1)]?.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset when the shown photo changes
  useEffect(() => setPoints([]), [shownId]);

  const at = Math.min(index, photos.length - 1);
  const photo = photos[at];
  const src = useSrc(photo?.source ?? { key: "" }, 0);
  const fit = fitSize(natural, box);
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const boxRef = useRef(box);
  boxRef.current = box;

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", "");
  }, []);

  useEffect(() => {
    if (photos.length === 0) onClose();
  }, [photos.length, onClose]);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const read = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    read();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: fit and box are read through refs and keyed by value
  useEffect(() => {
    setPose((p) => clampPan(p, fitRef.current, boxRef.current));
  }, [fit.w, fit.h, box.w, box.h]);

  const zoomTo = (to: number, px = 0, py = 0) =>
    setPose((p) => zoomAt(p, to, px, py, fitRef.current, boxRef.current));

  const go = (by: number) => {
    setIndex(stepIndex(at, by, photos.length));
    setPose(home);
    setNatural({ w: 0, h: 0 });
    setConfirming(false);
    setPoints([]);
  };
  const goRef = useRef(go);
  goRef.current = go;

  const fromCentre = (x: number, y: number): [number, number] => {
    const r = stage.current?.getBoundingClientRect();
    return r ? [x - r.left - r.width / 2, y - r.top - r.height / 2] : [0, 0];
  };

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setPose((p) =>
        zoomAt(
          p,
          wheelScale(p.scale, e.deltaY),
          e.clientX - r.left - r.width / 2,
          e.clientY - r.top - r.height / 2,
          fitRef.current,
          boxRef.current,
        ),
      );
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const pointers = useRef(new Map<number, [number, number]>());
  const pinch = useRef<{ gap: number; scale: number } | null>(null);
  const drag = useRef<{ x: number; y: number; pose: Pose; at: number } | null>(
    null,
  );
  const lastTap = useRef(0);

  const gap = () => {
    const [a, b] = [...pointers.current.values()];
    return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
  };

  function down(e: PointerEvent<HTMLDivElement>) {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
    }
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.current.size === 2) {
      pinch.current = { gap: gap(), scale: poseRef.current.scale };
      drag.current = null;
    } else {
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        pose: poseRef.current,
        at: Date.now(),
      };
    }
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const [a, b] = [...pointers.current.values()];
    if (a && b && pinch.current) {
      const [px, py] = fromCentre((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      zoomTo(pinchScale(pinch.current.scale, pinch.current.gap, gap()), px, py);
    } else if (drag.current && drag.current.pose.scale > 1) {
      const d = drag.current;
      setPose(
        clampPan(
          {
            scale: d.pose.scale,
            x: d.pose.x + e.clientX - d.x,
            y: d.pose.y + e.clientY - d.y,
          },
          fitRef.current,
          boxRef.current,
        ),
      );
    }
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    const d = drag.current;
    if (!d || pointers.current.size > 0) return;
    drag.current = null;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const by = swipeStep(dx, dy, Date.now() - d.at, poseRef.current.scale);
    if (by !== 0) {
      goRef.current(by);
    } else if (isTap(dx, dy) && measuringRef.current) {
      tapRuler(e.clientX, e.clientY);
    } else if (isTap(dx, dy)) {
      if (Date.now() - lastTap.current < 300) {
        const [px, py] = fromCentre(e.clientX, e.clientY);
        zoomTo(doubleTapScale(poseRef.current.scale), px, py);
        lastTap.current = 0;
      } else {
        lastTap.current = Date.now();
      }
    }
  }

  function tapRuler(x: number, y: number) {
    const r = img.current?.getBoundingClientRect();
    const n = natural;
    if (!r || r.width === 0 || n.w === 0) return;
    const px = ((x - r.left) / r.width) * n.w;
    const py = ((y - r.top) / r.height) * n.h;
    if (px < 0 || py < 0 || px > n.w || py > n.h) return;
    setPoints((p) => addPoint(p, [px, py]));
  }

  function close() {
    const el = dialog.current;
    if (el && typeof el.close === "function") el.close();
    else onClose();
  }

  function keys(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLInputElement && e.key !== "Escape") return;
    if (e.key === "ArrowRight") go(1);
    else if (e.key === "ArrowLeft") go(-1);
    else if (e.key === "+" || e.key === "=") zoomTo(pose.scale * buttonZoom);
    else if (e.key === "-") zoomTo(pose.scale / buttonZoom);
    else if (e.key === "0") zoomTo(1);
    else if (e.key === "Escape") close();
    else return;
    e.preventDefault();
  }

  if (!photo) return null;
  const many = photos.length > 1;
  const measured = measure(points, bumperIn);
  const placed = {
    ...(fit.w > 0 && { width: fit.w, height: fit.h }),
    transform: `translate(${pose.x}px, ${pose.y}px) scale(${pose.scale})`,
  };
  const dot = Math.max(natural.w, natural.h) / 150;
  return (
    <dialog
      ref={dialog}
      className="photo-viewer"
      aria-label={`Photo viewer, ${photo.label}`}
      onClose={onClose}
      onKeyDown={keys}
    >
      <div className="pv-bar">
        <p className="pv-title">
          <strong>{photo.label}</strong>
          {many && (
            <span className="secondary">{` ${at + 1} of ${photos.length}`}</span>
          )}
        </p>
        <output className="secondary pv-zoom" aria-label="Zoom">
          {Math.round(pose.scale * 100)}%
        </output>
        <button
          type="button"
          className="btn"
          aria-label="Zoom out"
          onClick={() => zoomTo(pose.scale / buttonZoom)}
        >
          -
        </button>
        <button
          type="button"
          className="btn"
          aria-label="Zoom in"
          onClick={() => zoomTo(pose.scale * buttonZoom)}
        >
          +
        </button>
        <button
          type="button"
          className="btn"
          aria-pressed={measuring}
          onClick={() => {
            setMeasuring(!measuring);
            setPoints([]);
          }}
        >
          Measure
        </button>
        <button type="button" className="btn primary" onClick={close}>
          Close
        </button>
      </div>
      <div
        ref={stage}
        className="pv-stage"
        data-zoomed={pose.scale > 1}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {src.status === "ready" ? (
          <img
            ref={img}
            className="pv-img"
            src={src.url}
            alt={photo.label}
            draggable={false}
            onLoad={(e) =>
              setNatural({
                w: e.currentTarget.naturalWidth,
                h: e.currentTarget.naturalHeight,
              })
            }
            style={placed}
          />
        ) : (
          <p className="secondary pv-note">
            {src.status === "loading" ? "Loading" : src.text}
          </p>
        )}
        {measuring && src.status === "ready" && natural.w > 0 && (
          <svg
            className="pv-ruler"
            viewBox={`0 0 ${natural.w} ${natural.h}`}
            preserveAspectRatio="none"
            style={placed}
            aria-hidden="true"
          >
            {[points.slice(0, 2), points.slice(2, 4)].map((pair, i) => {
              const [a, b] = pair;
              const kind = i === 0 ? "bumper" : "target";
              return (
                <g key={kind} data-kind={kind}>
                  {a && b && <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />}
                  {pair.map((p) => (
                    <circle
                      key={`${p[0]},${p[1]}`}
                      cx={p[0]}
                      cy={p[1]}
                      r={dot}
                    />
                  ))}
                </g>
              );
            })}
          </svg>
        )}
      </div>
      <div className="pv-foot">
        {measuring && (
          <div className="pv-measure" role="status">
            <p>
              {measured.kind === "done" ? (
                <>
                  <strong>{inchesText(measured.inches)}</strong>
                  {
                    ". Rough: right only for things about as far away as the bumper. Lines pointing at the camera come out short."
                  }
                </>
              ) : measured.kind === "tooClose" ? (
                "The bumper taps are too close together. Zoom in and start again."
              ) : (
                measured.text
              )}
            </p>
            <div className="actions">
              <label className="pv-bumper-in">
                Bumper height (in)
                <input
                  type="number"
                  inputMode="decimal"
                  min={bumperInRange.min}
                  max={bumperInRange.max}
                  step={0.25}
                  value={bumperText}
                  onChange={(e) => setBumperText(e.currentTarget.value)}
                  onBlur={() => {
                    setBumperText(String(bumperIn));
                    writeBumperIn(bumperIn);
                  }}
                />
              </label>
              <button
                type="button"
                className="btn"
                disabled={points.length === 0}
                onClick={() => setPoints([])}
              >
                Start again
              </button>
            </div>
            <p className="secondary">
              Check the bumper height in the game manual.
            </p>
          </div>
        )}
        {photo.detail && <p className="secondary">{photo.detail}</p>}
        {photo.bumper && (
          <BumperNote key={photo.id} target={photo.bumper} check />
        )}
        {confirming ? (
          <fieldset className="pv-confirm" aria-label="Delete this photo">
            <span>Delete this photo?</span>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setConfirming(false);
                onDelete?.(photo);
              }}
            >
              Delete
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setConfirming(false)}
            >
              Keep
            </button>
          </fieldset>
        ) : (
          <div className="actions">
            {many && (
              <>
                <button type="button" className="btn" onClick={() => go(-1)}>
                  Previous
                </button>
                <button type="button" className="btn" onClick={() => go(1)}>
                  Next
                </button>
              </>
            )}
            {onDelete && (
              <button
                type="button"
                className="btn"
                onClick={() => setConfirming(true)}
              >
                Delete photo
              </button>
            )}
          </div>
        )}
        <p className="secondary pv-help">
          Pinch, scroll or double-tap to zoom. Drag to look around. Swipe or use
          the arrow keys for the next photo.
        </p>
      </div>
    </dialog>
  );
}
