import { describe, expect, it } from "vitest";
import { allianceFit } from "./allianceFit";
import { noFacts } from "./facts";

describe("alliance fit", () => {
  it("counts only the best three and puts a no-gain line last", () => {
    const ours = [100, 90, 80].map((mean) => ({ ...noFacts, mean }));
    const lines = allianceFit(ours, { ...noFacts, mean: 50, defender: true });
    expect(lines).toEqual([
      "Plays defense: none of ours does",
      "No change to our best 3 (now 270)",
    ]);
    expect(allianceFit(ours, { ...noFacts, mean: 110 })[0]).toContain(
      "+30 pts",
    );
  });
  it("scales only the fuel part of a total and says so", () => {
    const ours = [100, 90, 80].map((mean) => ({ ...noFacts, mean, fuel: 50 }));
    const scale = { k: 1.2, alliances: 40 };
    const [line] = allianceFit(
      ours,
      { ...noFacts, mean: 110, fuel: 60 },
      scale,
    );
    expect(line).toBe(
      "+32 pts to our best 3 (now 300, would be 332, scaled x1.20 from 40 alliances)",
    );
    expect(
      allianceFit(ours, { ...noFacts, mean: 50, fuel: 20 }, scale).at(-1),
    ).toBe("No change to our best 3 (now 300, scaled x1.20 from 40 alliances)");
  });
  it("leaves a total with no fuel figure as it is", () => {
    const ours = [100, 90, 80].map((mean) => ({ ...noFacts, mean }));
    const scale = { k: 1.4, alliances: 40 };
    expect(allianceFit(ours, { ...noFacts, mean: 110 }, scale)[0]).toContain(
      "+30 pts to our best 3 (now 270, would be 300",
    );
  });
  it("adds no label when the scale is within a hundredth of 1, though it still applies", () => {
    const ours = [100, 90, 80].map((mean) => ({
      ...noFacts,
      mean,
      fuel: 100,
    }));
    const [line] = allianceFit(
      ours,
      { ...noFacts, mean: 110, fuel: 100 },
      { k: 1.004, alliances: 40 },
    );
    expect(line).toBe("+30 pts to our best 3 (now 271, would be 301)");
  });
  it("requires three attempts and two thirds success for reliable L3", () => {
    const result = allianceFit([], {
      ...noFacts,
      l3: { attempts: 3, successes: 2 },
    });
    expect(result[0]).toContain("Reliable L3");
    expect(
      allianceFit([], { ...noFacts, l3: { attempts: 2, successes: 2 } }),
    ).toEqual([]);
  });
});
