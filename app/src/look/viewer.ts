import { downloadPhoto } from "../photos/service";
import type { TeamLook } from "./document";
import {
  clampTurn,
  clampView,
  type Direction,
  distance,
  dragTurn,
  flingStep,
  flings,
  isWheelNotch,
  jumpView,
  lockDrag,
  nearest,
  startDrag,
  trackVelocity,
  turnRange,
  type Velocity,
  type View,
  wanted,
  zoomView,
} from "./viewMath";

export type ViewerStatus = "loading" | "ready" | "failed";

export interface Viewer {
  jump(name: Direction): void;
  reset(): void;
  zoomBy(factor: number): void;
  turnBy(dx: number, dy: number): void;
  dispose(): void;
}

interface Hooks {
  onShow(photo: number): void;
  onStatus(status: ViewerStatus): void;
}

const keepDecoded = () => (matchMedia("(pointer: coarse)").matches ? 24 : 48);
const loadsAtOnce = 4;
const failuresToGiveUp = 4;

export function createViewer(
  canvas: HTMLCanvasElement,
  look: TeamLook,
  hooks: Hooks,
): Viewer {
  const context = canvas.getContext("2d", { alpha: true });
  const azs = look.photos.map((p) => p.az);
  const els = look.photos.map((p) => p.el);
  const poses = { azs, els };
  const range = turnRange(azs);
  const heights = { min: Math.min(...els), max: Math.max(...els) };
  const keep = keepDecoded();
  const W = look.w;
  const H = look.h;
  const start = azs[0] ?? 0;
  const home: View = { az: start, el: els[0] ?? 0, zoom: 1, px: 0, py: 0 };

  let view = home;
  let shown = -1;
  let frame = 0;
  let direction: 1 | -1 = 1;
  let disposed = false;
  let failures = 0;
  let ready = false;
  let drawn: ImageBitmap | null = null;

  const cache = new Map<number, ImageBitmap | null>();
  let queue: number[] = [];
  let inflight = 0;

  function evict() {
    while (cache.size > keep) {
      let victim: number | null = null;
      for (const [index, bitmap] of cache) {
        if (bitmap && bitmap !== drawn && index !== shown) {
          victim = index;
          break;
        }
      }
      if (victim === null) return;
      cache.get(victim)?.close();
      cache.delete(victim);
    }
  }

  async function load(index: number) {
    const photo = look.photos[index];
    if (!photo) return;
    try {
      const result = await downloadPhoto(photo.key);
      if (result.type !== "ok") throw new Error("not loaded");
      const bitmap = await createImageBitmap(result.blob);
      if (disposed || !cache.has(index)) return bitmap.close();
      cache.set(index, bitmap);
      evict();
      redraw();
    } catch {
      cache.delete(index);
      if (++failures >= failuresToGiveUp && !ready) hooks.onStatus("failed");
    } finally {
      inflight--;
      pump();
    }
  }

  function pump() {
    while (!disposed && inflight < loadsAtOnce && queue.length > 0) {
      const index = queue.shift() as number;
      if (cache.has(index)) continue;
      cache.set(index, null);
      inflight++;
      void load(index);
    }
  }

  function request(list: number[]) {
    queue = list.filter((i) => !cache.has(i));
    for (const i of list) {
      const held = cache.get(i);
      if (held) {
        cache.delete(i);
        cache.set(i, held);
      }
    }
    pump();
  }

  function nearestReady(): ImageBitmap | null {
    let best: ImageBitmap | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const [index, bitmap] of cache) {
      if (!bitmap) continue;
      const d = distance(poses, index, view.az, view.el);
      if (d < bestDistance) {
        bestDistance = d;
        best = bitmap;
      }
    }
    return best;
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(box.width * scale);
    const h = Math.round(box.height * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    draw();
  }

  function draw() {
    frame = 0;
    if (!context || disposed) return;
    const cw = canvas.width;
    const ch = canvas.height;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, cw, ch);
    const { best } = nearest(poses, view.az, view.el);
    if (best < 0) return;
    const image = cache.get(best) ?? nearestReady() ?? drawn;
    if (image) {
      const s = Math.min(cw / W, ch / H) * view.zoom;
      context.setTransform(
        s,
        0,
        0,
        s,
        cw / 2 - (W / 2 + view.px) * s,
        ch / 2 - (H / 2 + view.py) * s,
      );
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, W, H);
      drawn = image;
      if (!ready) {
        ready = true;
        hooks.onStatus("ready");
      }
    }
    if (best !== shown) {
      shown = best;
      hooks.onShow(best);
      request(wanted(poses, range, view.az, view.el, direction));
    }
  }

  const redraw = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };

  const photoScale = () => {
    const box = canvas.getBoundingClientRect();
    return Math.min(box.width / W, box.height / H);
  };

  const setView = (next: View) => {
    view = clampView(next, W, H);
    redraw();
  };

  function turnBy(dx: number, dy: number) {
    const t = dragTurn(
      dx,
      dy,
      canvas.clientWidth,
      canvas.clientHeight,
      heights.max - heights.min,
    );
    if (t.az !== 0) direction = t.az > 0 ? 1 : -1;
    setView({
      ...view,
      az: clampTurn(view.az + t.az, range),
      el: Math.min(heights.max, Math.max(heights.min, view.el + t.el)),
    });
  }

  function zoomAt(factor: number, clientX: number, clientY: number) {
    const box = canvas.getBoundingClientRect();
    const s = photoScale();
    setView(
      zoomView(
        view,
        factor,
        (clientX - box.left - box.width / 2) / s,
        (clientY - box.top - box.height / 2) / s,
        W,
        H,
      ),
    );
  }

  function zoomCentre(factor: number) {
    const box = canvas.getBoundingClientRect();
    zoomAt(factor, box.left + box.width / 2, box.top + box.height / 2);
  }

  function pan(dx: number, dy: number) {
    const s = photoScale() * view.zoom;
    setView({ ...view, px: view.px - dx / s, py: view.py - dy / s });
  }

  let fling = 0;
  let velocity: Velocity = { x: 0, y: 0 };
  let lastMove = 0;
  let drag = startDrag();

  const stopFling = () => {
    cancelAnimationFrame(fling);
    fling = 0;
  };

  function startFling() {
    stopFling();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!flings(velocity)) return;
    let t = performance.now();
    const step = (now: number) => {
      const s = flingStep(velocity, now - t);
      t = now;
      velocity = s.v;
      turnBy(s.dx, s.dy);
      fling = s.done ? 0 : requestAnimationFrame(step);
    };
    fling = requestAnimationFrame(step);
  }

  const points = new Map<number, { x: number; y: number; right: boolean }>();
  let pinched = false;
  let last: { d: number; x: number; y: number } | null = null;
  let tap: { t: number; x: number; y: number } | null = null;
  let lastTap = 0;

  const pair = () => {
    const [a, b] = [...points.values()];
    return a && b
      ? {
          d: Math.hypot(a.x - b.x, a.y - b.y),
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
        }
      : null;
  };

  const doubleTapZoom = (x: number, y: number) =>
    zoomAt(view.zoom > 1.2 ? 1 / view.zoom : 2.5, x, y);

  const onDown = (e: PointerEvent) => {
    stopFling();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
    }
    points.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      right: e.button === 2,
    });
    if (points.size === 2) pinched = true;
    if (points.size === 1) {
      drag = startDrag();
      velocity = { x: 0, y: 0 };
      lastMove = performance.now();
    }
    last = pair();
    tap =
      points.size === 1 && !pinched && e.pointerType !== "mouse"
        ? { t: Date.now(), x: e.clientX, y: e.clientY }
        : null;
  };

  const onMove = (e: PointerEvent) => {
    const p = points.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (points.size === 2) {
      const now = pair();
      if (now && last && last.d > 0) {
        zoomAt(now.d / last.d, now.x, now.y);
        pan(now.x - last.x, now.y - last.y);
      }
      last = now;
    } else if (points.size === 1 && !pinched) {
      if (p.right && view.zoom > 1) {
        pan(dx, dy);
        return;
      }
      const locked = lockDrag(drag, dx, dy);
      drag = locked.drag;
      const now = performance.now();
      velocity = trackVelocity(velocity, locked.dx, locked.dy, now - lastMove);
      lastMove = now;
      turnBy(locked.dx, locked.dy);
    }
  };

  const onUp = (e: PointerEvent) => {
    const turning = points.size === 1 && !pinched;
    points.delete(e.pointerId);
    last = pair();
    if (
      tap &&
      points.size === 0 &&
      Date.now() - tap.t < 250 &&
      Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10
    ) {
      const now = Date.now();
      if (now - lastTap < 350) {
        doubleTapZoom(e.clientX, e.clientY);
        lastTap = 0;
      } else lastTap = now;
    } else if (
      turning &&
      e.type === "pointerup" &&
      performance.now() - lastMove < 80
    ) {
      startFling();
    }
    if (points.size === 0) {
      pinched = false;
      tap = null;
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    stopFling();
    if (e.ctrlKey) zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    else if (isWheelNotch(e as WheelEvent & { wheelDeltaY?: number })) {
      zoomAt(Math.exp(-Math.sign(e.deltaY) * 0.15), e.clientX, e.clientY);
    } else turnBy(-e.deltaX, -e.deltaY);
  };

  let gestureScale = 1;
  const onGestureStart = (e: Event) => {
    e.preventDefault();
    gestureScale = (e as Event & { scale: number }).scale;
  };
  const onGestureChange = (e: Event) => {
    e.preventDefault();
    if (points.size > 0) return;
    const { scale, clientX, clientY } = e as Event & {
      scale: number;
      clientX: number;
      clientY: number;
    };
    zoomAt(scale / gestureScale, clientX, clientY);
    gestureScale = scale;
  };

  const onKey = (e: KeyboardEvent) => {
    const fine = e.shiftKey ? 0.2 : 1;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-30, 0],
      ArrowRight: [30, 0],
      ArrowUp: [0, -30],
      ArrowDown: [0, 30],
    };
    const move = moves[e.key];
    if (move) turnBy(move[0] * fine, move[1] * fine);
    else if (e.key === "+" || e.key === "=") zoomCentre(1.25);
    else if (e.key === "-") zoomCentre(0.8);
    else if (e.key === "Home") setView(home);
    else return;
    stopFling();
    e.preventDefault();
  };

  const stop = (e: Event) => e.preventDefault();
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("contextmenu", stop);
  const onDouble = (e: MouseEvent) => doubleTapZoom(e.clientX, e.clientY);
  canvas.addEventListener("dblclick", onDouble);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("gesturestart", onGestureStart);
  canvas.addEventListener("gesturechange", onGestureChange);
  canvas.addEventListener("keydown", onKey);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  hooks.onStatus("loading");
  request(wanted(poses, range, view.az, view.el, direction));

  return {
    jump: (name) => {
      stopFling();
      setView(jumpView(name, view, start, heights, range));
    },
    reset: () => {
      stopFling();
      setView(home);
    },
    zoomBy: (factor) => {
      stopFling();
      zoomCentre(factor);
    },
    turnBy: (dx, dy) => {
      stopFling();
      turnBy(dx, dy);
    },
    dispose() {
      disposed = true;
      stopFling();
      observer.disconnect();
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("contextmenu", stop);
      canvas.removeEventListener("dblclick", onDouble);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("gesturestart", onGestureStart);
      canvas.removeEventListener("gesturechange", onGestureChange);
      canvas.removeEventListener("keydown", onKey);
      for (const bitmap of cache.values()) bitmap?.close();
      cache.clear();
      queue = [];
      drawn = null;
    },
  };
}
