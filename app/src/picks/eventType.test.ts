// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEventKind, useEventKind } from "./eventType";

const state = vi.hoisted(() => ({
  get: vi.fn((..._args: unknown[]): Promise<unknown> => Promise.resolve({})),
}));

vi.mock("../data/tbaKey", () => ({ teamKey: () => Promise.resolve("key") }));
vi.mock("../scout/tba", () => ({
  tbaGet: (...args: unknown[]) => state.get(...args),
}));

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  state.get.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("parseEventKind", () => {
  it("reads TBA's type and its name", () => {
    expect(
      parseEventKind({ event_type: 3, event_type_string: "Championship" }),
    ).toEqual({ type: 3, name: "Championship" });
    expect(parseEventKind(null)).toEqual({ type: null, name: "" });
  });
});

describe("useEventKind", () => {
  it("asks again after a failed fetch", async () => {
    state.get
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ event_type: 2, event_type_string: "District" });
    const { result } = renderHook(() => useEventKind("2027retry"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.type).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(result.current).toEqual({ type: 2, name: "District" });
    expect(state.get).toHaveBeenCalledTimes(2);
  });
});
