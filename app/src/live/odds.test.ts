import { describe, expect, it } from "vitest";
import { oddsFor } from "./odds";

const forecast = { redScore: 90, blueScore: 70, redWin: 0.65 };

describe("oddsFor", () => {
  it("reads red's forecast for a red team", () => {
    expect(oddsFor(forecast, "red")).toEqual({
      win: 0.65,
      ours: 90,
      theirs: 70,
    });
  });

  it("turns it around for a blue team", () => {
    const odds = oddsFor(forecast, "blue");
    expect(odds.win).toBeCloseTo(0.35);
    expect(odds).toMatchObject({ ours: 70, theirs: 90 });
  });
});
