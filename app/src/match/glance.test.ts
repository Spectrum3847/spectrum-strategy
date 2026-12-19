import { describe, expect, it } from "vitest";
import bundledPit from "../../../assets/pit_scout_config_default.json";
import bundled from "../../../assets/scout_config_default.json";
import { parseConfig } from "../scout/config";
import type { TraitRating } from "../trex/ratings";
import {
  biggestThreat,
  climbText,
  expectedLine,
  expectedPoints,
  glanceLine,
  matchInfoRows,
  summaryLines,
} from "./glance";
import { buildRobots, type RobotRow } from "./robots";

const [blank] = buildRobots({
  config: parseConfig(bundled),
  pitConfig: parseConfig(bundledPit),
  matchKey: "2027test_qm1",
  red: [1111],
  blue: [],
  entries: [],
  pit: [],
  nicknames: new Map(),
  epa: null,
}) as [RobotRow];

const row = (over: Partial<RobotRow>): RobotRow => ({ ...blank, ...over });

const scouted = {
  matches: 3,
  auto: 5,
  teleop: 15,
  maxAuto: 8,
  maxTeleop: 24,
};

describe("expectedPoints", () => {
  it("prefers EPA", () => {
    expect(expectedPoints(row({ ...scouted, epa: 30 }))).toEqual({
      value: 30,
      source: "EPA",
    });
  });

  it("falls back to the scouted typical score", () => {
    expect(expectedPoints(row(scouted))).toEqual({
      value: 20,
      source: "scouted",
    });
  });

  it("is null for an unscouted robot without EPA", () => {
    expect(expectedPoints(row({}))).toBeNull();
    expect(expectedLine(row({}))).toBe("Not scouted yet");
  });

  it("says where the number comes from", () => {
    expect(expectedLine(row({ epa: 21.44 }))).toBe(
      "Expected 21.4 points (Statbotics EPA)",
    );
    expect(expectedLine(row(scouted))).toBe(
      "Expected 20.0 points (scouted typical score)",
    );
  });
});

describe("biggestThreat", () => {
  it("picks the most expected points", () => {
    expect(
      biggestThreat([
        row({ team: 1, epa: 10 }),
        row({ team: 2, epa: 25 }),
        row({ team: 3 }),
      ]),
    ).toEqual({ team: 2, points: 25, source: "EPA" });
  });

  it("ranks on EPA alone when any robot has one", () => {
    expect(
      biggestThreat([
        row({ team: 1, epa: 18 }),
        row({ team: 2, ...scouted, auto: 30, teleop: 30 }),
      ]),
    ).toEqual({ team: 1, points: 18, source: "EPA" });
  });

  it("ranks on scouted scores when no robot has EPA", () => {
    expect(
      biggestThreat([
        row({ team: 1, ...scouted }),
        row({ team: 2, ...scouted, teleop: 25 }),
      ]),
    ).toEqual({ team: 2, points: 30, source: "scouted" });
  });

  it("is null when nobody has a number", () => {
    expect(biggestThreat([row({ team: 1 })])).toBeNull();
  });
});

describe("climbText", () => {
  it("shows the usual level and climbs made out of tries", () => {
    expect(
      climbText(row({ endgame: { made: 7, tries: 8, usual: "L3" } })),
    ).toBe("L3 7/8");
  });

  it("says none when every try failed", () => {
    expect(climbText(row({ endgame: { made: 0, tries: 2, usual: "" } }))).toBe(
      "none 0/2",
    );
  });

  it("is a dash with no tries", () => {
    expect(climbText(row({}))).toBe("--");
  });
});

describe("matchInfoRows", () => {
  const value = (rows: ReturnType<typeof matchInfoRows>, label: string) =>
    rows.find((r) => r.label === label)?.value;

  it("lists every row for a robot with data", () => {
    const rows = matchInfoRows(
      row({
        ...scouted,
        robotType: "Swerve, trench",
        driveCoach: "Pat",
        driveCoachRole: "Student",
        autoClimbTally: { made: 1, tries: 2 },
        endgame: { made: 6, tries: 8, usual: "L2" },
        roles: "Defense 2/6",
        cards: 1,
        breakdowns: 2,
        prescout: { matches: 1, auto: 4, teleop: 12 },
      }),
      [{ key: "driver", label: "Driver skill", average: 4.2, count: 5 }],
    );
    expect(rows.map((r) => r.label)).toEqual([
      "Robot",
      "Drive coach",
      "Auto",
      "Teleop",
      "Auto climb",
      "Endgame",
      "Roles",
      "T-REx",
      "Watch out",
    ]);
    expect(value(rows, "Robot")).toBe("Swerve, trench");
    expect(value(rows, "Drive coach")).toBe("Pat (student)");
    expect(value(rows, "Auto")).toBe("Typical 5.0, max 8.0, prescout 4.0");
    expect(value(rows, "Teleop")).toBe("Typical 15.0, max 24.0, prescout 12.0");
    expect(value(rows, "Auto climb")).toBe("1 of 2");
    expect(value(rows, "Endgame")).toBe("Usually L2, 6 of 8 climbs");
    expect(value(rows, "T-REx")).toBe("Driver skill 4.2 from 5 ratings");
    expect(value(rows, "Watch out")).toBe(
      "a card in 1 match, died or no show in 2 matches",
    );
  });

  it("says what is missing instead of leaving a row blank", () => {
    const rows = matchInfoRows(row({}), [] as TraitRating[]);
    expect(value(rows, "Robot")).toBe("Not recorded in pit");
    expect(value(rows, "Drive coach")).toBe("Not recorded in pit");
    expect(value(rows, "Auto")).toBe("Not scouted yet");
    expect(value(rows, "Auto climb")).toBe("None tried");
    expect(value(rows, "Endgame")).toBe("None tried");
    expect(value(rows, "Roles")).toBe("None recorded");
  });

  it("leaves out T-REx and Watch out when there is nothing to say", () => {
    const labels = matchInfoRows(row({}), []).map((r) => r.label);
    expect(labels).not.toContain("T-REx");
    expect(labels).not.toContain("Watch out");
  });

  it("shows prescout alone for a robot with no event matches", () => {
    const rows = matchInfoRows(
      row({ prescout: { matches: 2, auto: 6, teleop: null } }),
      [],
    );
    expect(value(rows, "Auto")).toBe("Not scouted yet, prescout 6.0");
    expect(value(rows, "Teleop")).toBe("Not scouted yet");
  });
});

describe("glanceLine", () => {
  it("joins auto, teleop, climb and the usual start", () => {
    expect(
      glanceLine(
        row({
          ...scouted,
          endgame: { made: 2, tries: 2, usual: "L2" },
          usualStart: "Depot Trench",
        }),
      ),
    ).toBe("Auto 5.0, teleop 15.0, climb L2 2/2, starts Depot Trench");
  });

  it("says when there is no start data or no scouting", () => {
    expect(glanceLine(row(scouted))).toBe(
      "Auto 5.0, teleop 15.0, climb --, no start data",
    );
    expect(glanceLine(row({}))).toBe("Not scouted yet");
  });
});

describe("summaryLines", () => {
  it("puts the trend before strengths and concerns", () => {
    const cite = { key: "2027test_qm1", label: "Q1" };
    const lines = summaryLines(
      row({
        summary: {
          trend: {
            direction: "improving",
            line: { text: "Improving", matches: [cite] },
          },
          strengths: [{ text: "Climbs", matches: [] }],
          concerns: [{ text: "Died", matches: [] }],
          roles: [],
        },
      }),
    );
    expect(lines.map((l) => l.text)).toEqual(["Improving", "Climbs", "Died"]);
  });

  it("is empty with no reading", () => {
    expect(summaryLines(row({}))).toEqual([]);
  });
});
