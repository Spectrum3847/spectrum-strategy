import type { CSSProperties } from "react";

export const chartMotionMs = 300;

const rowStepMs = 12;
const rowSteps = 8;
export const motionTailMs = rowStepMs * rowSteps + 80;

export function rowDelay(index: number): CSSProperties {
  return {
    "--d": `${Math.min(index, rowSteps) * rowStepMs}ms`,
  } as CSSProperties;
}

export type ChartPhase = "wait" | "in" | "still";

export type PhaseInput = {
  playing: boolean;
  reducedMotion: boolean;
  canObserve: boolean;
};

export function createChartSession() {
  const seen = new Set<string>();
  return {
    phase(name: string, input: PhaseInput): ChartPhase {
      if (input.reducedMotion || !input.canObserve) return "still";
      if (input.playing) return "in";
      return seen.has(name) ? "still" : "wait";
    },
    markSeen(name: string) {
      seen.add(name);
    },
  };
}

export const chartSession = createChartSession();
