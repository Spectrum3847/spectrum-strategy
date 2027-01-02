import type { EventEntry, PitEntry, PrescoutEntry } from "../data/parse";

const select = (
  code: string,
  title: string,
  choices: string[],
  extra = {},
) => ({
  title,
  description: "",
  type: "select",
  required: false,
  code,
  formResetBehavior: "reset",
  defaultValue: choices[0],
  choices: Object.fromEntries(choices.map((c) => [c, c])),
  ...extra,
});

const counter = (code: string, title: string, buttons = [1]) => ({
  title,
  description: "",
  type: "counter",
  required: false,
  code,
  formResetBehavior: "reset",
  defaultValue: 0,
  buttons,
});

const toggle = (code: string, title: string, extra = {}) => ({
  title,
  description: "",
  type: "boolean",
  required: false,
  code,
  formResetBehavior: "reset",
  defaultValue: false,
  ...extra,
});

const text = (code: string, title: string, type = "text", extra = {}) => ({
  title,
  description: "",
  type,
  required: false,
  code,
  formResetBehavior: "reset",
  defaultValue: "",
  ...extra,
});

const rating = (code: string, title: string, max: number, extra = {}) => ({
  title,
  description: "",
  type: "range",
  required: false,
  code,
  formResetBehavior: "reset",
  defaultValue: 0,
  min: 0,
  max,
  step: 1,
  ...extra,
});

const START = ["Left end", "Left of center", "Center", "Right end"];
const HABITAT = ["None", "Failed hang", "Park", "Hang", "High hang"];
const CARDS = ["None", "Yellow", "Red"];

export const mockScoutConfig = {
  title: "SEED SYNERGY",
  page_title: "Scouting",
  delimiter: "\t",
  revision: 1,
  sections: [
    {
      name: "Prematch",
      fields: [
        { ...text("scouter", "Scouter name"), required: true },
        {
          ...text("matchNumber", "Match number", "TBA-match-number"),
          required: true,
          defaultValue: 1,
        },
        select("robot", "Robot driver station", [
          "R1",
          "R2",
          "R3",
          "B1",
          "B2",
          "B3",
        ]),
        { ...text("pTnumber", "Team number", "number"), required: true },
      ],
    },
    {
      name: "Autonomous",
      fields: [
        select("startPos", "Starting position", START),
        counter("autoCanopy", "Seeds into the canopy", [1, 3]),
        counter("autoPot", "Seeds through pots"),
        toggle("autoPark", "Parked in the root zone at 0:00"),
      ],
    },
    {
      name: "Teleop",
      fields: [
        counter("teleCanopy", "Seeds into the canopy", [1, 3, 5]),
        counter("telePot", "Seeds through pots"),
        toggle("playedDefense", "Played defense"),
        rating("defenseRating", "Defense effectiveness", 3, {
          visibleWhenCode: "playedDefense",
          visibleWhenValue: "true",
        }),
      ],
    },
    {
      name: "Endgame",
      fields: [
        select("habitat", "Habitat", HABITAT),
        select("hangSpot", "Hung from", ["Valley", "Peak"], {
          visibleWhenCode: "habitat",
          visibleWhenValue: "Hang",
        }),
      ],
    },
    {
      name: "Postmatch",
      fields: [
        select("card", "Card", CARDS),
        toggle("died", "Died or disconnected"),
        toggle("wasDefended", "Was defended"),
        counter("fouls", "Fouls this robot caused"),
        rating("driver", "Driver skill", 5),
        text("comments", "Comments"),
      ],
    },
  ],
};

export const mockPitConfig = {
  title: "SEED SYNERGY pit",
  page_title: "Robot Inspection",
  delimiter: "\t",
  revision: 1,
  sections: [
    {
      name: "Drivetrain",
      fields: [
        select("drivetrain", "Drivetrain", ["Swerve", "Tank", "Other"]),
        select(
          "swerveModule",
          "Swerve module",
          ["SDS MK4i", "WCP X2i", "Unknown"],
          { visibleWhenCode: "drivetrain", visibleWhenValue: "Swerve" },
        ),
      ],
    },
    {
      name: "Scoring",
      fields: [
        select("launcher", "Canopy launcher", ["Fixed", "Turret", "None"]),
        select("planter", "Can plant", ["Low pots", "High pots", "No"]),
        text("seedCapacity", "Seed capacity"),
        select("habitatMax", "Best habitat", [
          "None",
          "Park",
          "Hang",
          "High hang",
        ]),
        toggle("holdPeak", "Can hold the peak"),
        toggle("autoParks", "Auto ends parked"),
      ],
    },
    { name: "Notes", fields: [text("comments", "Notes", "long-text")] },
  ],
};

export const mockPrescoutConfig = {
  title: "SEED SYNERGY pre-scouting",
  page_title: "Match Film Review",
  delimiter: "\t",
  revision: 1,
  sections: [
    {
      name: "Match",
      fields: [
        text("watchedEvent", "Event watched"),
        select("matchType", "Match type", ["Qual", "Playoff", "Final"]),
        text("matchNumber", "Match number"),
      ],
    },
    {
      name: "Auto",
      fields: [
        counter("autoCanopy", "Seeds into the canopy", [1, 3]),
        counter("autoPot", "Seeds through pots"),
      ],
    },
    {
      name: "Teleop",
      fields: [
        counter("teleCanopy", "Seeds into the canopy", [1, 3, 5]),
        counter("telePot", "Seeds through pots"),
      ],
    },
    {
      name: "Endgame",
      fields: [
        select("habitat", "Habitat", HABITAT),
        text("climbSeconds", "Time to hang", "number", {
          visibleWhenCode: "habitat",
          visibleWhenValue: "Hang",
        }),
      ],
    },
    { name: "Issues and notes", fields: [text("comments", "Comments")] },
  ],
};

export const mockEventKey = "2027mock";
export const mockTeams = [1111, 2222, 3333, 4444, 5555, 6666];
export const mockMatchCount = 6;

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const NAMES = ["Alpha Bots", "Beta", "Gamma", "Delta", "Epsilon", "Zeta"];
const at = "2027-03-01T10:00:00.000Z";

export const mockTbaTeams = mockTeams.map((number, i) => ({
  number,
  nickname: NAMES[i] ?? "",
}));

export function mockTbaMatches() {
  return Array.from({ length: mockMatchCount }, (_, i) => {
    const played = i < mockMatchCount - 2;
    return {
      key: `${mockEventKey}_qm${i + 1}`,
      level: "qm",
      red: mockTeams.slice(0, 3),
      blue: mockTeams.slice(3),
      redScore: played ? 60 + i : null,
      blueScore: played ? 55 + i : null,
      winner: played ? "red" : null,
    };
  });
}

export function mockEntries(): EventEntry[] {
  const out: EventEntry[] = [];
  const next = rng(2027);
  const int = (max: number) => Math.floor(next() * (max + 1));
  for (let m = 1; m <= mockMatchCount - 2; m++) {
    mockTeams.forEach((team, i) => {
      const defense = next() < 0.25;
      const habitat = HABITAT[int(HABITAT.length - 1)] ?? "None";
      out.push({
        id: `e-${m}-${team}`,
        teamNumber: team,
        alliance: i < 3 ? "Red" : "Blue",
        tbaMatchKey: `${mockEventKey}_qm${m}`,
        scoutName: "Scout A",
        updatedAt: at,
        fieldValues: {
          scouter: "ScoutA",
          matchNumber: String(m),
          robot: i < 3 ? `R${i + 1}` : `B${i - 2}`,
          pTnumber: String(team),
          startPos: START[int(START.length - 1)],
          autoCanopy: int(4),
          autoPot: int(2),
          autoPark: next() < 0.5,
          teleCanopy: int(12),
          telePot: int(6),
          playedDefense: defense,
          ...(defense ? { defenseRating: 1 + int(2) } : {}),
          habitat,
          ...(habitat === "Hang" ? { hangSpot: "Valley" } : {}),
          card: "None",
          died: next() < 0.1,
          wasDefended: next() < 0.2,
          fouls: int(2),
          driver: 1 + int(4),
          comments: "",
        },
      });
    });
  }
  return out;
}

const form = (team: number, values: Record<string, unknown>) => ({
  id: `f-${team}`,
  teamNumber: team,
  eventKey: mockEventKey,
  fieldValues: values,
  authorUid: "u1",
  scoutName: "Scout A",
  updatedAt: at,
});

export const mockPit = (): PitEntry[] =>
  mockTeams.map((team, i) => ({
    ...form(team, {
      drivetrain: i % 2 === 0 ? "Swerve" : "Tank",
      ...(i % 2 === 0 ? { swerveModule: "SDS MK4i" } : {}),
      launcher: "Turret",
      planter: "High pots",
      seedCapacity: "8",
      habitatMax: "High hang",
      holdPeak: true,
      autoParks: i < 3,
      comments: "",
    }),
    photoKeys: [],
  }));

export const mockPrescout = (): PrescoutEntry[] =>
  mockTeams.slice(0, 3).map((team) =>
    form(team, {
      watchedEvent: "Mock Regional",
      matchType: "Qual",
      matchNumber: "4",
      autoCanopy: 2,
      autoPot: 1,
      teleCanopy: 6,
      telePot: 3,
      habitat: "Hang",
      climbSeconds: "9",
      comments: "",
    }),
  );
