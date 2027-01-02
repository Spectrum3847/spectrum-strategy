import type { ReadState } from "./live";

export const aimLimits = {
  settleMs: 600,
  keepMs: 1500,
  retryMs: 1500,
  tries: 3,
  awayMs: 1000,
};

export interface AimSample {
  now: number;
  aiming: boolean;
  keepable: boolean;
  sharp: number;
}

export function createAim(limits = aimLimits) {
  let best: { sharp: number; at: number } | null = null;
  let since: number | null = null;
  let away: number | null = null;
  let tries = 0;
  let nextTry = 0;
  let reading = false;
  let confirmed = false;

  return {
    step(s: AimSample): { keep: boolean; read: boolean } {
      if (!s.aiming) {
        away ??= s.now;
        if (s.now - away > limits.awayMs && !reading) {
          since = null;
          best = null;
          tries = 0;
          confirmed = false;
        }
        return { keep: false, read: false };
      }
      away = null;
      since ??= s.now;
      if (best && s.now - best.at > limits.keepMs) best = null;
      const keep = s.keepable && (!best || s.sharp > best.sharp);
      if (keep) best = { sharp: s.sharp, at: s.now };
      const read =
        !reading &&
        !confirmed &&
        best !== null &&
        tries < limits.tries &&
        s.now - since >= limits.settleMs &&
        s.now >= nextTry;
      if (read) {
        tries++;
        best = null;
        reading = true;
      }
      return { keep, read };
    },
    done(ok: boolean, now: number) {
      reading = false;
      confirmed = ok;
      nextTry = now + limits.retryMs;
    },
    state(): ReadState {
      if (reading) return "reading";
      if (confirmed) return "confirmed";
      return tries >= limits.tries ? "missed" : "idle";
    },
  };
}
