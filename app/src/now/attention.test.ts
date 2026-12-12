import { describe, expect, it } from "vitest";
import type { Counts } from "../pit/status";
import { attentionLines, pitText } from "./attention";

const counts = (over: Partial<Counts>): Counts => ({
  both: 0,
  questions: 0,
  photos: 0,
  none: 0,
  away: 0,
  total: 0,
  ...over,
});

describe("pitText", () => {
  it("breaks the unfinished teams down", () => {
    expect(
      pitText(
        counts({
          total: 40,
          both: 3,
          none: 3,
          questions: 30,
          photos: 4,
          away: 1,
        }),
      ),
    ).toBe(
      "Pit: 37 teams not finished: 3 not started, 30 need photos, 4 need questions (1 marked try later)",
    );
  });

  it("leaves out a part at zero and says team for one", () => {
    expect(pitText(counts({ total: 2, both: 1, photos: 1 }))).toBe(
      "Pit: 1 team not finished: 1 need questions",
    );
  });
});

describe("attentionLines", () => {
  const quiet = { unsent: 0, refused: 0, gaps: null, lowCapture: 0, pit: null };

  it("is empty when nothing needs attention", () => {
    expect(attentionLines(quiet)).toEqual([]);
    expect(
      attentionLines({
        ...quiet,
        gaps: { robots: 0, matches: [] },
        pit: counts({ total: 5, both: 5 }),
      }),
    ).toEqual([]);
  });

  it("lists each problem with its count and where to fix it", () => {
    const lines = attentionLines({
      unsent: 2,
      refused: 1,
      gaps: { robots: 4, matches: ["Q3", "Q5"] },
      lowCapture: 3,
      pit: counts({ total: 6, both: 4, none: 2 }),
    });
    expect(lines.map((l) => [l.id, l.label, l.to])).toEqual([
      ["unsent", "Open Scout", "/scout"],
      ["refused", "Open Scout", "/scout"],
      ["gaps", "See coverage", "#coverage-h"],
      ["capture", "See accuracy", "/scout/accuracy"],
      ["pit", "Open Pit", "/scout/pit"],
    ]);
    expect(lines.map((l) => l.text)).toEqual([
      "2 scout entries not in the database yet",
      "1 scout entry refused by the database",
      "4 robots unscouted in the last 10 matches (Q3, Q5)",
      "3 recent alliances captured under 75% of official fuel",
      "Pit: 2 teams not finished: 2 not started",
    ]);
  });

  it("asks for the robot report of our latest match, after the scouting lines", () => {
    const lines = attentionLines({
      ...quiet,
      refused: 1,
      gaps: { robots: 1, matches: ["Q1"] },
      report: { label: "Q14", key: "2027test_qm14", filed: false },
    });
    expect(lines.map((l) => l.id)).toEqual(["refused", "report", "gaps"]);
    expect(lines[1]).toMatchObject({
      text: "Write the robot report for Q14, then send it to the mentors",
      label: "Open report",
      to: "/matches/2027test_qm14",
    });
  });

  it("asks to send a report that is saved but not sent", () => {
    const [line] = attentionLines({
      ...quiet,
      report: { label: "Q14", key: "2027test_qm14", filed: true },
    });
    expect(line?.text).toBe("Send the robot report for Q14 to the mentors");
  });

  it("makes only the coverage link point inside the page", () => {
    const lines = attentionLines({
      ...quiet,
      gaps: { robots: 1, matches: ["Q1"] },
      pit: counts({ total: 1, none: 1 }),
    });
    expect(lines.map((l) => l.here ?? false)).toEqual([true, false]);
  });

  it("says alliance for one", () => {
    expect(
      attentionLines({ ...quiet, lowCapture: 1 }).map((l) => l.text),
    ).toEqual(["1 recent alliance captured under 75% of official fuel"]);
  });

  it("skips what is still loading", () => {
    expect(attentionLines({ ...quiet, unsent: 1 })).toHaveLength(1);
  });
});
