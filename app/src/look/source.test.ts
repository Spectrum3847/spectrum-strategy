import { describe, expect, it } from "vitest";
import { parseLookSource } from "./source";

describe("parseLookSource", () => {
  it("reads the main format", () => {
    const source = parseLookSource({
      v: 1,
      w: 1024,
      h: 768,
      bg: "#8A8A90",
      frames: [
        { f: "l0001.jpg", az: 0.1, el: 0.2 },
        { f: "l0002.jpg", az: 0.2, el: 0.2 },
      ],
    });
    expect(source).toMatchObject({
      w: 1024,
      h: 768,
      bg: "#8a8a90",
      team: null,
    });
    expect(source.frames).toEqual([
      { name: "l0001.jpg", az: 0.1, el: 0.2 },
      { name: "l0002.jpg", az: 0.2, el: 0.2 },
    ]);
  });

  it("reads a thousand-photo look with a team and extra keys", () => {
    const frames = Array.from({ length: 1000 }, (_, i) => ({
      f: `l${i}.jpg`,
      az: (i * 6.28) / 1000,
      el: 0,
      extra: true,
    }));
    const source = parseLookSource({
      v: 1,
      w: 1920,
      h: 1080,
      team: 3847,
      frames,
      tool: "x",
    });
    expect(source.frames).toHaveLength(1000);
    expect(source.team).toBe(3847);
  });

  it("drops frames with a bad name or pose and repeated names", () => {
    const source = parseLookSource({
      frames: [
        { f: "a.jpg", az: 0, el: 0 },
        { f: "a.jpg", az: 1, el: 1 },
        { f: "", az: 0, el: 0 },
        { f: "b.jpg", az: Number.NaN, el: 0 },
        { f: "c.jpg", az: 0, el: "high" },
        null,
        { f: "d.jpg", az: -3, el: 0.5 },
      ],
    });
    expect(source.frames.map((f) => f.name)).toEqual(["a.jpg", "d.jpg"]);
  });

  it("falls back for a missing size, a bad colour or a bad team", () => {
    const source = parseLookSource({
      w: -1,
      bg: "red",
      team: "abc",
      frames: [],
    });
    expect(source).toMatchObject({ w: 1024, h: 768, bg: "", team: null });
  });

  it("refuses a file without frames", () => {
    expect(() => parseLookSource({})).toThrow("no frames");
    expect(() => parseLookSource(null)).toThrow("no frames");
  });
});
