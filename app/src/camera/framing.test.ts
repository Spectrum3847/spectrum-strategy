import { describe, expect, it } from "vitest";
import { analyseFrame, framingLimits } from "./framing";

type Rgb = [number, number, number];

function picture(width: number, height: number, bg: Rgb = grey) {
  const px = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    px.set([...bg, 255], i * 4);
  }
  const fill = (x0: number, y0: number, w: number, h: number, c: Rgb) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++)
        px.set([...c, 255], (y * width + x) * 4);
    }
  };
  return { px, fill };
}

const red: Rgb = [200, 20, 20];
const blue: Rgb = [20, 40, 200];
const purple: Rgb = [87, 20, 220];
const white: Rgb = [250, 250, 250];
const grey: Rgb = [120, 120, 120];

type Fill = ReturnType<typeof picture>["fill"];

function digits(fill: Fill, x0: number, y0: number) {
  for (let i = 0; i < 4; i++) {
    const x = x0 + i * 10;
    fill(x, y0, 6, 2, white);
    fill(x, y0, 2, 12, white);
    fill(x, y0 + 10, 6, 2, white);
  }
}

function bumper(fill: Fill, x: number, y: number, w: number, c: Rgb = red) {
  fill(x, y, w, 40, c);
  digits(fill, x + Math.floor((w - 36) / 2), y + 14);
}

function bigBumper(fill: Fill, x: number, y: number, w: number, size: number) {
  const t = Math.max(2, Math.round(size / 6));
  const cw = Math.round(size / 2);
  fill(x, y, w, size * 3, red);
  const x0 = x + Math.floor((w - (4 * cw + 3 * t * 2)) / 2);
  for (let i = 0; i < 4; i++) {
    const cx = x0 + i * (cw + t * 2);
    const cy = y + size;
    fill(cx, cy, cw, t, white);
    fill(cx, cy, t, size, white);
    fill(cx, cy + size - t, cw, t, white);
  }
}

const W = 200;
const H = 200;

describe("analyseFrame", () => {
  it("accepts a centred numbered bumper with room above", () => {
    const { px, fill } = picture(W, H);
    bumper(fill, 40, 90, 120);
    const r = analyseFrame(px, W, H);
    expect(r).toMatchObject({
      bumper: true,
      number: true,
      fits: true,
      why: "",
    });
    expect(r.fabric).toBeGreaterThan(0.05);
    expect(r.fabric).toBeLessThanOrEqual(1);
    expect(r.box?.digitLong).toBeLessThan(framingLimits.close);
  });

  it("accepts a blue bumper", () => {
    const { px, fill } = picture(W, H);
    bumper(fill, 40, 90, 120, blue);
    expect(analyseFrame(px, W, H)).toMatchObject({ bumper: true, fits: true });
  });

  it("does not warn about a bumper running off the edges", () => {
    const { px, fill } = picture(W, H);
    bumper(fill, 0, 160, 200);
    expect(analyseFrame(px, W, H)).toMatchObject({ fits: true, why: "" });
  });

  it("warns when the camera is very close to the bumper", () => {
    const { px, fill } = picture(W, H);
    bigBumper(fill, 20, 80, 160, 24);
    const r = analyseFrame(px, W, H);
    expect(r.why).toBe("too close");
    expect(r.fits).toBe(false);
  });

  it("measures closeness against the long side, so sideways does not warn", () => {
    const { px, fill } = picture(320, 180);
    bigBumper(fill, 80, 60, 160, 18);
    expect(analyseFrame(px, 320, 180).why).toBe("");
  });

  it("finds the number in dim, warm light", () => {
    const { px, fill } = picture(W, H);
    bumper(fill, 40, 90, 120);
    for (let i = 0; i < px.length; i += 4) {
      px[i] = (px[i] ?? 0) * 0.45;
      px[i + 1] = (px[i + 1] ?? 0) * 0.35;
      px[i + 2] = (px[i + 2] ?? 0) * 0.25;
    }
    expect(analyseFrame(px, W, H)).toMatchObject({
      bumper: true,
      number: true,
    });
  });

  it("does not count blue fabric without a number", () => {
    const { px, fill } = picture(W, H);
    fill(40, 90, 120, 40, blue);
    expect(analyseFrame(px, W, H)).toMatchObject({
      bumper: false,
      number: false,
      box: null,
      fits: null,
      why: "no bumper number in view",
    });
  });

  it("reports no bumper on a frame without bumper colour", () => {
    const { px } = picture(W, H);
    expect(analyseFrame(px, W, H)).toMatchObject({
      fabric: 0,
      bumper: false,
      fits: null,
      why: "no bumper",
    });
  });

  it("does not treat purple as fabric", () => {
    const { px, fill } = picture(W, H);
    bumper(fill, 40, 90, 120, purple);
    expect(analyseFrame(px, W, H)).toMatchObject({
      fabric: 0,
      bumper: false,
      why: "no bumper",
    });
  });

  it("ignores a numbered patch right under the bumper", () => {
    const h = 260;
    const { px, fill } = picture(W, h);
    bumper(fill, 40, 80, 120);
    bumper(fill, 40, 130, 120);
    const r = analyseFrame(px, W, h);
    expect(r.bumper).toBe(true);
    expect(r.box?.top).toBeCloseTo(80 / h, 1);
    expect(r.box?.bottom).toBeCloseTo((h - 120) / h, 1);
  });
});
