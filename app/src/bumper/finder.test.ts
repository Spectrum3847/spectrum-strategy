import { describe, expect, it } from "vitest";
import { boxOf, bumperBoxes, detSize, regions, textBoxes } from "./finder";

type Rgb = [number, number, number];

function picture(width: number, height: number, bg: Rgb) {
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
const white: Rgb = [250, 250, 250];
const grey: Rgb = [120, 120, 120];

function number4(
  fill: ReturnType<typeof picture>["fill"],
  x0: number,
  y0: number,
) {
  for (let i = 0; i < 4; i++) {
    const x = x0 + i * 18;
    fill(x, y0, 10, 4, white);
    fill(x, y0, 4, 24, white);
    fill(x, y0 + 20, 10, 4, white);
  }
}

describe("bumperBoxes", () => {
  it("finds white characters on red fabric as one line", () => {
    const { px, fill } = picture(200, 100, red);
    number4(fill, 50, 38);
    const boxes = bumperBoxes(px, 200, 100, 1);
    expect(boxes).toHaveLength(1);
    const b = boxes[0];
    expect(b?.cx).toBeGreaterThan(70);
    expect(b?.cx).toBeLessThan(110);
    expect(b?.cy).toBeGreaterThan(40);
    expect(b?.cy).toBeLessThan(60);
    expect(b?.w).toBeGreaterThan(b?.h ?? 0);
  });

  it("finds them on blue fabric", () => {
    const { px, fill } = picture(200, 100, blue);
    number4(fill, 50, 38);
    expect(bumperBoxes(px, 200, 100, 1)).toHaveLength(1);
  });

  it("gives boxes in the photo's pixels when scaled down by k", () => {
    const { px, fill } = picture(200, 100, red);
    number4(fill, 50, 38);
    const [half] = bumperBoxes(px, 200, 100, 0.5);
    const [full] = bumperBoxes(px, 200, 100, 1);
    expect(half?.cx).toBeCloseTo((full?.cx ?? 0) * 2, 5);
  });

  it("ignores white on grey, which is not bumper fabric", () => {
    const { px, fill } = picture(200, 100, grey);
    number4(fill, 50, 38);
    expect(bumperBoxes(px, 200, 100, 1)).toEqual([]);
  });

  it("ignores a lone character", () => {
    const { px, fill } = picture(200, 100, red);
    fill(90, 38, 10, 4, white);
    fill(90, 38, 4, 24, white);
    fill(90, 58, 10, 4, white);
    expect(bumperBoxes(px, 200, 100, 1)).toEqual([]);
  });
});

describe("regions", () => {
  it("groups 4-connected pixels and applies the keep rule", () => {
    const on = new Set([0, 1, 6, 7, 5, 11]);
    const found = regions(
      (i) => on.has(i),
      6,
      2,
      () => true,
    );
    expect(found.map((r) => r.length).sort()).toEqual([2, 4]);
    expect(
      regions(
        (i) => on.has(i),
        6,
        2,
        (px) => px.length > 2,
      ),
    ).toHaveLength(1);
  });
});

describe("boxOf", () => {
  it("fits a horizontal bar", () => {
    const px: number[] = [];
    for (let y = 3; y <= 4; y++)
      for (let x = 5; x <= 14; x++) px.push(y * 30 + x);
    const b = boxOf(px, 30, 1, (w, h) => [w, h]);
    expect(b.ang).toBeCloseTo(0, 5);
    expect(b.cx).toBeCloseTo(9.5, 5);
    expect(b.cy).toBeCloseTo(3.5, 5);
    expect(b.w).toBeCloseTo(10, 5);
    expect(b.h).toBeCloseTo(2, 5);
  });
});

describe("detSize", () => {
  it("scales the long side near the target and rounds both to 32", () => {
    expect(detSize(2000, 1000, 640)).toEqual({ w: 640, h: 320 });
    expect(detSize(1000, 2000, 640)).toEqual({ w: 320, h: 640 });
    expect(detSize(100, 10, 640)).toEqual({ w: 640, h: 64 });
    expect(detSize(10, 10, 20).w).toBe(32);
  });
});

describe("textBoxes", () => {
  it("turns a block of high probability into one box, grown by the margin", () => {
    const w = 128;
    const h = 64;
    const prob = new Float32Array(w * h);
    for (let y = 20; y < 36; y++)
      for (let x = 30; x < 100; x++) prob[y * w + x] = 0.9;
    const boxes = textBoxes(prob, w, h, w, h);
    expect(boxes).toHaveLength(1);
    expect(boxes[0]?.w).toBeGreaterThan(70);
    expect(boxes[0]?.h).toBeGreaterThan(16);
  });

  it("scales the box back to the photo's pixels", () => {
    const w = 128;
    const h = 64;
    const prob = new Float32Array(w * h);
    for (let y = 20; y < 36; y++)
      for (let x = 30; x < 100; x++) prob[y * w + x] = 0.9;
    const [same] = textBoxes(prob, w, h, w, h);
    const [twice] = textBoxes(prob, w, h, w * 2, h * 2);
    expect(twice?.cx).toBeCloseTo((same?.cx ?? 0) * 2, 5);
    expect(twice?.w).toBeCloseTo((same?.w ?? 0) * 2, 5);
  });

  it("drops weak and tiny regions", () => {
    const w = 64;
    const h = 64;
    const weak = new Float32Array(w * h);
    for (let y = 10; y < 30; y++)
      for (let x = 10; x < 50; x++) weak[y * w + x] = 0.35;
    expect(textBoxes(weak, w, h, w, h)).toEqual([]);
    const tiny = new Float32Array(w * h);
    for (let y = 10; y < 14; y++)
      for (let x = 10; x < 20; x++) tiny[y * w + x] = 0.9;
    expect(textBoxes(tiny, w, h, w, h)).toEqual([]);
  });
});
