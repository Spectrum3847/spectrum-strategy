import { describe, expect, it } from "vitest";
import {
  advice,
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
    expect(lightIssue({ sharp: 0, light: 0.5, clipped: 0.1 })).toBeNull();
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
      advice(
        { ...ready, framing: { number: true, why: "bumper fills the width" } },
        1,
      ).text,
    ).toMatch(/^Step back/);
    expect(
      advice({ ...ready, framing: { number: false, why: "no bumper" } }, 1),
    ).toEqual({ text: "Turn so the bumper number shows", ready: false });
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

  it("never says the whole robot is in", () => {
    const labels = marks(ready, 3847, true);
    expect(labels).toContainEqual({ label: "Robot seems to fit", ok: null });
    expect(
      marks(
        {
          ...ready,
          framing: { number: true, why: "bumper cut off at the side" },
        },
        1,
        false,
      ),
    ).toContainEqual({ label: "Step back", ok: false });
  });

  it("shows the read only when the device can read", () => {
    expect(marks(ready, 3847, false)).toHaveLength(4);
    expect(marks({ ...ready, read: "confirmed" }, 3847, true).at(-1)).toEqual({
      label: "Reads 3847",
      ok: true,
    });
    expect(marks({ ...ready, read: "missed" }, 1, true).at(-1)?.label).toBe(
      "Number not read",
    );
  });
});
