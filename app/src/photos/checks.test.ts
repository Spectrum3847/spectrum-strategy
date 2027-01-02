import { describe, expect, it } from "vitest";
import {
  exposure,
  isBlurryOrDark,
  isIssue,
  issuesText,
  judge,
  limits,
  type Pixels,
  sharpness,
} from "./checks";

function picture(
  w: number,
  h: number,
  grey: number,
  cell = 0,
  low = 0,
  high = 255,
): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const on = cell > 0 && (Math.floor(x / cell) + Math.floor(y / cell)) % 2;
      const v = cell > 0 ? (on ? high : low) : grey;
      const i = (y * w + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}

describe("sharpness", () => {
  it("is zero for a flat picture", () => {
    expect(sharpness(picture(32, 32, 128))).toBe(0);
  });

  it("is high for hard edges and low for a faint one", () => {
    const hard = sharpness(picture(32, 32, 0, 1));
    const soft = sharpness(picture(32, 32, 0, 1, 128, 129));
    expect(hard).toBeGreaterThan(limits.sharpMin);
    expect(soft).toBeLessThan(limits.sharpMin);
  });

  it("is zero for a picture too small to measure", () => {
    expect(sharpness(picture(2, 2, 100))).toBe(0);
  });
});

describe("exposure", () => {
  it("reads the mean and the clipped shares", () => {
    const dark = exposure(picture(8, 8, 4));
    expect(dark.mean).toBeCloseTo(4);
    expect(dark.darkShare).toBe(1);
    const bright = exposure(picture(8, 8, 250));
    expect(bright.brightShare).toBe(1);
    const mid = exposure(picture(8, 8, 128));
    expect(mid.mean).toBeCloseTo(128);
    expect(mid.darkShare).toBe(0);
    expect(mid.brightShare).toBe(0);
  });

  it("handles an empty picture", () => {
    expect(exposure({ data: [], width: 0, height: 0 }).mean).toBe(0);
  });
});

describe("judge", () => {
  const good = {
    sharp: 500,
    exposure: { mean: 120, darkShare: 0, brightShare: 0 },
    shortEdge: 1500,
  };

  it("passes a sharp, well lit, large photo", () => {
    expect(judge(good)).toEqual([]);
    expect(issuesText([])).toBe("Looks OK");
  });

  it("flags each problem", () => {
    expect(judge({ ...good, sharp: 10 })).toEqual(["blurry"]);
    expect(
      judge({ ...good, exposure: { mean: 30, darkShare: 0, brightShare: 0 } }),
    ).toEqual(["dark"]);
    expect(
      judge({ ...good, exposure: { mean: 230, darkShare: 0, brightShare: 0 } }),
    ).toEqual(["bright"]);
    expect(judge({ ...good, shortEdge: 400 })).toEqual(["small"]);
  });

  it("flags a photo that is mostly clipped even when its mean is fine", () => {
    expect(
      judge({
        ...good,
        exposure: { mean: 100, darkShare: 0.5, brightShare: 0 },
      }),
    ).toEqual(["dark"]);
    expect(
      judge({
        ...good,
        exposure: { mean: 130, darkShare: 0, brightShare: 0.5 },
      }),
    ).toEqual(["bright"]);
  });

  it("can flag several at once, and says how to retake", () => {
    const issues = judge({ ...good, sharp: 5, shortEdge: 100 });
    expect(issues).toEqual(["blurry", "small"]);
    expect(issuesText(issues)).toMatch(/blurry.*Low resolution/);
  });
});

describe("issue helpers", () => {
  it("knows an issue code and which ones the gallery filter lists", () => {
    expect(isIssue("blurry")).toBe(true);
    expect(isIssue("grainy")).toBe(false);
    expect(isBlurryOrDark(["blurry"])).toBe(true);
    expect(isBlurryOrDark(["dark"])).toBe(true);
    expect(isBlurryOrDark(["small", "bright"])).toBe(false);
  });
});
