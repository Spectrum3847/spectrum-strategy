import { describe, expect, it } from "vitest";
import type { Path } from "./data";
import {
  fieldToView,
  lastSeen,
  pathLines,
  posAt,
  toView,
  unseenShare,
  zoneAt,
} from "./frame";
import { hold, line, makeData, unseen } from "./tracker.fixture";

const { field } = makeData({});

describe("toView", () => {
  it("mirrors a blue robot's path, so blue starts on the right", () => {
    expect(toView([2, 7], "blue", field)).toEqual([14.5, 7]);
  });

  it("turns a red robot's path half a circle, so red starts on the left", () => {
    expect(toView([2, 7], "red", field)).toEqual([2, 1]);
  });

  it("puts one start spot at opposite corners for the two alliances", () => {
    const [bx, by] = toView([4.1, 7.2], "blue", field);
    const [rx, ry] = toView([4.1, 7.2], "red", field);
    expect(bx + rx).toBeCloseTo(field.L);
    expect(by + ry).toBeCloseTo(field.W);
  });

  it("mirrors the field's geometry in x", () => {
    expect(fieldToView([0, 5.4], field)).toEqual([16.5, 5.4]);
  });
});

describe("posAt", () => {
  const path = line([0, 0], [10, 0], 5);

  it("reads a point and interpolates between two", () => {
    expect(posAt(path, 0, 0.2)).toEqual([0, 0]);
    expect(posAt(path, 2.5, 0.2)?.[0]).toBeCloseTo(5);
    expect(posAt(path, 2.6, 0.2)?.[0]).toBeCloseTo(5.2);
  });

  it("stays at the ends", () => {
    expect(posAt(path, 99, 0.2)).toEqual([10, 0]);
    expect(posAt(path, -1, 0.2)).toEqual([0, 0]);
  });

  it("bridges a gap of one second or less in a straight line", () => {
    const gap = unseen(path, 10, 14);
    expect(posAt(gap, 2.4, 0.2)?.[0]).toBeCloseTo(4.8);
  });

  it("leaves a longer gap as unknown", () => {
    const gap = unseen(path, 10, 15);
    expect(posAt(gap, 2.4, 0.2)).toBeNull();
  });

  it("is null before the first sighting and after the last", () => {
    expect(posAt(unseen(path, 0, 3), 0.2, 0.2)).toBeNull();
    expect(posAt(unseen(path, 98, 101), 20, 0.2)).toBeNull();
    expect(posAt([], 1, 0.2)).toBeNull();
  });
});

describe("lastSeen", () => {
  it("holds the last position through a gap and the first before one", () => {
    const gap = unseen(line([0, 0], [10, 0], 5), 10, 30);
    expect(lastSeen(gap, 3, 0.2)?.[0]).toBeCloseTo(3.6);
    expect(lastSeen(unseen(hold([1, 1]), 0, 5), 0.4, 0.2)).toEqual([1, 1]);
  });
});

describe("pathLines", () => {
  const full: Path = line([2, 3], [4, 3]);

  it("draws one line for a whole path", () => {
    expect(pathLines(full, "blue", field, 0.2)).toHaveLength(1);
  });

  it("draws through a gap of one second", () => {
    expect(pathLines(unseen(full, 10, 14), "blue", field, 0.2)).toHaveLength(1);
  });

  it("starts a new line after a longer gap", () => {
    expect(pathLines(unseen(full, 10, 15), "blue", field, 0.2)).toHaveLength(2);
  });

  it("stops at the given time", () => {
    const lines = pathLines(full, "blue", field, 0.2, 1);
    expect(lines[0]).toHaveLength(6);
  });

  it("puts the points in the view frame", () => {
    expect(pathLines(hold([2, 3]), "red", field, 0.2)[0]?.[0]).toEqual([2, 5]);
  });
});

describe("unseenShare", () => {
  it("is the share of points not seen", () => {
    expect(unseenShare(unseen(hold([1, 1]), 0, 50))).toBeCloseTo(50 / 101);
    expect(unseenShare([])).toBe(1);
  });
});

describe("zoneAt", () => {
  it("names the zone by the position across the field", () => {
    expect(zoneAt([14, 7], field)).toBe("Depot Trench");
    expect(zoneAt([14, 1], field)).toBe("Outpost Trench");
  });

  it("turns a position on red's half back to the blue frame", () => {
    expect(zoneAt([2, 1], field)).toBe("Depot Trench");
    expect(zoneAt([2, 7], field)).toBe("Outpost Trench");
  });
});
