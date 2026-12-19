import { describe, expect, it } from "vitest";
import {
  advice,
  createBlur,
  type LiveView,
  lightIssue,
  marks,
  measureLive,
  vote,
} from "./live";

const flat = (w: number, h: number, v: number) =>
  Array.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : v));

const ready: LiveView = {
  sharp: true,
  light: null,
  framing: { number: true, why: "" },
  read: "idle",
};

describe("measureLive", () => {
  it("measures brightness and clipped pixels", () => {
    expect(measureLive(flat(10, 10, 255), 10, 10)).toMatchObject({
      light: 1,
      clipped: 1,
      sharp: 0,
    });
    expect(measureLive(flat(10, 10, 128), 10, 10).light).toBeCloseTo(128 / 255);
  });

  it("finds edges in a striped picture", () => {
    const w = 10;
    const px = Array.from({ length: w * w * 4 }, (_, i) =>
      i % 4 === 3 ? 255 : Math.floor(i / 4) % 2 ? 255 : 0,
    );
    expect(measureLive(px, w, w).sharp).toBeGreaterThan(100);
  });
});

describe("lightIssue", () => {
  it("flags dark, bright and clipped views", () => {
    expect(lightIssue({ sharp: 0, light: 0.1, clipped: 0 })).toBe("dark");
    expect(lightIssue({ sharp: 0, light: 0.9, clipped: 0 })).toBe("bright");
    expect(lightIssue({ sharp: 0, light: 0.5, clipped: 0.3 })).toBe("bright");
    expect(lightIssue({ sharp: 0, light: 0.5, clipped: 0.2 })).toBeNull();
    expect(lightIssue({ sharp: 0, light: 0.5, clipped: 0.1 })).toBeNull();
  });
});

describe("measureLive shadows", () => {
  it("counts only blown-out pixels as clipped", () => {
    expect(measureLive(flat(10, 10, 0), 10, 10).clipped).toBe(0);
  });
});

describe("createBlur", () => {
  it("flags a frame far softer than the scene's sharpest, in 2 of 3 samples", () => {
    const blurry = createBlur();
    expect(blurry(0, 1000)).toBe(false);
    expect(blurry(200, 200)).toBe(false);
    expect(blurry(400, 200)).toBe(true);
    expect(blurry(600, 900)).toBe(true);
    expect(blurry(800, 900)).toBe(false);
  });

  it("forgets the sharpest frame after a while", () => {
    const blurry = createBlur();
    blurry(0, 1000);
    blurry(2000, 200);
    expect(blurry(2200, 200)).toBe(false);
  });

  it("always flags a frame under the fixed limit", () => {
    const blurry = createBlur();
    blurry(0, 50);
    expect(blurry(200, 50)).toBe(true);
  });
});

describe("vote", () => {
  it("takes the most common value, the newest on a tie", () => {
    expect(vote(["a", "b", "a"])).toBe("a");
    expect(vote(["a", "b"])).toBe("b");
    expect(vote([])).toBeUndefined();
  });
});

describe("advice", () => {
  it("puts blur first, then light, then framing", () => {
    expect(advice({ ...ready, sharp: false, light: "dark" }, 1).text).toMatch(
      /blurry/,
    );
    expect(advice({ ...ready, light: "dark" }, 1).text).toMatch(/dark/);
    expect(
      advice({ ...ready, framing: { number: true, why: "too close" } }, 1),
    ).toEqual({
      text: "Step back a little. The camera is very close to the bumper",
      ready: false,
    });
  });

  it("notes a missing bumper number without blocking", () => {
    expect(
      advice({ ...ready, framing: { number: false, why: "no bumper" } }, 1),
    ).toEqual({
      text: "Ready to take. No bumper number seen yet",
      ready: true,
    });
  });

  it("is ready when nothing needs fixing, with the read number", () => {
    expect(advice(ready, 3847)).toEqual({ text: "Ready to take", ready: true });
    expect(advice({ ...ready, read: "confirmed" }, 3847).text).toBe(
      "Ready. Bumper reads 3847",
    );
    expect(advice({ ...ready, framing: null }, 1).ready).toBe(true);
  });
});

describe("marks", () => {
  it("shows only sharp and light on the mechanism view", () => {
    expect(marks({ ...ready, framing: null }, 1, true)).toEqual([
      { label: "Sharp", ok: true },
      { label: "Light", ok: true },
    ]);
  });

  it("never says the whole robot is in, only when it is too close", () => {
    expect(marks(ready, 3847, false).map((m) => m.label)).toEqual([
      "Sharp",
      "Light",
      "Bumper number",
    ]);
    expect(
      marks(
        { ...ready, framing: { number: true, why: "too close" } },
        1,
        false,
      ),
    ).toContainEqual({ label: "Too close", ok: false });
    expect(
      marks(
        { ...ready, framing: { number: false, why: "no bumper" } },
        1,
        false,
      ),
    ).toContainEqual({ label: "No bumper number", ok: null });
  });

  it("shows the read only when the device can read", () => {
    expect(marks(ready, 3847, true)).toHaveLength(4);
    expect(marks({ ...ready, read: "confirmed" }, 3847, true).at(-1)).toEqual({
      label: "Reads 3847",
      ok: true,
    });
    expect(marks({ ...ready, read: "missed" }, 1, true).at(-1)?.label).toBe(
      "Number not read",
    );
  });
});
