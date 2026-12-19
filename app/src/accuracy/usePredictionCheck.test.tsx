// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePredictionCheck } from "./usePredictionCheck";

const state = vi.hoisted(() => ({
  forecasts: "loading" as "loading" | "ready" | "failed",
}));

vi.mock("../scout/ScoutData", () => ({
  useScoutData: () => ({ eventKey: "2026test" }),
}));
vi.mock("../data/useTbaEvent", () => ({
  useTbaEvent: () => ({ status: "ready", matches: [] }),
}));
vi.mock("../match/useOutside", () => ({
  useForecasts: () => ({ status: state.forecasts, data: null }),
}));
vi.mock("../corrections/useCorrectedEntries", () => ({
  useCorrectedEntries: () => ({ ready: true, items: [] }),
}));
vi.mock("../now/myTeam", () => ({ useMyTeam: () => null }));

beforeEach(() => {
  vi.useFakeTimers();
  state.forecasts = "loading";
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("prediction check readiness", () => {
  it("waits for the forecasts while they load", () => {
    const { result } = renderHook(() => usePredictionCheck());
    expect(result.current.ready).toBe(false);
  });

  it("goes ahead when the forecasts fail", () => {
    state.forecasts = "failed";
    const { result } = renderHook(() => usePredictionCheck());
    expect(result.current.ready).toBe(true);
  });

  it("goes ahead when a forecast fetch never answers", () => {
    const { result } = renderHook(() => usePredictionCheck());
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(result.current.ready).toBe(true);
  });
});
