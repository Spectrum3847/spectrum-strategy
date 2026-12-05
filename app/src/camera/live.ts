import { sharpness } from "../photos/checks";
import type { FrameWhy } from "./framing";

export const liveLimits = {
  sharpMin: 100,
  lightLo: 0.15,
  lightHi: 0.85,
  clipMax: 0.2,
} as const;

export interface LiveLight {
  sharp: number;
  light: number;
  clipped: number;
}

export function measureLive(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
): LiveLight {
  const n = width * height;
  let sum = 0;
  let clip = 0;
  for (let j = 0; j < n * 4; j += 4) {
    const y =
      0.299 * (rgba[j] ?? 0) +
      0.587 * (rgba[j + 1] ?? 0) +
      0.114 * (rgba[j + 2] ?? 0);
    sum += y;
    if (y > 250 || y < 5) clip++;
  }
  return {
    sharp: sharpness({ data: rgba, width, height }),
    light: n ? sum / n / 255 : 0,
    clipped: n ? clip / n : 0,
  };
}

export const isSharp = (m: LiveLight) => m.sharp >= liveLimits.sharpMin;

export function lightIssue(m: LiveLight): "dark" | "bright" | null {
  if (m.light < liveLimits.lightLo) return "dark";
  if (m.light > liveLimits.lightHi || m.clipped > liveLimits.clipMax) {
    return "bright";
  }
  return null;
}

export function vote<T>(values: readonly T[]): T | undefined {
  const counts = new Map<T, number>();
  let best: T | undefined;
  let most = 0;
  for (const v of values) {
    const c = (counts.get(v) ?? 0) + 1;
    counts.set(v, c);
    if (c >= most) {
      most = c;
      best = v;
    }
  }
  return best;
}

export type ReadState = "idle" | "reading" | "confirmed" | "missed";

export interface LiveView {
  sharp: boolean;
  light: "dark" | "bright" | null;
  framing: { number: boolean; why: FrameWhy } | null;
  read: ReadState;
}

export const stepBack: Partial<Record<FrameWhy, string>> = {
  "bumper cut off at the side":
    "Step back. The bumper runs off the side of the picture",
  "bumper fills the width": "Step back. The bumper fills the picture",
  "bumper cut off at the bottom":
    "Step back or tilt down. The bumper runs off the bottom",
  "no room above the bumper":
    "Step back or tilt up. Leave room for the top of the robot",
};

export const framingFits = (why: FrameWhy) => !stepBack[why];

export function advice(
  v: LiveView,
  team: number,
): { text: string; ready: boolean } {
  if (!v.sharp)
    return { text: "Hold steady. The picture is blurry", ready: false };
  if (v.light === "dark") {
    return { text: "Too dark. Add light or step closer", ready: false };
  }
  if (v.light === "bright") {
    return { text: "Too bright. Avoid lights and windows", ready: false };
  }
  const f = v.framing;
  if (f?.number && !framingFits(f.why)) {
    return { text: stepBack[f.why] ?? "", ready: false };
  }
  if (f && !f.number) {
    return { text: "Turn so the bumper number shows", ready: false };
  }
  return {
    text:
      v.read === "confirmed" ? `Ready. Bumper reads ${team}` : "Ready to take",
    ready: true,
  };
}

export interface Mark {
  label: string;
  ok: boolean | null;
}

export function marks(v: LiveView, team: number, canRead: boolean): Mark[] {
  const out: Mark[] = [
    { label: v.sharp ? "Sharp" : "Blurry", ok: v.sharp },
    {
      label:
        v.light === "dark"
          ? "Too dark"
          : v.light === "bright"
            ? "Too bright"
            : "Light",
      ok: v.light === null,
    },
  ];
  const f = v.framing;
  if (!f) return out;
  out.push({
    label: f.number ? "Bumper number" : "No bumper number",
    ok: f.number,
  });
  out.push(
    !f.number
      ? { label: "Robot fit unknown", ok: null }
      : framingFits(f.why)
        ? { label: "Robot seems to fit", ok: null }
        : { label: "Step back", ok: false },
  );
  if (canRead) {
    out.push(
      v.read === "confirmed"
        ? { label: `Reads ${team}`, ok: true }
        : v.read === "reading"
          ? { label: "Reading the number", ok: null }
          : v.read === "missed"
            ? { label: "Number not read", ok: null }
            : { label: "Number", ok: null },
    );
  }
  return out;
}
