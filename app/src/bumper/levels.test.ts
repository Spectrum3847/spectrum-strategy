import { describe, expect, it } from "vitest";
import { applyLevels, levels } from "./levels";

function pixels(...runs: [number, [number, number, number]][]) {
  const out: number[] = [];
  for (const [n, [r, g, b]] of runs) {
    for (let i = 0; i < n; i++) out.push(r, g, b, 255);
  }
  return new Uint8ClampedArray(out);
}

describe("levels", () => {
  it("stretches a dim, warm picture so its brightest goes white", () => {
    const px = pixels([90, [60, 50, 40]], [10, [150, 130, 110]]);
    const l = levels(px);
    applyLevels(px, l);
    expect([...px.slice(-4, -1)]).toEqual([255, 255, 255]);
  });

  it("leaves a picture that already spans black to white alone", () => {
    const px = pixels([50, [0, 0, 0]], [50, [255, 255, 255]]);
    expect(levels(px)).toEqual({ lo: [0, 0, 0], k: [1, 1, 1] });
  });

  it("stretches at most four times", () => {
    const px = pixels([100, [10, 10, 10]], [100, [20, 20, 20]]);
    expect(levels(px).k).toEqual([4, 4, 4]);
  });

  it("samples every step-th pixel", () => {
    const px = pixels([1000, [100, 100, 100]]);
    expect(levels(px, 10)).toEqual(levels(px));
  });
});
