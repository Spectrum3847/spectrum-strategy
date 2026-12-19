export const maxZoom = 8;
const doubleTapZoom = 3;

export interface Size {
  w: number;
  h: number;
}

export interface Pose {
  scale: number;
  x: number;
  y: number;
}

export const home: Pose = { scale: 1, x: 0, y: 0 };

export function fitSize(photo: Size, stage: Size): Size {
  if (photo.w <= 0 || photo.h <= 0 || stage.w <= 0 || stage.h <= 0) {
    return { w: 0, h: 0 };
  }
  const k = Math.min(stage.w / photo.w, stage.h / photo.h);
  return { w: photo.w * k, h: photo.h * k };
}

export function clampPan(pose: Pose, fit: Size, stage: Size): Pose {
  const mx = Math.max(0, (fit.w * pose.scale - stage.w) / 2);
  const my = Math.max(0, (fit.h * pose.scale - stage.h) / 2);
  return {
    scale: pose.scale,
    x: Math.min(mx, Math.max(-mx, pose.x)) + 0,
    y: Math.min(my, Math.max(-my, pose.y)) + 0,
  };
}

export function zoomAt(
  pose: Pose,
  to: number,
  px: number,
  py: number,
  fit: Size,
  stage: Size,
): Pose {
  const scale = Math.min(maxZoom, Math.max(1, to));
  if (scale === 1) return home;
  const k = scale / pose.scale;
  return clampPan(
    { scale, x: px - (px - pose.x) * k, y: py - (py - pose.y) * k },
    fit,
    stage,
  );
}

export const wheelScale = (scale: number, deltaY: number) =>
  scale * Math.exp(-deltaY * 0.0025);

export const pinchScale = (
  startScale: number,
  startGap: number,
  gap: number,
) => (startGap > 0 ? (startScale * gap) / startGap : startScale);

export const doubleTapScale = (scale: number) =>
  scale > 1 ? 1 : doubleTapZoom;

export const stepIndex = (i: number, delta: number, count: number) =>
  count === 0 ? 0 : (((i + delta) % count) + count) % count;

export function swipeStep(
  dx: number,
  dy: number,
  ms: number,
  scale: number,
): 1 | -1 | 0 {
  if (scale > 1 || ms >= 400) return 0;
  if (Math.abs(dx) <= 60 || Math.abs(dx) <= Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}

export const isTap = (dx: number, dy: number) =>
  Math.abs(dx) < 6 && Math.abs(dy) < 6;
