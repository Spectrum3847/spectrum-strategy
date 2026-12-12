import { describe, expect, it } from "vitest";
import { type NexusSnapshot, parseStatus } from "./nexus";
import { rawStatus } from "./nexus.fixture";
import { nexusSource, sourceText, staleText } from "./text";
import type { MatchTiming } from "./timing";
import type { Live } from "./useLive";

const snapshot = parseStatus(rawStatus) as NexusSnapshot;
const live = (over: Partial<Live>): Live => ({
  status: "ready",
  snapshot,
  pits: {},
  failure: null,
  ...over,
});

const timing = (source: MatchTiming["source"]): MatchTiming => ({
  source,
  status: null,
  times: { prep: null, queue: null, onDeck: null, onField: null, start: 1 },
  behindMin: null,
  asOf: source === "nexus" ? snapshot.asOf : null,
  started: false,
});

describe("sourceText", () => {
  it("names Nexus and how old its answer is", () => {
    expect(sourceText(timing("nexus"), snapshot.asOf + 120_000)).toBe(
      "Times from FRC Nexus, updated 2 minutes ago.",
    );
  });

  it("says the times are estimated", () => {
    expect(sourceText(timing("tba"), 0)).toMatch(/^Estimated from/);
  });
});

describe("staleText", () => {
  it("warns only for Nexus times when the last ask failed", () => {
    const failed = live({ status: "failed", failure: "network" });
    expect(staleText(timing("nexus"), failed)).toMatch(/last times/);
    expect(staleText(timing("tba"), failed)).toBeNull();
    expect(staleText(timing("nexus"), live({}))).toBeNull();
  });
});

describe("nexusSource", () => {
  const row = (over: Partial<Live>) => nexusSource(live(over));

  it("is live with the time of the answer", () => {
    expect(row({})).toMatchObject({
      status: "Live",
      level: "ok",
      live: true,
      updatedMs: snapshot.asOf,
    });
  });

  it("says when no key is set up", () => {
    expect(row({ status: "unset", snapshot: null }).status).toMatch(
      /Not set up.*admin adds the Nexus key/,
    );
  });

  it("says why a failure happened", () => {
    const failed = (failure: Live["failure"]) =>
      row({ status: "failed", failure });
    expect(failed("key")).toMatchObject({ level: "warn" });
    expect(failed("key").status).toMatch(/did not accept/);
    expect(failed("event").status).toMatch(/not on Nexus/);
    expect(failed("network").status).toBe("No connection");
    expect(failed("http")).toMatchObject({ level: "warn" });
  });

  it("is not loaded before the first answer", () => {
    expect(row({ status: "none", snapshot: null })).toMatchObject({
      status: "Not loaded yet",
      level: "idle",
    });
  });
});
