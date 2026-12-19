// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  pending: new Map<string, (rows: unknown[]) => void>(),
  fetches: [] as string[],
}));
vi.mock("../data/tbaKey", () => ({ teamKey: () => Promise.resolve("key") }));
vi.mock("../data/tbaBreakdown", () => ({
  fetchAllianceCounts: (event: string) => {
    state.fetches.push(event);
    return new Promise((resolve) => state.pending.set(event, resolve));
  },
}));
vi.mock("../firebase/client", () => ({ db: {} }));
vi.mock("../outbox/outbox", () => ({ enqueueWrite: () => undefined }));

import { useOfficialCounts } from "./useAccuracyData";

const alliance = (matchKey: string) => ({
  matchKey,
  color: "red",
  teams: [1, 2, 3],
  count: 10,
});

beforeEach(() => {
  localStorage.clear();
  state.pending.clear();
  state.fetches = [];
});

afterEach(cleanup);

describe("useOfficialCounts", () => {
  it("drops a slow answer for an event that is no longer open", async () => {
    const { result, rerender } = renderHook(
      ({ event }) => useOfficialCounts(event, true),
      { initialProps: { event: "2027a" } },
    );
    await waitFor(() => expect(state.pending.has("2027a")).toBe(true));
    rerender({ event: "2027b" });
    await waitFor(() => expect(state.pending.has("2027b")).toBe(true));
    await act(async () => {
      state.pending.get("2027a")?.([alliance("2027a_qm1")]);
    });
    expect(result.current.alliances).toEqual([]);
    await act(async () => {
      state.pending.get("2027b")?.([alliance("2027b_qm1")]);
    });
    expect(result.current.alliances.map((a) => a.matchKey)).toEqual([
      "2027b_qm1",
    ]);
  });

  it("clears the counts when it is turned off", async () => {
    const { result, rerender } = renderHook(
      ({ on }) => useOfficialCounts("2027a", on),
      { initialProps: { on: true } },
    );
    await waitFor(() => expect(state.pending.has("2027a")).toBe(true));
    await act(async () => {
      state.pending.get("2027a")?.([alliance("2027a_qm1")]);
    });
    expect(result.current.alliances).toHaveLength(1);
    rerender({ on: false });
    expect(result.current.alliances).toEqual([]);
  });

  it("does not fetch again inside the stale window", async () => {
    localStorage.setItem(
      "ss.tba.official.2027a",
      JSON.stringify({
        fetchedAt: new Date().toISOString(),
        alliances: [alliance("2027a_qm1")],
      }),
    );
    const { result } = renderHook(() =>
      useOfficialCounts("2027a", true, 60_000),
    );
    expect(result.current.alliances).toHaveLength(1);
    expect(state.fetches).toEqual([]);
  });

  it("drops an answer that arrives after it was turned off", async () => {
    const { result, rerender } = renderHook(
      ({ on }) => useOfficialCounts("2027a", on),
      { initialProps: { on: true } },
    );
    await waitFor(() => expect(state.pending.has("2027a")).toBe(true));
    rerender({ on: false });
    await act(async () => {
      state.pending.get("2027a")?.([alliance("2027a_qm1")]);
    });
    expect(result.current.status).toBe("none");
    expect(result.current.alliances).toEqual([]);
  });

  it("runs one fetch at a time, even when asked again", async () => {
    const { result } = renderHook(() => useOfficialCounts("2027a", true));
    await waitFor(() => expect(state.fetches).toEqual(["2027a"]));
    act(() => result.current.refresh());
    act(() => result.current.refresh());
    expect(state.fetches).toEqual(["2027a"]);
    await act(async () => {
      state.pending.get("2027a")?.([alliance("2027a_qm1")]);
    });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    act(() => result.current.refresh());
    await waitFor(() => expect(state.fetches).toHaveLength(2));
  });

  it("fetches when the tab becomes visible and the copy is old", async () => {
    const old = () =>
      localStorage.setItem(
        "ss.tba.official.2027a",
        JSON.stringify({
          fetchedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
          alliances: [alliance("2027a_qm1")],
        }),
      );
    old();
    const visibility = vi.spyOn(document, "visibilityState", "get");
    visibility.mockReturnValue("visible");
    renderHook(() => useOfficialCounts("2027a", true, 5 * 60_000));
    await waitFor(() => expect(state.fetches).toHaveLength(1));
    await act(async () => {
      state.pending.get("2027a")?.([alliance("2027a_qm1")]);
    });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(state.fetches).toHaveLength(1);
    old();
    visibility.mockReturnValue("hidden");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(state.fetches).toHaveLength(1);
    visibility.mockReturnValue("visible");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(state.fetches).toHaveLength(2));
    visibility.mockRestore();
  });
});
