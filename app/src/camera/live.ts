import { sharpness } from "../photos/checks";
import type { FrameWhy } from "./framing";

export const liveLimits = {
  sharpMin: 100,
  sharpRel: 0.25,
  sharpMs: 1500,
  lightLo: 0.15,
  lightHi: 0.85,
  clipMax: 0.25,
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
    if (y > 250) clip++;
  }
  return {
    sharp: sharpness({ data: rgba, width, height }),
    light: n ? sum / n / 255 : 0,
    clipped: n ? clip / n : 0,
  };
}

export function createBlur(limits = liveLimits) {
  const seen: { at: number; sharp: number }[] = [];
  const votes: boolean[] = [];
  return (now: number, sharp: number): boolean => {
    seen.push({ at: now, sharp });
    while ((seen[0]?.at ?? now) < now - limits.sharpMs) seen.shift();
    const top = Math.max(...seen.map((s) => s.sharp));
    votes.push(sharp < limits.sharpMin || sharp < limits.sharpRel * top);
    if (votes.length > 3) votes.shift();
    return votes.filter(Boolean).length >= 2;
  };
}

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
  "too close": "Step back a little. The camera is very close to the bumper",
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
  return {
    text:
      v.read === "confirmed"
        ? `Ready. Bumper reads ${team}`
        : f && !f.number
          ? "Ready to take. No bumper number seen yet"
          : "Ready to take",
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
  out.push(
    f.number
      ? { label: "Bumper number", ok: true }
      : { label: "No bumper number", ok: null },
  );
  if (f.number && !framingFits(f.why)) {
    out.push({ label: "Too close", ok: false });
  }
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
