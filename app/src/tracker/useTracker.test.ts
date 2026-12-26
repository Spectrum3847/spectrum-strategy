import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eventKey, makeData, rawTracker, run } from "./tracker.fixture";
import { forgetTracker, loadTracker, trackerUrl } from "./useTracker";

const raw = rawTracker({
  254: [
    { name: "A", runs: [run("qm1", "depot", "Depot Trench", [2, 7], [8, 7])] },
  ],
});
const fetchMock = vi.fn();

beforeEach(() => {
  forgetTracker();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, ok = true) =>
  ({ ok, json: async () => body }) as Response;

describe("loadTracker", () => {
  it("reads the event's file", async () => {
    fetchMock.mockResolvedValue(json(raw));
    const data = await loadTracker(eventKey);
    expect(fetchMock).toHaveBeenCalledWith(trackerUrl(eventKey));
    expect(data?.teams.get(254)?.routines[0]?.name).toBe("A");
    expect(makeData({}).event).toBe(eventKey);
  });

  it("asks for the file by event key under the app's base path", () => {
    expect(trackerUrl("2027test")).toBe("/tracker/2027test.json");
    expect(trackerUrl("a b")).toBe("/tracker/a%20b.json");
  });

  it("loads each event once", async () => {
    fetchMock.mockResolvedValue(json(raw));
    await Promise.all([loadTracker(eventKey), loadTracker(eventKey)]);
    await loadTracker(eventKey);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is null for an event with no file, and does not ask again", async () => {
    fetchMock.mockResolvedValue(json(null, false));
    expect(await loadTracker("2027none")).toBeNull();
    expect(await loadTracker("2027none")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is null when the missing file is answered with the app's own page", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    } as unknown as Response);
    expect(await loadTracker("2027page")).toBeNull();
  });

  it("is null for another event's file", async () => {
    fetchMock.mockResolvedValue(json(raw));
    expect(await loadTracker("2027other")).toBeNull();
  });

  it("is null offline and asks again next time", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await loadTracker(eventKey)).toBeNull();
    fetchMock.mockResolvedValue(json(raw));
    expect(await loadTracker(eventKey)).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
