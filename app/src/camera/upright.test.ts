import { describe, expect, it } from "vitest";
import { type Turn, uprightTurn } from "./upright";

const scene = (u: number, v: number) =>
  (u < 0.4 && v < 0.3 ? 600 : 0) + Math.round(u * 120);

function image(w: number, h: number, at: (u: number, v: number) => number) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const g = at((x + 0.5) / w, (y + 0.5) / h) / 3;
      const i = (y * w + x) * 4;
      data[i] = g;
      data[i + 1] = g;
      data[i + 2] = g;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}

function sensor(turn: Turn, w: number, h: number) {
  const side = turn % 180 === 0;
  return image(side ? w : h, side ? h : w, (u, v) => {
    if (turn === 90) return scene(1 - v, u);
    if (turn === 180) return scene(1 - u, 1 - v);
    if (turn === 270) return scene(v, 1 - u);
    return scene(u, v);
  });
}

describe("uprightTurn", () => {
  const preview = image(160, 90, scene);

  it.each([0, 90, 180, 270] as const)("finds a %i degree turn", (turn) => {
    expect(uprightTurn(sensor(turn, 160, 90), preview)).toBe(turn);
  });

  it.each([0, 90, 180, 270] as const)(
    "finds a %i degree turn on a 4:3 photo against a 16:9 preview",
    (turn) => {
      expect(uprightTurn(sensor(turn, 120, 90), preview)).toBe(turn);
    },
  );
});
