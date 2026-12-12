// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rawStatus } from "./nexus.fixture";
import { liveStore } from "./useLive";

const key = vi.hoisted(() => ({ value: "k" as string | null }));
vi.mock("../data/nexusKey", () => ({
  nexusKey: () => Promise.resolve(key.value),
}));
vi.mock("../scout/ScoutData", () => ({ useScoutData: () => ({}) }));
vi.mock("../training/view", () => ({ useTrainingView: () => null }));

const calls: string[] = [];
let respond: (path: string) => Response;

function setVisible(visible: boolean) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: visible ? "visible" : "hidden",
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

async function open() {
  const store = liveStore("2027test");
  const stop = store.subscribe(() => undefined);
  await vi.advanceTimersByTimeAsync(0);
  return { store, stop };
}

beforeEach(() => {
  vi.useFakeTimers();
  key.value = "k";
  calls.length = 0;
  respond = (path) =>
    path.endsWith("/pits") ? json({ "100": "A1" }) : json(rawStatus);
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const path = url.replace("https://frc.nexus/api/v1", "");
      calls.push(path);
      return Promise.resolve(respond(path));
    }),
  );
  setVisible(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("liveStore", () => {
  it("reads the status and the pits on start", async () => {
    const { store, stop } = await open();
    expect(calls).toEqual(["/event/2027test", "/event/2027test/pits"]);
    expect(store.get()).toMatchObject({ status: "ready", pits: { 100: "A1" } });
    expect(store.get().snapshot?.matches).toHaveLength(5);
    stop();
  });

  it("asks the status again every 30 seconds, and the pits rarely", async () => {
    const { stop } = await open();
    await vi.advanceTimersByTimeAsync(30_000);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(calls.filter((c) => c === "/event/2027test")).toHaveLength(3);
    expect(calls.filter((c) => c.endsWith("/pits"))).toHaveLength(1);
    stop();
  });

  it("stops asking while hidden and asks when visible again", async () => {
    const { stop } = await open();
    setVisible(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(calls.filter((c) => c === "/event/2027test")).toHaveLength(1);
    setVisible(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(calls.filter((c) => c === "/event/2027test")).toHaveLength(2);
    stop();
  });

  it("stops when the last reader leaves", async () => {
    const { stop } = await open();
    stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(calls.filter((c) => c === "/event/2027test")).toHaveLength(1);
  });

  it("is unset without a key, and asks Nexus nothing", async () => {
    key.value = null;
    const { store, stop } = await open();
    expect(store.get().status).toBe("unset");
    expect(calls).toEqual([]);
    stop();
  });

  it("backs off for an event Nexus does not have", async () => {
    respond = () => json({}, 404);
    const { store, stop } = await open();
    expect(store.get()).toMatchObject({ status: "failed", failure: "event" });
    await vi.advanceTimersByTimeAsync(240_000);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toHaveLength(2);
    stop();
  });

  it("keeps the backoff when the page is shown again", async () => {
    respond = () => json({}, 404);
    const { stop } = await open();
    await vi.advanceTimersByTimeAsync(10_000);
    setVisible(false);
    setVisible(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(calls).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(280_000);
    expect(calls).toHaveLength(2);
    stop();
  });

  it("marks the last answer stale when the device goes offline", async () => {
    const { store, stop } = await open();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(store.get()).toMatchObject({ status: "failed", failure: "network" });
    expect(store.get().snapshot).not.toBeNull();
    online.mockRestore();
    stop();
  });

  it("keeps the last answer when a later ask fails", async () => {
    const { store, stop } = await open();
    respond = () => json({}, 500);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(store.get()).toMatchObject({ status: "failed", failure: "http" });
    expect(store.get().snapshot?.asOf).toBe(rawStatus.dataAsOfTime);
    stop();
  });

  it("asks nothing while offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const { stop } = await open();
    expect(calls).toEqual([]);
    stop();
  });
});
