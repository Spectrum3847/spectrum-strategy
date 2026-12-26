import { describe, expect, it } from "vitest";
import {
  cropSize,
  detInput,
  fabricShare,
  readingBoxes,
  recHeight,
  recInput,
  recWidth,
} from "./crops";

const box = { cx: 50, cy: 40, w: 100, h: 30, ang: 0.1 };

describe("readingBoxes", () => {
  it("reads a wide box right way up and upside down", () => {
    const boxes = readingBoxes(box);
    expect(boxes[0]).toEqual(box);
    expect(boxes[3]?.ang).toBeCloseTo(0.1 + Math.PI);
    expect(boxes[3]?.w).toBe(100);
  });

  it("also reads each way up turned both ways", () => {
    const boxes = readingBoxes(box);
    expect(boxes).toHaveLength(6);
    expect(boxes.slice(1, 3).map((b) => b.ang - 0.1)).toEqual([
      expect.closeTo(0.2),
      expect.closeTo(-0.2),
    ]);
  });

  it("turns a tall box a quarter either way and swaps its sides", () => {
    const tall = { cx: 10, cy: 10, w: 20, h: 90, ang: 0 };
    const boxes = readingBoxes(tall);
    expect([boxes[0]?.w, boxes[0]?.h]).toEqual([90, 20]);
    expect(boxes[0]?.ang).toBeCloseTo(Math.PI / 2);
    expect(boxes[3]?.ang).toBeCloseTo(-Math.PI / 2);
  });

  it("calls a box tall only past 1.3 times its width", () => {
    expect(readingBoxes({ ...box, w: 100, h: 129 })[0]?.w).toBe(100);
    expect(readingBoxes({ ...box, w: 100, h: 131 })[0]?.w).toBe(131);
  });
});

const px = (...rgb: [number, number, number][]) =>
  rgb.flatMap(([r, g, b]) => [r, g, b, 255]);

describe("fabricShare", () => {
  it("counts bumper red and blue against the other non-white pixels", () => {
    const red: [number, number, number] = [200, 20, 20];
    const blue: [number, number, number] = [20, 40, 200];
    const grey: [number, number, number] = [120, 120, 120];
    const white: [number, number, number] = [250, 250, 250];
    expect(fabricShare(px(red, blue, grey, white))).toBeCloseTo(2 / 3);
    expect(fabricShare(px(white, white))).toBe(0);
    expect(fabricShare(px(grey, [20, 200, 20]))).toBe(0);
  });
});

describe("cropSize", () => {
  it("pads a tenth of the width each side and a quarter of the height", () => {
    expect(cropSize(box)).toEqual({ w: 120, h: 45 });
  });
});

describe("recWidth", () => {
  it("keeps the proportion at height 48 and clamps 8 to 320", () => {
    expect(recHeight).toBe(48);
    expect(recWidth(96, 48)).toBe(96);
    expect(recWidth(1, 100)).toBe(8);
    expect(recWidth(1000, 20)).toBe(320);
  });
});

describe("model inputs", () => {
  const px = [255, 0, 51, 255];

  it("recogniser input is channels first, BGR, from -1 to 1", () => {
    const x = recInput(px, 1, 1);
    expect(x[0]).toBeCloseTo(51 / 127.5 - 1, 5);
    expect(x[1]).toBeCloseTo(-1, 5);
    expect(x[2]).toBeCloseTo(1, 5);
  });

  it("detector input is BGR, normalised by the ImageNet mean and deviation", () => {
    const x = detInput(px, 1, 1);
    expect(x[0]).toBeCloseTo((51 / 255 - 0.485) / 0.229, 5);
    expect(x[1]).toBeCloseTo((0 - 0.456) / 0.224, 5);
    expect(x[2]).toBeCloseTo((1 - 0.406) / 0.225, 5);
  });
});
