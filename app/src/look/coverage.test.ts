import { describe, expect, it } from "vitest";
import {
  gapText,
  lookCoverage,
  thinLaps,
  thinText,
  turnText,
} from "./coverage";

const rad = (deg: number) => (deg * Math.PI) / 180;

function lap(from: number, to: number, el: number, step = 5) {
  const out: { az: number; el: number }[] = [];
  for (let d = from; d < to; d += step) out.push({ az: rad(d), el: rad(el) });
  return out;
}

describe("lookCoverage", () => {
  it("is null with no photos", () => {
    expect(lookCoverage([])).toBeNull();
  });

  it("sees all the way round with no gaps on a full lap", () => {
    const c = lookCoverage(lap(0, 360, 30));
    expect(c?.seenDeg).toBe(360);
    expect(c?.gaps).toEqual([]);
    expect(gapText(c)).toBeNull();
  });

  it("names the back when a quarter behind the robot is missing", () => {
    const c = lookCoverage([...lap(0, 135, 30), ...lap(225, 360, 30)]);
    expect(c?.seenDeg).toBe(270);
    expect(c?.gaps[0]).toEqual({ deg: 90, side: "back" });
    expect(gapText(c)).toBe("No photos from the back (a 90 degree gap)");
  });

  it("counts from the first photo and joins a hole that ends at the front", () => {
    const c = lookCoverage(lap(30, 330, 30));
    expect(c?.gaps).toHaveLength(1);
    expect(c?.gaps[0]).toEqual({ deg: 60, side: "front right" });
  });

  it("counts sparse photos all round as going round", () => {
    const c = lookCoverage(lap(0, 360, 30, 30));
    expect(c?.seenDeg).toBe(345);
    expect(turnText(c?.seenDeg ?? 0)).toBe("345 degrees round");
    expect(c?.rings[1]?.filter(Boolean)).toHaveLength(12);
  });

  it("ignores a gap under the warning size", () => {
    const c = lookCoverage([...lap(0, 150, 30), ...lap(180, 360, 30)]);
    expect(c?.gaps[0]?.deg).toBe(30);
    expect(gapText(c)).toBeNull();
  });

  it("files photos by height into the three laps", () => {
    const c = lookCoverage([
      ...lap(0, 360, 15),
      ...lap(0, 360, 30),
      ...lap(0, 90, 50),
    ]);
    expect(c?.rings[0]?.every(Boolean)).toBe(true);
    expect(c?.rings[1]?.every(Boolean)).toBe(true);
    expect(c?.rings[2]?.filter(Boolean)).toHaveLength(6);
    expect(thinLaps(c)).toEqual([]);
  });

  it("says which laps have few photos", () => {
    const c = lookCoverage(lap(0, 360, 30));
    expect(thinLaps(c)).toEqual(["low", "high"]);
    expect(thinText(c)).toBe("Few photos at low height or from above");
  });
});

describe("turnText", () => {
  it("says all the way round near a full turn", () => {
    expect(turnText(352)).toBe("all the way round");
    expect(turnText(270)).toBe("270 degrees round");
  });
});
