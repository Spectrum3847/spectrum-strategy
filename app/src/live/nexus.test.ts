import { describe, expect, it, vi } from "vitest";
import {
  fetchPits,
  fetchStatus,
  NexusError,
  parsePits,
  parseStatus,
  pollDelay,
  shortLabel,
} from "./nexus";
import { rawStatus } from "./nexus.fixture";

describe("parseStatus", () => {
  const status = parseStatus(rawStatus);

  it("reads the snapshot fields", () => {
    expect(status?.asOf).toBe(1_800_000_000_000);
    expect(status?.nowQueuing).toBe("Qualification 21");
    expect(status?.matches).toHaveLength(5);
  });

  it("reads one qualification match", () => {
    const q21 = status?.matches.find((m) => m.label === "Qualification 21");
    expect(q21).toEqual({
      label: "Qualification 21",
      qual: 21,
      status: "Now queuing",
      red: [11, 12, 13],
      blue: [14, 15, 16],
      times: {
        scheduledStart: 1_800_000_300_000,
        queue: 1_800_000_000_000,
        onDeck: 1_800_000_240_000,
        onField: 1_800_000_480_000,
        start: 1_800_000_660_000,
        actualStart: null,
      },
    });
  });

  it("drops an empty station", () => {
    const q24 = status?.matches.find((m) => m.label === "Qualification 24");
    expect(q24?.blue).toEqual([400, 600]);
  });

  it("gives only real qualification matches a number", () => {
    const byLabel = Object.fromEntries(
      (status?.matches ?? []).map((m) => [m.label, m.qual]),
    );
    expect(byLabel).toEqual({
      "Practice 1": null,
      "Qualification 21": 21,
      "Qualification 24": 24,
      "Qualification 24 Replay": null,
      "Playoff 1": null,
    });
  });

  it("keeps missing times null", () => {
    const playoff = status?.matches.find((m) => m.label === "Playoff 1");
    expect(Object.values(playoff?.times ?? {}).every((t) => t === null)).toBe(
      true,
    );
  });

  it("reads announcements and parts requests, skipping blank ones", () => {
    expect(status?.announcements).toEqual([
      { id: "a1", text: "Field timeout after Q30.", postedAt: 1 },
    ]);
    expect(status?.partsRequests).toEqual([
      { id: "p1", text: "A 40 amp breaker", team: 300, postedAt: null },
    ]);
  });

  it("ignores a status it does not know", () => {
    const raw = {
      ...rawStatus,
      matches: [{ label: "Qualification 1", status: "Somewhere" }],
    };
    expect(parseStatus(raw)?.matches[0]?.status).toBeNull();
  });

  it("is null when the answer is not a status", () => {
    expect(parseStatus(null)).toBeNull();
    expect(parseStatus([])).toBeNull();
    expect(parseStatus({ matches: [] })).toBeNull();
  });

  it("has no matches before a schedule exists", () => {
    const empty = parseStatus({
      eventKey: "2027test",
      dataAsOfTime: 5,
      nowQueuing: null,
      matches: [],
      announcements: [],
      partsRequests: [],
    });
    expect(empty?.nowQueuing).toBeNull();
    expect(empty?.matches).toEqual([]);
  });
});

describe("parsePits", () => {
  it("maps team numbers to addresses", () => {
    expect(
      parsePits({ "100": "A1", "200": " B2 ", x: "C3", "300": "" }),
    ).toEqual({ 100: "A1", 200: "B2" });
  });

  it("is empty for anything else", () => {
    expect(parsePits(null)).toEqual({});
    expect(parsePits(["A1"])).toEqual({});
  });
});

describe("shortLabel", () => {
  it("shortens qualification labels only", () => {
    expect(shortLabel("Qualification 24")).toBe("Q24");
    expect(shortLabel("Qualification 24 Replay")).toBe("Q24 Replay");
    expect(shortLabel("Playoff 8")).toBe("Playoff 8");
  });
});

describe("pollDelay", () => {
  it("asks every 30 seconds when things work", () => {
    expect(pollDelay(null)).toBe(30_000);
    expect(pollDelay("network")).toBe(30_000);
  });

  it("slows down when asking sooner cannot help", () => {
    expect(pollDelay("http")).toBe(60_000);
    expect(pollDelay("key")).toBe(300_000);
    expect(pollDelay("event")).toBe(300_000);
    expect(pollDelay("unset")).toBe(300_000);
  });
});

const answer = (status: number, body: unknown = {}) =>
  vi.fn(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  ) as unknown as typeof fetch;

const kindOf = async (run: Promise<unknown>) => {
  try {
    await run;
  } catch (error) {
    return error instanceof NexusError ? error.kind : "other";
  }
  return "none";
};

describe("fetchStatus", () => {
  it("sends the key in the Nexus-Api-Key header to the event path", async () => {
    const fetcher = answer(200, rawStatus);
    const status = await fetchStatus("2027test", "secret", fetcher);
    expect(status.matches).toHaveLength(5);
    expect(fetcher).toHaveBeenCalledWith(
      "https://frc.nexus/api/v1/event/2027test",
      { headers: { "Nexus-Api-Key": "secret" } },
    );
  });

  it("names the failure", async () => {
    expect(await kindOf(fetchStatus("e", "k", answer(401)))).toBe("key");
    expect(await kindOf(fetchStatus("e", "k", answer(403)))).toBe("key");
    expect(await kindOf(fetchStatus("e", "k", answer(404)))).toBe("event");
    expect(await kindOf(fetchStatus("e", "k", answer(500)))).toBe("http");
    expect(await kindOf(fetchStatus("e", "k", answer(200, { x: 1 })))).toBe(
      "http",
    );
    const offline = vi.fn(() => Promise.reject(new TypeError("offline")));
    expect(
      await kindOf(fetchStatus("e", "k", offline as unknown as typeof fetch)),
    ).toBe("network");
  });
});

describe("fetchPits", () => {
  it("reads the pits path", async () => {
    const fetcher = answer(200, { "100": "A1" });
    expect(await fetchPits("2027test", "secret", fetcher)).toEqual({
      100: "A1",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://frc.nexus/api/v1/event/2027test/pits",
      { headers: { "Nexus-Api-Key": "secret" } },
    );
  });
});
