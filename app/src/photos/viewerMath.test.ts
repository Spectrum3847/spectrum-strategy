import { describe, expect, it } from "vitest";
import {
  clampPan,
  doubleTapScale,
  fitSize,
  home,
  isTap,
  maxZoom,
  pinchScale,
  stepIndex,
  swipeStep,
  wheelScale,
  zoomAt,
} from "./viewerMath";

const stage = { w: 400, h: 600 };
const fit = fitSize({ w: 2000, h: 1500 }, stage);

describe("fitSize", () => {
  it("fits the photo inside the stage and keeps its shape", () => {
    expect(fit).toEqual({ w: 400, h: 300 });
    expect(fitSize({ w: 1000, h: 4000 }, stage)).toEqual({ w: 150, h: 600 });
  });

  it("is empty when either size is unknown", () => {
    expect(fitSize({ w: 0, h: 0 }, stage)).toEqual({ w: 0, h: 0 });
    expect(fitSize({ w: 10, h: 10 }, { w: 0, h: 0 })).toEqual({ w: 0, h: 0 });
  });
});

describe("clampPan", () => {
  it("keeps a photo that is not zoomed centred", () => {
    expect(clampPan({ scale: 1, x: 80, y: -80 }, fit, stage)).toEqual(home);
  });

  it("stops at the photo's edges", () => {
    expect(clampPan({ scale: 2, x: 500, y: 90 }, fit, stage)).toEqual({
      scale: 2,
      x: 200,
      y: 0,
    });
    expect(clampPan({ scale: 2, x: -500, y: -90 }, fit, stage)).toEqual({
      scale: 2,
      x: -200,
      y: 0,
    });
  });

  it("allows a pan inside the edges", () => {
    expect(clampPan({ scale: 4, x: 100, y: 100 }, fit, stage)).toEqual({
      scale: 4,
      x: 100,
      y: 100,
    });
  });
});

describe("zoomAt", () => {
  it("never goes past the limits", () => {
    expect(zoomAt(home, 100, 0, 0, fit, stage).scale).toBe(maxZoom);
    expect(zoomAt({ scale: 3, x: 10, y: 0 }, 0.2, 0, 0, fit, stage)).toEqual(
      home,
    );
  });

  it("keeps the point under the finger where it was", () => {
    const next = zoomAt(home, 2, 100, 0, fit, stage);
    expect(next.scale).toBe(2);
    expect(next.x).toBe(-100);
  });

  it("stops at the edges while zooming", () => {
    const next = zoomAt(home, 2, 400, 0, fit, stage);
    expect(next.x).toBe(-200);
  });
});

describe("gestures", () => {
  it("turns a wheel turn into a scale", () => {
    expect(wheelScale(2, 0)).toBe(2);
    expect(wheelScale(2, -100)).toBeGreaterThan(2);
    expect(wheelScale(2, 100)).toBeLessThan(2);
  });

  it("scales by how far a pinch opened", () => {
    expect(pinchScale(2, 100, 150)).toBe(3);
    expect(pinchScale(2, 0, 150)).toBe(2);
  });

  it("zooms in on a double tap and out again", () => {
    expect(doubleTapScale(1)).toBe(3);
    expect(doubleTapScale(3)).toBe(1);
  });

  it("swipes only when not zoomed, fast, and mostly sideways", () => {
    expect(swipeStep(-90, 5, 200, 1)).toBe(1);
    expect(swipeStep(90, 5, 200, 1)).toBe(-1);
    expect(swipeStep(-90, 5, 200, 2)).toBe(0);
    expect(swipeStep(-90, 5, 500, 1)).toBe(0);
    expect(swipeStep(-40, 0, 200, 1)).toBe(0);
    expect(swipeStep(-90, 80, 200, 1)).toBe(0);
  });

  it("tells a tap from a drag", () => {
    expect(isTap(2, -3)).toBe(true);
    expect(isTap(10, 0)).toBe(false);
  });

  it("steps through the photos and wraps", () => {
    expect(stepIndex(0, -1, 3)).toBe(2);
    expect(stepIndex(2, 1, 3)).toBe(0);
    expect(stepIndex(1, 1, 3)).toBe(2);
    expect(stepIndex(0, 1, 0)).toBe(0);
  });
});
