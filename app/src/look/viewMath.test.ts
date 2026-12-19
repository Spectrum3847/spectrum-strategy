import { describe, expect, it } from "vitest";
import {
  clampTurn,
  clampView,
  dragTurn,
  flingStep,
  flings,
  isWheelNotch,
  jumpView,
  lockDrag,
  nearest,
  startDrag,
  TAU,
  trackVelocity,
  turnDegrees,
  turnRange,
  wanted,
  wrapAngle,
  zoomView,
} from "./viewMath";

const ring = (n: number) =>
  Array.from({ length: n }, (_, i) => wrapAngle((i * TAU) / n));

describe("turnRange", () => {
  it("sees a full ring", () => {
    const range = turnRange(ring(72));
    expect(range.full).toBe(true);
    expect(turnDegrees(range)).toBe(360);
  });

  it("sees a partial sweep and where it ends", () => {
    const azs = Array.from({ length: 50 }, (_, i) => -1 + (i * 2) / 49);
    const range = turnRange(azs);
    expect(range.full).toBe(false);
    expect(range.lo).toBeCloseTo(-1);
    expect(range.hi).toBeCloseTo(1);
    expect(turnDegrees(range)).toBe(115);
  });

  it("stops a turn at the ends of a partial sweep", () => {
    const range = { full: false, lo: -1, hi: 1 };
    expect(clampTurn(2.5, range)).toBe(1);
    expect(clampTurn(-2.5, range)).toBe(-1);
    expect(clampTurn(0.3, range)).toBeCloseTo(0.3);
  });

  it("wraps a full turn", () => {
    expect(clampTurn(Math.PI + 0.5, turnRange(ring(72)))).toBeCloseTo(
      -Math.PI + 0.5,
    );
  });
});

describe("nearest", () => {
  const poses = { azs: [0, 1, 2, 3, -3], els: [0, 0, 0, 0, 0] };

  it("picks the closest photo and the runner-up", () => {
    expect(nearest(poses, 1.1, 0)).toEqual({ best: 1, second: 2 });
  });

  it("measures round the seam", () => {
    expect(nearest(poses, Math.PI, 0).best).toBe(3);
  });

  it("counts height", () => {
    const two = { azs: [0, 0], els: [0, 0.5] };
    expect(nearest(two, 0, 0.45).best).toBe(1);
  });
});

describe("wanted", () => {
  it("puts this photo first and the ones ahead before those behind", () => {
    const azs = Array.from({ length: 100 }, (_, i) => i * 0.02 - 1);
    const poses = { azs, els: azs.map(() => 0) };
    const range = { full: false, lo: -1, hi: 1 };
    const list = wanted(poses, range, 0, 0, 1);
    expect(list[0]).toBe(50);
    expect(list.indexOf(55)).toBeLessThan(list.indexOf(48));
    expect(new Set(list).size).toBe(list.length);
  });
});

describe("dragTurn", () => {
  it("turns more for a longer drag, and the other way for the other direction", () => {
    const a = dragTurn(100, 0, 1000, 800, 0.5);
    const b = dragTurn(-100, 0, 1000, 800, 0.5);
    expect(a.az).toBeLessThan(0);
    expect(b.az).toBeCloseTo(-a.az);
  });

  it("covers the height range in about half the screen", () => {
    expect(dragTurn(0, 400, 1000, 800, 0.8).el).toBeCloseTo(0.8);
  });
});

describe("zoom", () => {
  const start = { az: 0, el: 0, zoom: 1, px: 0, py: 0 };

  it("never goes past the limits", () => {
    expect(zoomView(start, 50, 0, 0, 720, 540).zoom).toBe(4);
    expect(zoomView(start, 0.01, 0, 0, 720, 540).zoom).toBe(1);
  });

  it("keeps the point under the finger still", () => {
    const at = (v: typeof start, offset: number) => offset / v.zoom + v.px;
    const z = zoomView(start, 2, 100, 0, 720, 540);
    expect(z.zoom).toBe(2);
    expect(at(z, 100)).toBeCloseTo(at(start, 100));
  });

  it("keeps the pan inside the photo", () => {
    const v = clampView({ ...start, zoom: 2, px: 9999, py: -9999 }, 720, 540);
    expect(v.px).toBe(180);
    expect(v.py).toBe(-135);
  });
});

describe("jumpView", () => {
  const range = { full: true, lo: -Math.PI, hi: Math.PI };
  const heights = { min: -0.2, max: 0.9 };
  const v = { az: 0.3, el: 0.1, zoom: 1, px: 0, py: 0 };

  it("turns to a side from where the walk started", () => {
    expect(jumpView("back", v, 0.5, heights, range).az).toBeCloseTo(
      wrapAngle(0.5 + Math.PI),
    );
    expect(jumpView("left", v, 0, heights, range).az).toBeCloseTo(Math.PI / 2);
  });

  it("goes to the highest and lowest lap", () => {
    expect(jumpView("high", v, 0, heights, range).el).toBe(0.9);
    expect(jumpView("low", v, 0, heights, range).el).toBe(-0.2);
  });
});

describe("lockDrag", () => {
  it("does not lock a short drag", () => {
    const r = lockDrag(startDrag(), 3, 4);
    expect(r.drag.axis).toBeNull();
    expect([r.dx, r.dy]).toEqual([3, 4]);
  });

  it("locks to the main direction and damps the other", () => {
    let r = lockDrag(startDrag(), 10, 2);
    expect(r.drag.axis).toBe("x");
    r = lockDrag(r.drag, 4, 8);
    expect([r.dx, r.dy]).toEqual([4, 2]);
  });

  it("keeps the first lock", () => {
    let r = lockDrag(startDrag(), 1, 12);
    expect(r.drag.axis).toBe("y");
    r = lockDrag(r.drag, 40, 0);
    expect(r.drag.axis).toBe("y");
    expect(r.dx).toBe(10);
  });
});

describe("fling", () => {
  it("starts only from a quick release", () => {
    expect(flings({ x: 0.01, y: 0.01 })).toBe(false);
    expect(flings({ x: 0.6, y: 0 })).toBe(true);
  });

  it("smooths the pointer speed", () => {
    const v = trackVelocity({ x: 0, y: 0 }, 16, 0, 16);
    expect(v.x).toBeCloseTo(0.2);
    expect(trackVelocity(v, 0, 0, 0).x).toBeCloseTo(0.16);
  });

  it("slows down the same at 60 and 120 frames a second", () => {
    let slow = { x: 1, y: 0 };
    let fast = { x: 1, y: 0 };
    let slowDist = 0;
    let fastDist = 0;
    for (let i = 0; i < 30; i++) {
      const s = flingStep(slow, 1000 / 60);
      slow = s.v;
      slowDist += s.dx;
    }
    for (let i = 0; i < 60; i++) {
      const s = flingStep(fast, 1000 / 120);
      fast = s.v;
      fastDist += s.dx;
    }
    expect(fast.x).toBeCloseTo(slow.x, 6);
    expect(Math.abs(fastDist - slowDist) / slowDist).toBeLessThan(0.02);
  });

  it("stops", () => {
    let v = { x: 1, y: 0 };
    let steps = 0;
    for (; steps < 1000; steps++) {
      const s = flingStep(v, 16);
      v = s.v;
      if (s.done) break;
    }
    expect(steps).toBeLessThan(150);
  });

  it("caps a long frame", () => {
    expect(flingStep({ x: 1, y: 0 }, 500).dx).toBe(
      flingStep({ x: 1, y: 0 }, 48).dx,
    );
  });
});

describe("isWheelNotch", () => {
  const wheel = (o: Partial<Parameters<typeof isWheelNotch>[0]>) => ({
    deltaMode: 0,
    deltaX: 0,
    deltaY: 0,
    ...o,
  });

  it("reads whole notches as a mouse wheel", () => {
    expect(isWheelNotch(wheel({ deltaY: 100, wheelDeltaY: -120 }))).toBe(true);
    expect(isWheelNotch(wheel({ deltaMode: 1, deltaY: 3 }))).toBe(true);
  });

  it("reads a trackpad as a scroll, even a fast one", () => {
    expect(isWheelNotch(wheel({ deltaY: 80, wheelDeltaY: -96 }))).toBe(false);
    expect(isWheelNotch(wheel({ deltaY: 40, wheelDeltaY: -120 }))).toBe(false);
    expect(
      isWheelNotch(wheel({ deltaX: 4, deltaY: 120, wheelDeltaY: -120 })),
    ).toBe(false);
  });

  it("falls back to the step size without wheelDeltaY", () => {
    expect(isWheelNotch(wheel({ deltaY: 53 }))).toBe(true);
    expect(isWheelNotch(wheel({ deltaY: 6 }))).toBe(false);
  });
});
