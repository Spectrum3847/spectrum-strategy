import { describe, expect, it } from "vitest";
import { pickEvenly, playOrder, previewPicks } from "./select";

describe("pickEvenly", () => {
  it("keeps a short list whole", () => {
    expect(pickEvenly([1, 2, 3], 5)).toEqual([1, 2, 3]);
  });

  it("thins a long list evenly and keeps both ends", () => {
    const items = Array.from({ length: 1000 }, (_, i) => i);
    const picked = pickEvenly(items, 360);
    expect(picked).toHaveLength(360);
    expect(picked[0]).toBe(0);
    expect(picked.at(-1)).toBe(999);
    const gaps = picked.slice(1).map((v, i) => v - (picked[i] as number));
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
  });

  it("handles a limit of one or none", () => {
    expect(pickEvenly([1, 2, 3], 1)).toEqual([1]);
    expect(pickEvenly([1, 2, 3], 0)).toEqual([]);
  });
});

describe("previewPicks", () => {
  const ring = (n: number, el: number) =>
    Array.from({ length: n }, (_, i) => ({ az: (i * 2 * Math.PI) / n, el }));

  it("takes one frame per angle bin from the middle height", () => {
    const poses = [...ring(120, 0.1), ...ring(120, 0.9), ...ring(120, -0.6)];
    const picks = previewPicks(poses, 36);
    expect(picks).toHaveLength(36);
    for (const i of picks)
      expect(Math.abs((poses[i] as { el: number }).el - 0.1)).toBeLessThan(
        0.25,
      );
  });

  it("returns nothing for no poses", () => {
    expect(previewPicks([], 36)).toEqual([]);
  });
});

describe("playOrder", () => {
  it("loops a full turn as it is", () => {
    expect(playOrder([0, 1, 2, 3], true)).toEqual([0, 1, 2, 3]);
  });

  it("plays a partial turn forward then back", () => {
    expect(playOrder([0, 1, 2, 3], false)).toEqual([0, 1, 2, 3, 2, 1]);
  });
});
