export type Point = [number, number];

export const defaultBumperIn = 5;
export const bumperInRange = { min: 2, max: 12 } as const;

const minRulerPx = 4;

const length = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export const clampBumperIn = (v: number) =>
  Number.isFinite(v) && v > 0
    ? Math.min(bumperInRange.max, Math.max(bumperInRange.min, v))
    : defaultBumperIn;

export const addPoint = (points: readonly Point[], p: Point): Point[] =>
  points.length >= 4 ? [p] : [...points, p];

export type Measured =
  | { kind: "step"; text: string }
  | { kind: "tooClose" }
  | { kind: "done"; inches: number };

export function measure(points: readonly Point[], bumperIn: number): Measured {
  const [a, b, c, d] = points;
  if (!a) {
    return {
      kind: "step",
      text: "Tap where the bumper fabric starts at the top. Zoom in first for a better ruler.",
    };
  }
  if (!b) {
    return {
      kind: "step",
      text: "Tap where the bumper fabric ends at the bottom, straight below.",
    };
  }
  if (length(a, b) < minRulerPx) return { kind: "tooClose" };
  if (!c) {
    return {
      kind: "step",
      text: "Tap one end of what to measure. For robot height, the bottom of the bumper, not a cart.",
    };
  }
  if (!d) return { kind: "step", text: "Tap the other end." };
  return { kind: "done", inches: (length(c, d) / length(a, b)) * bumperIn };
}

export function inchesText(inches: number): string {
  const whole = Math.round(inches);
  return inches >= 24
    ? `About ${whole} in (${(inches / 12).toFixed(1)} ft)`
    : `About ${whole} in`;
}

const key = "ss.photos.bumperIn";

export function readBumperIn(): number {
  try {
    const v = Number(localStorage.getItem(key));
    return v > 0 ? clampBumperIn(v) : defaultBumperIn;
  } catch {
    return defaultBumperIn;
  }
}

export function writeBumperIn(v: number) {
  try {
    localStorage.setItem(key, String(v));
  } catch {
  }
}
