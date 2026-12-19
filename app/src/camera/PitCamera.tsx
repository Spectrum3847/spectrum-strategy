import { useEffect, useRef, useState } from "react";
import { type CameraState, stateOf } from "../scout/ScanCamera";
import { createAim } from "./aim";
import { analyseFrame, type FrameBox, type FrameWhy } from "./framing";
import {
  advice,
  createBlur,
  framingFits,
  type LiveView,
  lightIssue,
  marks,
  measureLive,
  vote,
} from "./live";
import { uprightTurn } from "./upright";
import "./camera.css";

export const canUseCamera = () =>
  typeof navigator !== "undefined" &&
  typeof navigator.mediaDevices?.getUserMedia === "function" &&
  typeof matchMedia === "function" &&
  matchMedia("(pointer: coarse)").matches;

const sampleMs = 200;
const sampleWidth = 320;
const historyLength = 5;
const fabricAim = 0.03;

const messages: Record<Exclude<CameraState, "scanning">, string> = {
  starting: "Starting the camera. Allow camera access if the browser asks.",
  denied:
    "Camera access is blocked. Allow the camera for this site in the browser settings, or choose a photo instead.",
  missing: "No camera is available here. Choose a photo instead.",
  error: "The camera could not start. Choose a photo instead.",
};

interface Sample {
  why: FrameWhy;
  bumper: boolean;
  box: FrameBox | null;
}

function Icon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} />
    </svg>
  );
}

const check = "M20 6L9 17l-5-5";
const alert =
  "M12 8v5M12 16.5v.5M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z";
const cross = "M6 6l12 12M18 6L6 18";

function fitted(stageW: number, stageH: number, w: number, h: number) {
  const k = Math.min(stageW / w, stageH / h);
  return {
    x: (stageW - w * k) / 2,
    y: (stageH - h * k) / 2,
    w: w * k,
    h: h * k,
  };
}

function drawBox(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  box: FrameBox | null,
  fits: boolean,
) {
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.clearRect(0, 0, w, h);
  if (!box || !video.videoWidth) return;
  const f = fitted(w, h, video.videoWidth, video.videoHeight);
  const x0 = f.x + box.left * f.w;
  const x1 = f.x + (1 - box.right) * f.w;
  const y0 = f.y + box.top * f.h;
  const y1 = f.y + (1 - box.bottom) * f.h;
  const css = getComputedStyle(canvas);
  g.lineJoin = "round";
  g.lineWidth = 5 * dpr;
  g.strokeStyle = "rgb(0 0 0 / 0.55)";
  g.strokeRect(x0, y0, x1 - x0, y1 - y0);
  g.lineWidth = 3 * dpr;
  g.strokeStyle = css.getPropertyValue(fits ? "--cam-good" : "--cam-warn");
  g.strokeRect(x0, y0, x1 - x0, y1 - y0);
}

type StillCapture = new (
  track: MediaStreamTrack,
) => {
  takePhoto(settings?: { fillLightMode?: string }): Promise<Blob>;
  getPhotoCapabilities?(): Promise<{ fillLightMode?: string[] }>;
};

const fullPhotoMs = 3000;

export async function fullPhoto(track: MediaStreamTrack | undefined) {
  const Capture = (globalThis as { ImageCapture?: StillCapture }).ImageCapture;
  if (!track || typeof Capture !== "function") return null;
  const take = async () => {
    const capture = new Capture(track);
    const caps = await capture.getPhotoCapabilities?.().catch(() => null);
    return caps?.fillLightMode?.includes("off")
      ? capture.takePhoto({ fillLightMode: "off" })
      : capture.takePhoto();
  };
  try {
    const blob = await Promise.race([
      take(),
      new Promise<null>((done) => setTimeout(() => done(null), fullPhotoMs)),
    ]);
    return blob && blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

function pixelsOf(src: CanvasImageSource, width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = Math.max(1, Math.round((128 * height) / width));
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(src, 0, 0, c.width, c.height);
  return g.getImageData(0, 0, c.width, c.height);
}

async function upright(blob: Blob, preview: HTMLCanvasElement) {
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    return blob;
  }
  try {
    const photo = pixelsOf(bmp, bmp.width, bmp.height);
    const want = pixelsOf(preview, preview.width, preview.height);
    if (!photo || !want) return blob;
    const turn = uprightTurn(photo, want);
    if (turn === 0) return blob;
    const c = document.createElement("canvas");
    c.width = turn === 180 ? bmp.width : bmp.height;
    c.height = turn === 180 ? bmp.height : bmp.width;
    const g = c.getContext("2d");
    if (!g) return blob;
    g.translate(c.width / 2, c.height / 2);
    g.rotate((turn * Math.PI) / 180);
    g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
    return (
      (await new Promise<Blob | null>((done) =>
        c.toBlob(done, "image/jpeg", 0.92),
      )) ?? blob
    );
  } finally {
    bmp.close();
  }
}

export function PitCamera({
  team,
  teams,
  title,
  hint,
  bumper,
  onShot,
  onChoose,
  onClose,
}: {
  team: number;
  teams: readonly number[];
  title: string;
  hint: string;
  bumper: boolean;
  onShot(file: File): void;
  onChoose(): void;
  onClose(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<CameraState>("starting");
  const [view, setView] = useState<LiveView | null>(null);
  const shutter = useRef<HTMLButtonElement>(null);
  const shooting = useRef(false);
  const [taking, setTaking] = useState(false);
  const canRead =
    bumper && typeof WebAssembly === "object" && teams.length >= 2;
  const teamsKey = teams.join(",");

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", "");
  }, []);

  useEffect(() => {
    const hide = () => {
      if (document.hidden) onClose();
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [onClose]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed by value
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    const small = document.createElement("canvas");
    const sctx = small.getContext("2d", { willReadFrequently: true });
    const best = document.createElement("canvas");
    const history: Sample[] = [];
    const aim = createAim();
    const blurry = createBlur();

    async function read() {
      try {
        const frame = await createImageBitmap(best);
        try {
          const { readFrame } = await import("../bumper/engine");
          const result = await readFrame(frame, team, teams);
          aim.done(result.ok, performance.now());
        } finally {
          frame.close();
        }
      } catch (error) {
        console.warn("Live bumper read failed", error);
        aim.done(false, performance.now());
      }
      if (!stopped) setView((v) => v && { ...v, read: aim.state() });
    }

    function sample(el: HTMLVideoElement) {
      const vw = el.videoWidth;
      const vh = el.videoHeight;
      if (!sctx || !vw || !vh) return;
      const w = sampleWidth;
      const h = Math.max(1, Math.round((sampleWidth * vh) / vw));
      small.width = w;
      small.height = h;
      sctx.drawImage(el, 0, 0, w, h);
      const px = sctx.getImageData(0, 0, w, h).data;
      const m = measureLive(px, w, h);
      const now = performance.now();
      const sharp = !blurry(now, m.sharp);
      let framing: LiveView["framing"] = null;
      let box: FrameBox | null = null;
      if (bumper) {
        const f = analyseFrame(px, w, h);
        history.push({ why: f.why, bumper: f.bumper, box: f.box });
        if (history.length > historyLength) history.shift();
        const why = vote(history.map((s) => s.why)) ?? f.why;
        const number = vote(history.map((s) => s.bumper)) ?? f.bumper;
        framing = { number, why };
        box = number
          ? ([...history].reverse().find((s) => s.why === why && s.box)?.box ??
            null)
          : null;
        if (canRead) {
          const seen = f.bumper || f.fabric >= fabricAim;
          const step = aim.step({
            now,
            aiming: number || f.fabric >= fabricAim,
            keepable: seen && sharp,
            sharp: m.sharp,
          });
          if (step.keep) {
            best.width = vw;
            best.height = vh;
            best.getContext("2d")?.drawImage(el, 0, 0);
          }
          if (step.read) void read();
        }
      }
      const canvas = overlay.current;
      if (canvas)
        drawBox(canvas, el, box, framing ? framingFits(framing.why) : true);
      setView({ sharp, light: lightIssue(m), framing, read: aim.state() });
    }

    async function run() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setState("missing");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch (error) {
        if (!stopped) setState(stateOf(error));
        return;
      }
      const el = video.current;
      if (stopped || !el) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      el.srcObject = stream;
      try {
        await el.play?.();
      } catch {
        for (const track of stream.getTracks()) track.stop();
        el.srcObject = null;
        if (!stopped) setState("error");
        return;
      }
      if (stopped) return;
      setState("scanning");
      timer = setInterval(() => sample(el), sampleMs);
    }
    void run();

    return () => {
      stopped = true;
      clearInterval(timer);
      if (stream) for (const track of stream.getTracks()) track.stop();
      if (video.current) video.current.srcObject = null;
    };
  }, [bumper, canRead, team, teamsKey]);

  useEffect(() => {
    if (state === "scanning") shutter.current?.focus();
  }, [state]);

  async function shoot() {
    const el = video.current;
    const c = still.current;
    if (!el?.videoWidth || !c || shooting.current) return;
    c.width = el.videoWidth;
    c.height = el.videoHeight;
    const g = c.getContext("2d");
    if (!g) return;
    shooting.current = true;
    setTaking(true);
    try {
      g.drawImage(el, 0, 0);
      el.pause();
      const src = el.srcObject;
      const track =
        src && "getVideoTracks" in src ? src.getVideoTracks()[0] : undefined;
      const full = await fullPhoto(track);
      const blob =
        (full && (await upright(full, c))) ??
        (await new Promise<Blob | null>((done) =>
          c.toBlob(done, "image/jpeg", 0.92),
        ));
      if (blob) {
        const type = blob.type || "image/jpeg";
        const ext = type === "image/png" ? "png" : "jpg";
        onShot(new File([blob], `${team}-camera.${ext}`, { type }));
      }
    } finally {
      shooting.current = false;
    }
    close();
  }

  function close() {
    const el = dialog.current;
    if (el && typeof el.close === "function" && el.open) el.close();
    else onClose();
  }

  const live = state === "scanning" && view;
  const said = live ? advice(view, team) : null;
  return (
    <dialog
      ref={dialog}
      className="pit-camera"
      aria-label={`Camera, ${title}`}
      onClose={onClose}
    >
      <div className="cam-bar">
        <p className="cam-title">
          <strong>{`Team ${team}: ${title}`}</strong>
          <span className="secondary">{hint}</span>
        </p>
        <button
          type="button"
          className="btn cam-close"
          aria-label="Close the camera"
          onClick={close}
        >
          <Icon d={cross} />
        </button>
      </div>
      <div className="cam-stage">
        <video ref={video} playsInline muted aria-label="Camera view" />
        <canvas ref={still} className="cam-still" hidden={!taking} />
        <canvas ref={overlay} className="cam-overlay" />
        {state !== "scanning" && (
          <p className="cam-msg" role="status">
            {messages[state]}
          </p>
        )}
      </div>
      <div className="cam-foot">
        <p
          className="cam-advice"
          data-ready={said?.ready ?? false}
          role="status"
          aria-live="polite"
        >
          {said && <Icon d={said.ready ? check : alert} />}
          {said?.text}
        </p>
        {live && (
          <ul className="plain cam-marks" aria-label="Checks">
            {marks(view, team, canRead).map((m) => (
              <li key={m.label} className="cam-mark" data-ok={m.ok}>
                {m.ok !== null && <Icon d={m.ok ? check : alert} />}
                {m.label}
              </li>
            ))}
          </ul>
        )}
        <div className="cam-actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              onChoose();
              close();
            }}
          >
            Choose photo
          </button>
          <button
            type="button"
            className="cam-shutter"
            ref={shutter}
            aria-label="Take the photo"
            disabled={state !== "scanning" || taking}
            onClick={() => void shoot()}
          />
        </div>
      </div>
    </dialog>
  );
}
