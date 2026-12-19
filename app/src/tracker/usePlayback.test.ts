// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePlayback } from "./usePlayback";

let frames = new Map<number, FrameRequestCallback>();
let next = 0;
const flush = (now: number) => {
  const due = [...frames.values()];
  frames = new Map();
  act(() => {
    for (const cb of due) cb(now);
  });
};

beforeEach(() => {
  frames = new Map();
  next = 0;
  vi.spyOn(performance, "now").mockReturnValue(1000);
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    frames.set(++next, cb);
    return next;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("usePlayback", () => {
  it("starts stopped at zero and asks for no frames", () => {
    const { result } = renderHook(() => usePlayback(20, true));
    expect(result.current).toMatchObject({ t: 0, playing: false });
    expect(frames.size).toBe(0);
  });

  it("advances by the time between frames while playing", () => {
    const { result } = renderHook(() => usePlayback(20, true));
    act(() => result.current.play());
    flush(1500);
    expect(result.current.t).toBeCloseTo(0.5);
    flush(2500);
    expect(result.current.t).toBeCloseTo(1.5);
    expect(result.current.playing).toBe(true);
  });

  it("stops asking for frames when paused", () => {
    const { result } = renderHook(() => usePlayback(20, true));
    act(() => result.current.play());
    act(() => result.current.pause());
    expect(frames.size).toBe(0);
    expect(result.current.playing).toBe(false);
  });

  it("asks for no frames while inactive and carries on when active again", () => {
    const { result, rerender } = renderHook(({ on }) => usePlayback(20, on), {
      initialProps: { on: false },
    });
    act(() => result.current.play());
    expect(frames.size).toBe(0);
    expect(result.current.playing).toBe(true);
    rerender({ on: true });
    expect(frames.size).toBe(1);
  });

  it("stops at the end and replays from the start", () => {
    const { result } = renderHook(() => usePlayback(2, true));
    act(() => result.current.play());
    flush(9000);
    expect(result.current).toMatchObject({ t: 2, playing: false });
    expect(frames.size).toBe(0);
    act(() => result.current.play());
    expect(result.current.t).toBe(0);
    expect(result.current.playing).toBe(true);
  });

  it("seeks within the range and pauses", () => {
    const { result } = renderHook(() => usePlayback(20, true));
    act(() => result.current.play());
    act(() => result.current.seek(7.5));
    expect(result.current).toMatchObject({ t: 7.5, playing: false });
    act(() => result.current.seek(99));
    expect(result.current.t).toBe(20);
    act(() => result.current.seek(-3));
    expect(result.current.t).toBe(0);
  });

  it("restarts at zero and pauses", () => {
    const { result } = renderHook(() => usePlayback(20, true));
    act(() => result.current.play());
    flush(3000);
    act(() => result.current.restart());
    expect(result.current).toMatchObject({ t: 0, playing: false });
  });
});
