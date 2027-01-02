import { describe, expect, it } from "vitest";
import { createChartSession, rowDelay } from "./chartMotion";

const normal = { playing: false, reducedMotion: false, canObserve: true };

describe("chart session", () => {
  it("waits for the chart to scroll into view, plays, then stays still", () => {
    const session = createChartSession();
    expect(session.phase("spread:24", normal)).toBe("wait");
    session.markSeen("spread:24");
    expect(session.phase("spread:24", { ...normal, playing: true })).toBe("in");
    expect(session.phase("spread:24", normal)).toBe("still");
  });

  it("does not play again for the same chart, however often it renders", () => {
    const session = createChartSession();
    session.markSeen("scatter:a");
    for (let i = 0; i < 3; i++) {
      expect(session.phase("scatter:a", normal)).toBe("still");
    }
  });

  it("plays again when the chart shows something else", () => {
    const session = createChartSession();
    session.markSeen("spread:16");
    expect(session.phase("spread:16", normal)).toBe("still");
    expect(session.phase("spread:32", normal)).toBe("wait");
    expect(session.phase("compare:1-2:1", normal)).toBe("wait");
  });

  it("draws at once with reduced motion", () => {
    const session = createChartSession();
    const reduced = { ...normal, reducedMotion: true };
    expect(session.phase("spread:24", reduced)).toBe("still");
    expect(session.phase("spread:24", { ...reduced, playing: true })).toBe(
      "still",
    );
  });

  it("draws at once when IntersectionObserver is missing", () => {
    const session = createChartSession();
    expect(session.phase("spread:24", { ...normal, canObserve: false })).toBe(
      "still",
    );
  });
});

describe("row delay", () => {
  it("steps the first rows and starts the rest together", () => {
    const delay = (i: number) => (rowDelay(i) as Record<string, string>)["--d"];
    expect(delay(0)).toBe("0ms");
    expect(delay(1)).toBe("12ms");
    expect(delay(8)).toBe("96ms");
    expect(delay(40)).toBe("96ms");
  });
});
