import { describe, expect, it } from "vitest";
import { allianceFit } from "./allianceFit";
import { noFacts } from "./facts";

describe("alliance fit", () => {
  it("counts the best three by what each carries into playoffs", () => {
    const ours = [100, 90].map((mean) => ({ ...noFacts, mean }));
    expect(allianceFit(ours, { ...noFacts, mean: 80, defender: true })).toEqual(
      [
        "+29 playoff pts (now 157, would be 186)",
        "Plays defense: none of ours does",
      ],
    );
    expect(allianceFit(ours, { ...noFacts, mean: 0, defender: true })).toEqual([
      "Plays defense: none of ours does",
      "No change to our playoff pts (now 157)",
    ]);
  });

  it("judges a fourth robot as a swap for the second pick", () => {
    const ours = [100, 90, 80].map((mean) => ({ ...noFacts, mean }));
    expect(allianceFit(ours, { ...noFacts, mean: 87 })[0]).toBe(
      "If it plays instead of our second pick: +2 playoff pts (now 186, would be 188)",
    );
    expect(allianceFit(ours, { ...noFacts, mean: 70 }).at(-1)).toBe(
      "If it plays instead of our second pick: -4 playoff pts (now 186, would be 182)",
    );
    expect(allianceFit(ours, { ...noFacts, mean: 80 }).at(-1)).toBe(
      "If it plays instead of our second pick: no change (now 186, would be 186)",
    );
  });

  it("scales only the fuel part of a total and says so", () => {
    const ours = [100, 90].map((mean) => ({ ...noFacts, mean, fuel: 50 }));
    const scale = { k: 1.2, alliances: 40 };
    const [line] = allianceFit(ours, { ...noFacts, mean: 80, fuel: 40 }, scale);
    expect(line).toBe(
      "+32 playoff pts (now 173, would be 205, scaled x1.20 from 40 alliances)",
    );
    expect(
      allianceFit(ours, { ...noFacts, mean: 0, fuel: 0 }, scale).at(-1),
    ).toBe(
      "No change to our playoff pts (now 173, scaled x1.20 from 40 alliances)",
    );
  });

  it("leaves a total with no fuel figure as it is", () => {
    const ours = [100, 90].map((mean) => ({ ...noFacts, mean }));
    const scale = { k: 1.4, alliances: 40 };
    expect(allianceFit(ours, { ...noFacts, mean: 80 }, scale)[0]).toContain(
      "+29 playoff pts (now 157, would be 186",
    );
  });

  it("adds no label when the scale is within a hundredth of 1, though it still applies", () => {
    const ours = [100, 90].map((mean) => ({ ...noFacts, mean, fuel: 50 }));
    const [line] = allianceFit(
      ours,
      { ...noFacts, mean: 80, fuel: 50 },
      { k: 1.004, alliances: 40 },
    );
    expect(line).toBe("+29 playoff pts (now 157, would be 186)");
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
