import { describe, expect, it } from "vitest";
import { pairIssues } from "./contacts";
import { robotOf } from "./plan";
import { issueText, seconds } from "./text";
import { hold, line, makeData, type RunSpec } from "./tracker.fixture";

const spec = (path: RunSpec["path"], zone: string): RunSpec => ({
  match: "qm1",
  side: "depot",
  zone,
  path,
});
const data = makeData({
  1: [{ name: "A", runs: [spec(line([2, 7], [10, 7]), "Depot Trench")] }],
  2: [{ name: "A", runs: [spec(hold([6, 7]), "Depot Trench")] }],
});
const choice = { routine: "A", side: "depot" as const };

describe("seconds", () => {
  it("shows one decimal", () => {
    expect(seconds(14.25)).toBe("14.3 s");
    expect(seconds(0)).toBe("0.0 s");
  });
});

describe("issueText", () => {
  it("says partners that share a start and may cross, with where", () => {
    const [issue] = pairIssues(data, [
      robotOf(data, 1, "blue", choice),
      robotOf(data, 2, "blue", choice),
    ]);
    const text = issueText(issue as NonNullable<typeof issue>, data.field);
    expect(text).toBe(
      "1 and 2 both start in Depot Trench and may cross at 2.0 s (Depot Trench)",
    );
  });

  it("says may meet for robots on different alliances, and leaves out the place without a field", () => {
    const middle = makeData({
      7: [{ name: "A", runs: [spec(hold([8.25, 4]), "Center hub")] }],
      8: [{ name: "A", runs: [spec(hold([8.25, 4]), "Center hub")] }],
    });
    const [issue] = pairIssues(middle, [
      robotOf(middle, 7, "blue", choice),
      robotOf(middle, 8, "red", choice),
    ]);
    const found = issue as NonNullable<typeof issue>;
    expect(issueText(found, middle.field)).toBe(
      "7 and 8 may meet at 0.0 s (Center hub)",
    );
    expect(issueText(found)).toBe("7 and 8 may meet at 0.0 s");
  });
});
