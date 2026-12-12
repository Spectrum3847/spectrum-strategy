// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bundled from "../../../assets/scout_config_default.json";
import { ready, setRoles } from "../auth/rolesMock";
import { myTeamStore } from "../now/myTeam";
import { parseConfig } from "../scout/config";
import { makeData, run } from "../tracker/tracker.fixture";
import { noVideos, setVideos } from "../video/matchVideosMock";
import { closeVideo, nowPlaying } from "../video/playerStore";
import { emptyBrief } from "./brief";
import { Match } from "./MatchPage";

const config = parseConfig(bundled);

const state = vi.hoisted(() => ({
  entries: [] as unknown[],
  entriesReady: true,
  corrections: [] as unknown[],
  kindCorrections: [] as unknown[],
  pit: [] as unknown[],
  trex: [] as unknown[],
  prescout: [] as unknown[],
  teamNotes: [] as unknown[],
  briefs: [] as unknown[],
  outbox: [] as unknown[],
  epa: { status: "ready", data: null } as Record<string, unknown>,
  forecasts: { status: "ready", data: null } as Record<string, unknown>,
  matches: [] as unknown[],
  official: [] as unknown[],
  scale: null as { k: number; alliances: number } | null,
  officialStatus: "ready",
  tracker: null as unknown,
  autoPlans: [] as unknown[],
  saveAuto: vi.fn((..._args: unknown[]) => Promise.resolve("id")),
  refresh: vi.fn(),
  save: vi.fn((..._args: unknown[]) => Promise.resolve("id")),
  send: vi.fn((..._args: unknown[]) => Promise.resolve(["a1"])),
}));
vi.mock("../announce/send", () => ({
  sendDraft: (...args: unknown[]) => state.send(...args),
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({
    status: "signed-in",
    uid: "u1",
    displayName: "Lead A",
  }),
}));
vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("../scout/ScoutData", () => ({
  useScoutData: () => ({
    config,
    eventKey: "2027test",
    schedule: [
      {
        key: "2027test_qm3",
        compLevel: "qm",
        matchNumber: 3,
        red: [1111, 2222, 3333],
        blue: [4444, 5555, 6666],
        time: 1_803_055_320,
      },
    ],
  }),
}));
vi.mock("../data/entries", () => ({
  useEventEntries: () => ({
    items: state.entries,
    ready: state.entriesReady,
    failed: false,
  }),
}));
vi.mock("../data/useCorrections", () => ({
  useCorrections: () => ({
    items: state.corrections,
    ready: true,
    failed: false,
  }),
  useKindCorrections: (kind: string) => ({
    items: (state.kindCorrections as { kind: string }[]).filter(
      (c) => c.kind === kind,
    ),
    ready: true,
    failed: false,
  }),
}));
vi.mock("../data/useCollections", async () => {
  const pit = await import("../../../assets/pit_scout_config_default.json");
  const prescoutForm = await import(
    "../../../assets/prescout_config_default.json"
  );
  const { parseConfig: parse } = await import("../scout/config");
  return {
    usePitEntries: () => ({ items: state.pit, ready: true, failed: false }),
    usePrescoutEntries: () => ({
      items: state.prescout,
      ready: true,
      failed: false,
    }),
    useTrexReports: () => ({ items: state.trex, ready: true, failed: false }),
    useFormConfig: (kind: string) =>
      parse(kind === "prescout" ? prescoutForm.default : pit.default),
  };
});
vi.mock("../data/useTbaEvent", () => ({
  useTbaEvent: () => ({
    eventKey: "2027test",
    status: "ready",
    fetchedAt: "2027-03-01T12:00:00.000Z",
    teams: [{ number: 1111, nickname: "Alpha Bots" }],
    rankings: [],
    matches: state.matches,
  }),
}));
vi.mock("../data/useTeamNotes", () => ({
  useTeamNotes: () => ({ items: state.teamNotes, ready: true, failed: false }),
}));
vi.mock("./useBriefs", () => ({
  useBriefs: () => ({ items: state.briefs, ready: true, failed: false }),
  saveBrief: (...args: unknown[]) =>
    (state.save as (...a: unknown[]) => Promise<string>)(...args),
}));
vi.mock("../reports/usePostMatchReports", () => ({
  usePostMatchReports: () => ({ items: [], ready: true, failed: false }),
  reportPath: (id: string) => `postMatchReports/${id}`,
  savePostMatchReport: () => Promise.resolve("id"),
}));
vi.mock("../robotreport/useRobotReports", () => ({
  useRobotReports: () => ({ items: [], ready: true, failed: false }),
  reportPath: (id: string) => `robotReports/${id}`,
  saveReport: () => Promise.resolve("id"),
}));
vi.mock("../accuracy/OfficialProvider", () => ({
  useCalibration: () => ({
    official: state.official,
    captures: [],
    scale: state.scale,
    status: state.officialStatus,
    refresh: state.refresh,
  }),
}));
vi.mock("./useOutside", () => ({
  useEpa: () => state.epa,
  useForecasts: () => state.forecasts,
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => state.outbox }));
vi.mock("../tracker/useTracker", () => ({ useTracker: () => state.tracker }));
vi.mock("../tracker/useAutoPlans", () => ({
  useAutoPlans: () => ({ items: state.autoPlans, ready: true, failed: false }),
  autoPlanPath: (id: string) => `matchAutoPlans/${id}`,
  saveAutoPlan: (...args: unknown[]) =>
    (state.saveAuto as (...a: unknown[]) => Promise<string>)(...args),
}));
vi.mock("../trex/useTraits", () =>
  import("../trex/traitsMock").then((m) => m.traitsModule),
);
vi.mock("../video/matchVideos", () =>
  import("../video/matchVideosMock").then((m) => m.matchVideosModule),
);
vi.mock("../board/PlanTab", () => ({
  default: (props: {
    matchKey: string;
    red: number[];
    ours: string | null;
    aside?: ReactNode;
  }) => (
    <>
      <p>
        Board for {props.matchKey}, red {props.red.join(" ")}, we are{" "}
        {props.ours ?? "not playing"}
      </p>
      {props.aside}
    </>
  ),
}));

const qm = (n: number, played: boolean, red = [1111, 2222, 3333]) => ({
  key: `2027test_qm${n}`,
  level: "qm",
  red,
  blue: [4444, 5555, 6666],
  redScore: played ? 40 : null,
  blueScore: played ? 35 : null,
  winner: played ? "red" : null,
});

const entry = (
  id: string,
  team: number,
  key: string,
  values: Record<string, unknown>,
) => ({
  id,
  teamNumber: team,
  alliance: "Red",
  tbaMatchKey: key,
  scoutName: "Scout A",
  updatedAt: "2027-03-01T10:00:00.000Z",
  fieldValues: values,
});

function Where() {
  return <output data-testid="where">{useLocation().search}</output>;
}

function infoValue(team: number, label: string): string | null {
  const robot = screen
    .getAllByRole("link", { name: String(team) })
    .map((l) => l.closest(".coach-robot"))
    .find((r) => r !== null);
  const row = [...(robot?.querySelectorAll("dt") ?? [])].find(
    (dt) => dt.textContent === label,
  );
  return row?.nextElementSibling?.textContent ?? null;
}

function view(path = "/matches/2027test_qm3") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/matches/:key"
          element={
            <>
              <Match />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  myTeamStore.reload();
  setRoles(ready("strategy"));
  state.entries = [];
  state.entriesReady = true;
  state.corrections = [];
  state.kindCorrections = [];
  state.pit = [];
  state.trex = [];
  state.prescout = [];
  state.teamNotes = [];
  state.briefs = [];
  state.outbox = [];
  state.epa = { status: "ready", data: null };
  state.forecasts = { status: "ready", data: null };
  state.matches = [qm(2, true), qm(3, false), qm(4, false)];
  state.official = [];
  state.scale = null;
  state.officialStatus = "ready";
  state.tracker = null;
  state.autoPlans = [];
  state.saveAuto.mockClear();
  state.refresh.mockClear();
  state.save.mockClear();
  state.send.mockReset();
  state.send.mockResolvedValue(["a1"]);
  setVideos(noVideos);
});
afterEach(() => {
  closeVideo();
  cleanup();
});

describe("match tab", () => {
  it("shows the label, the time, both alliances and our team", () => {
    myTeamStore.set(1111);
    view();
    expect(screen.getByRole("heading", { level: 1, name: "Q3" })).toBeTruthy();
    expect(screen.getByText("Upcoming")).toBeTruthy();
    expect(screen.getByText(/^2027test, Scheduled /)).toBeTruthy();
    expect(screen.getByText(/We play/)).toBeTruthy();
    expect(screen.getAllByText("us").length).toBeGreaterThan(0);
    const link = screen.getAllByRole("link", { name: "1111" })[0];
    expect(link?.getAttribute("href")).toBe("/teams/1111");
  });

  it("lists the six robots in a table, red first", () => {
    state.entries = [
      entry("a", 1111, "2027test_qm1", {
        autoFuelScored: 4,
        teleopFuelScored: 10,
        eHigh: "Successful",
      }),
    ];
    view();
    const table = screen.getByRole("table", {
      name: "Scouted stats for the six robots",
    });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(7);
    const first = within(rows[1] as HTMLElement);
    expect(first.getByRole("link", { name: "1111" })).toBeTruthy();
    expect(first.getAllByText("4").length).toBe(2);
    expect(first.getAllByText("10").length).toBe(3);
    expect(first.getByText("L3")).toBeTruthy();
    expect(within(rows[4] as HTMLElement).getByText("4444")).toBeTruthy();
    expect(screen.getByText(/Not scouted yet:/)).toBeTruthy();
  });

  it("reads a corrected value in the robot table", () => {
    state.entries = [
      entry("a", 1111, "2027test_qm1", {
        autoFuelScored: 4,
        teleopFuelScored: 10,
      }),
    ];
    state.corrections = [
      {
        id: "a",
        eventKey: "2027test",
        fields: { teleopFuelScored: 16 },
        note: "",
        authorUid: "u2",
        authorDisplayName: "Lead B",
        updatedMs: 1,
      },
    ];
    view();
    const table = screen.getByRole("table", {
      name: "Scouted stats for the six robots",
    });
    const first = within(within(table).getAllByRole("row")[1] as HTMLElement);
    expect(first.getAllByText("16").length).toBeGreaterThan(0);
    expect(first.queryByText("10")).toBeNull();
  });

  it("shows EPA, scouting and the TBA forecast with their sources", () => {
    state.entries = [
      entry("a", 1111, "2027test_qm1", {
        autoFuelScored: 4,
        teleopFuelScored: 10,
      }),
    ];
    state.epa = { status: "ready", data: { 1111: 20, 2222: 10, 4444: 5 } };
    state.forecasts = {
      status: "ready",
      data: {
        "2027test_qm3": { redScore: 61.2, blueScore: 55.5, redWin: 0.64 },
      },
    };
    view();
    const table = screen.getByRole("table", {
      name: "Predicted score per alliance",
    });
    const epaRow = within(table).getByRole("row", { name: /Statbotics EPA/ });
    expect(within(epaRow).getByText("30.0")).toBeTruthy();
    expect(within(epaRow).getByText("5.0")).toBeTruthy();
    const scouted = within(table).getByRole("row", { name: /From scouting/ });
    expect(within(scouted).getByText("14.0")).toBeTruthy();
    const tbaRow = within(table).getByRole("row", { name: /^Forecast/ });
    expect(within(tbaRow).getByText("61.2")).toBeTruthy();
    expect(within(table).getByText("64%")).toBeTruthy();
    expect(within(table).getByText("36%")).toBeTruthy();
  });

  it("scales the scouted fuel in both prediction tables and says so", () => {
    state.entries = [
      entry("a", 1111, "2027test_qm1", {
        autoFuelScored: 4,
        teleopFuelScored: 10,
      }),
    ];
    state.scale = { k: 1.5, alliances: 30 };
    view();
    const table = screen.getByRole("table", {
      name: "Predicted score per alliance",
    });
    const scouted = within(table).getByRole("row", { name: /From scouting/ });
    expect(within(scouted).getByText("21.0")).toBeTruthy();
    expect(
      screen.getAllByText(/scaled x1\.50 from 30 alliances/).length,
    ).toBeGreaterThan(1);
  });

  it("says why a prediction is missing", () => {
    view();
    expect(
      screen.getByText(/Statbotics has no EPA for this event/),
    ).toBeTruthy();
    expect(
      screen.getByText("No robot in this match has been scouted yet."),
    ).toBeTruthy();
    expect(
      screen.getByText("The Blue Alliance has no forecast for this match yet."),
    ).toBeTruthy();
  });

  it("says when Statbotics could not be reached", () => {
    state.epa = { status: "failed", data: null };
    view();
    expect(screen.getByText(/Statbotics could not be reached/)).toBeTruthy();
  });

  it("shows the result of a played match", () => {
    state.matches = [qm(3, true)];
    state.entries = [
      entry("a", 1111, "2027test_qm3", {
        autoFuelScored: 3,
        teleopFuelScored: 9,
      }),
    ];
    view();
    expect(screen.getByText("Played")).toBeTruthy();
    expect(screen.getByText("Red won")).toBeTruthy();
    expect(screen.getByText("Official 40")).toBeTruthy();
    expect(screen.getByText("Official 35")).toBeTruthy();
    expect(screen.getByText(/Scouted 12.0 from 1 of 3 robots/)).toBeTruthy();
  });

  it("shows no result for an unplayed match", () => {
    view();
    expect(screen.queryByRole("heading", { name: "Result" })).toBeNull();
  });

  it("offers the post match report for a played match only", () => {
    state.matches = [qm(3, true)];
    view();
    expect(
      screen.getByRole("heading", { name: "Post match report" }),
    ).toBeTruthy();
    cleanup();
    state.matches = [qm(3, false)];
    view();
    expect(
      screen.queryByRole("heading", { name: "Post match report" }),
    ).toBeNull();
  });

  it("puts the robot report of our played match above a folded drive coach view", () => {
    myTeamStore.set(1111);
    state.matches = [qm(3, true)];
    view();
    const report = screen.getByRole("heading", { name: "Robot report" });
    const coach = screen.getByText("Drive coach's view, optional");
    expect(
      report.compareDocumentPosition(coach) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(coach.closest("details")?.open).toBe(false);
    cleanup();
    myTeamStore.set(9999);
    view();
    expect(screen.queryByRole("heading", { name: "Robot report" })).toBeNull();
  });

  it("shows the latest scout comment per robot", () => {
    state.entries = [
      entry("a", 1111, "2027test_qm1", { comments: "Fast intake" }),
    ];
    view();
    const section = screen
      .getByRole("heading", { name: "Latest scout comments" })
      .closest("section") as HTMLElement;
    expect(within(section).getByText("Fast intake")).toBeTruthy();
    expect(within(section).getByText("Scout A, Q1")).toBeTruthy();
  });

  it("steps to the previous and next match and keeps the open tab", () => {
    view("/matches/2027test_qm3?tab=brief");
    expect(
      screen.getByRole("link", { name: "Previous: Q2" }).getAttribute("href"),
    ).toBe("/matches/2027test_qm2?tab=brief");
    expect(
      screen.getByRole("link", { name: "Next: Q4" }).getAttribute("href"),
    ).toBe("/matches/2027test_qm4?tab=brief");
  });

  it("has no previous match at the start of the schedule", () => {
    state.matches = [qm(3, false)];
    view();
    expect(screen.queryByRole("link", { name: /^Previous/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Next/ })).toBeNull();
  });

  it("says when the match is not on the schedule", () => {
    view("/matches/2027test_qm99");
    expect(
      screen.getByText("2027test_qm99 is not on the schedule for 2027test."),
    ).toBeTruthy();
  });
});

describe("start position clash", () => {
  const starts = (team: number, spot: string) =>
    [1, 2].map((n) =>
      entry(`${team}-${n}`, team, `2027test_qm${n}`, { starting: spot }),
    );

  it("warns when alliance mates usually start on the same spot", () => {
    state.entries = [
      ...starts(1111, "Center Hub"),
      ...starts(2222, "Center Hub"),
      ...starts(4444, "Depot Bump"),
    ];
    view();
    expect(
      screen.getByText(
        "1111 and 2222 both usually start Center Hub (2/2, 2/2)",
      ),
    ).toBeTruthy();
  });

  it("says nothing without a clash", () => {
    state.entries = [
      ...starts(1111, "Center Hub"),
      ...starts(2222, "Depot Bump"),
    ];
    view();
    expect(screen.queryByText("Start position clash")).toBeNull();
  });

  it("reads our alliance only when we play", () => {
    state.entries = [
      ...starts(4444, "Center Hub"),
      ...starts(5555, "Center Hub"),
    ];
    myTeamStore.set(1111);
    view();
    expect(screen.queryByText("Start position clash")).toBeNull();
    cleanup();
    myTeamStore.set(4444);
    view();
    expect(screen.getByText("Start position clash")).toBeTruthy();
  });
});

describe("what if", () => {
  const scouted = (team: number, auto: number, teleop: number) =>
    [0, 1, 2].map((n) =>
      entry(`${team}-${n}`, team, `2027test_qm${n + 1}`, {
        autoFuelScored: auto + n,
        teleopFuelScored: teleop + n * 2,
      }),
    );

  it("starts from this match's six teams and moves when one changes", () => {
    state.entries = [
      ...scouted(1111, 10, 40),
      ...scouted(4444, 2, 5),
      ...scouted(7777, 20, 80),
    ];
    view();
    const section = within(screen.getByRole("region", { name: "What if" }));
    expect(
      (section.getByLabelText("Red team 1") as HTMLInputElement).value,
    ).toBe("1111");
    const before = section.getAllByRole("row").length;
    fireEvent.change(section.getByLabelText("Red team 1"), {
      target: { value: "7777" },
    });
    expect(
      section.getByRole("button", { name: "Reset to this match" }),
    ).toBeTruthy();
    expect(section.getAllByRole("row").length).toBeGreaterThan(before - 1);
    expect(section.getByRole("link", { name: "7777" })).toBeTruthy();
    fireEvent.click(
      section.getByRole("button", { name: "Reset to this match" }),
    );
    expect(
      (section.getByLabelText("Red team 1") as HTMLInputElement).value,
    ).toBe("1111");
  });

  it("scales the From scouting row like the other rows", () => {
    state.entries = [
      ...scouted(1111, 10, 40),
      ...scouted(4444, 2, 5),
      ...scouted(7777, 20, 80),
    ];
    const total = () => {
      const section = within(screen.getByRole("region", { name: "What if" }));
      const row = section.getByRole("row", { name: /From scouting/ });
      return Number(within(row).getAllByRole("cell")[0]?.textContent);
    };
    view();
    const plain = total();
    cleanup();
    state.scale = { k: 1.5, alliances: 30 };
    view();
    expect(total()).toBeCloseTo(plain * 1.5, 1);
    const section = within(screen.getByRole("region", { name: "What if" }));
    expect(section.getByText(/scaled x1\.50 from 30 alliances/)).toBeTruthy();
  });

  it("asks for all six boxes and names teams short of entries", () => {
    view();
    const section = within(screen.getByRole("region", { name: "What if" }));
    expect(section.getByText(/Not enough scouted data/)).toBeTruthy();
    fireEvent.change(section.getByLabelText("Blue team 3"), {
      target: { value: "" },
    });
    expect(
      section.getByText(
        "Enter a team number in all six boxes to see a prediction.",
      ),
    ).toBeTruthy();
  });
});

describe("brief tab", () => {
  const written = {
    ...emptyBrief("2027test", "qm3"),
    robotPlans: { 1111: "Defend the ramp" },
    robotRoles: {
      1111: { auto: "Old auto text", start: "Left", teleop: "Defend" },
    },
    ready: true,
    authorDisplayName: "Lead B",
    updatedMs: 5,
  };
  const scouted = (team: number, n: number, values: Record<string, unknown>) =>
    Array.from({ length: n }, (_, i) =>
      entry(`${team}-${i}`, team, `2027test_qm${i + 1}`, values),
    );

  it("asks for our team number on a match we do not play", () => {
    myTeamStore.set(9999);
    view("/matches/2027test_qm3?tab=brief");
    expect(
      screen.getByText(/Briefs cover the matches our team plays/),
    ).toBeTruthy();
  });

  it("reads job, start and climb for all six robots with the Ready flag", () => {
    myTeamStore.set(1111);
    state.briefs = [written];
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.getAllByLabelText("Plan")).toHaveLength(6);
    expect(screen.getAllByText(/^Start: /)).toHaveLength(6);
    expect(screen.getAllByText(/^Climb: /)).toHaveLength(6);
    expect(screen.getByText("Written by Lead B")).toBeTruthy();
    const coach = screen
      .getByRole("heading", { name: "Match brief" })
      .closest("section") as HTMLElement;
    expect(within(coach).getByText("Ready")).toBeTruthy();
  });

  it("marks what the data recommends and shows the lead's change", () => {
    myTeamStore.set(1111);
    state.entries = scouted(1111, 3, { teleopFuelScored: 30 });
    state.briefs = [written];
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.getByText("Job: Defend")).toBeTruthy();
    expect(screen.getAllByText("Job: Flex")).toHaveLength(5);
    expect(screen.getAllByText("(recommended)").length).toBeGreaterThan(10);
  });

  it("says what the lead chose and what the data says for the climb", () => {
    myTeamStore.set(1111);
    state.entries = scouted(1111, 3, { teleopFuelScored: 30 });
    state.briefs = [{ ...written, robotRoles: { 1111: { endgame: "L2" } } }];
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.getByText("Climb: L2")).toBeTruthy();
    expect(
      screen.getByText(
        "Climb? You chose L2. Data says No climb: never tried to climb in 3 scouted matches",
      ),
    ).toBeTruthy();
  });

  it("does not show text typed in an earlier brief", () => {
    myTeamStore.set(1111);
    state.briefs = [written];
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.queryByText(/Defend the ramp/)).toBeNull();
    expect(screen.queryByText(/Old auto text/)).toBeNull();
    expect(screen.queryByText(/Start: Left/)).toBeNull();
    expect(screen.queryByText(/^Notes:/)).toBeNull();
  });

  it("adds a Roles row from what scouts marked", () => {
    myTeamStore.set(1111);
    state.entries = [
      ...scouted(1111, 2, { teleopFuelScored: 10, tRdefense: true }),
      entry("x", 1111, "2027test_qm9", {
        teleopFuelScored: 10,
        tRdefense: false,
      }),
    ];
    view("/matches/2027test_qm3?tab=brief");
    expect(infoValue(1111, "Roles")).toBe("Defense 2/3");
  });

  it("ends each robot with a scout summary and every comment word for word", () => {
    myTeamStore.set(1111);
    state.entries = [
      entry("a", 1111, "2027test_qm1", {
        teleopFuelScored: 10,
        comments: "Fast intake",
      }),
      entry("b", 1111, "2027test_qm2", {
        teleopFuelScored: 10,
        comments: "Died late",
      }),
    ];
    state.teamNotes = [
      {
        id: "2027test_1111",
        eventKey: "2027test",
        teamNumber: 1111,
        text: "Ask about their auto",
        authorDisplayName: "Lead A",
        updatedMs: Date.parse("2027-03-01T12:00:00Z"),
      },
    ];
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.getAllByText("What scouts said")).toHaveLength(6);
    const none = screen.getAllByRole("button", {
      name: "All scout comments (0)",
    });
    expect(none).toHaveLength(5);
    expect((none[0] as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "All scout comments (3)" }),
    );
    const sheet = screen.getByRole("dialog", {
      name: "1111: all scout comments",
    });
    expect(within(sheet).getByText("Fast intake")).toBeTruthy();
    expect(within(sheet).getByText("Died late")).toBeTruthy();
    expect(within(sheet).getByText("Ask about their auto")).toBeTruthy();
    fireEvent.keyDown(sheet, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows each robot's average T-REx ratings for this event", () => {
    myTeamStore.set(1111);
    const rated = (
      id: string,
      trait: string,
      rating: number,
      eventKey = "",
    ) => ({
      id,
      trait,
      teamNumber: 1111,
      eventKey,
      report: "Text",
      rating,
      matchNumber: 0,
      scoutName: "Scout A",
      updatedAt: "2027-03-01T10:00:00.000Z",
    });
    state.trex = [
      rated("a", "defense", 5),
      rated("b", "defense", 4, "2027test"),
      rated("c", "defense", 1, "2026old"),
    ];
    view("/matches/2027test_qm3?tab=brief");
    expect(infoValue(1111, "T-REx")).toBe("Defense 4.5 from 2 ratings");
  });

  it("shows no T-REx row when no report is rated", () => {
    myTeamStore.set(1111);
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.queryByText("T-REx")).toBeNull();
  });

  it("shows a draft notice until the brief is ready", () => {
    myTeamStore.set(1111);
    view("/matches/2027test_qm3?tab=brief");
    expect(
      screen.getByText("Draft: the strategy lead has not marked this ready."),
    ).toBeTruthy();
  });

  it("lets a lead mark the brief ready", async () => {
    myTeamStore.set(1111);
    view("/matches/2027test_qm3?tab=brief");
    fireEvent.click(screen.getByRole("button", { name: "Mark ready" }));
    await waitFor(() => expect(state.save).toHaveBeenCalledTimes(1));
    const [prev, edit, author, label] = state.save.mock.calls[0] as unknown[];
    expect((prev as { id: string }).id).toBe("2027test_qm3");
    expect(edit).toEqual({ ready: true });
    expect(author).toEqual({ uid: "u1", displayName: "Scout A" });
    expect(label).toBe("Brief for Q3");
  });

  it("tells mentors only when the brief is marked ready", async () => {
    myTeamStore.set(1111);
    view("/matches/2027test_qm3?tab=brief");
    fireEvent.click(screen.getByRole("button", { name: "Mark ready" }));
    await waitFor(() => expect(state.send).toHaveBeenCalledTimes(1));
    const [draft, context] = state.send.mock.calls[0] as [
      Record<string, unknown>,
      Record<string, unknown>,
    ];
    expect(draft).toMatchObject({
      kind: "brief",
      title: "Brief for Q3 is ready",
      roles: ["mentor"],
      audiences: [],
      general:
        "Q3: we are Red with 2222 and 3333 against 4444, 5555, 6666. Open the match, then Brief.",
    });
    expect(context).toMatchObject({
      eventKey: "2027test",
      sender: { uid: "u1", displayName: "Scout A" },
    });
    expect(
      await screen.findByText("Mentors will see that this brief is ready."),
    ).toBeTruthy();
  });

  it("sends nothing when a ready brief goes back to draft", async () => {
    myTeamStore.set(1111);
    state.briefs = [{ ...emptyBrief("2027test", "qm3"), ready: true }];
    view("/matches/2027test_qm3?tab=brief");
    fireEvent.click(screen.getByRole("button", { name: "Mark as draft" }));
    await waitFor(() => expect(state.save).toHaveBeenCalledTimes(1));
    expect(state.save.mock.calls[0]?.[1]).toEqual({ ready: false });
    expect(state.send).not.toHaveBeenCalled();
  });

  it("sends nothing for an edit that is not marking ready", async () => {
    myTeamStore.set(1111);
    view("/matches/2027test_qm3?tab=brief");
    fireEvent.click(
      screen.getAllByRole("button", { name: /^Defend/ })[0] as HTMLElement,
    );
    await waitFor(() => expect(state.save).toHaveBeenCalledTimes(1));
    expect(state.send).not.toHaveBeenCalled();
  });

  it("keeps the brief saved and says so when the mentor notice fails", async () => {
    myTeamStore.set(1111);
    state.send.mockRejectedValue(new Error("no"));
    view("/matches/2027test_qm3?tab=brief");
    fireEvent.click(screen.getByRole("button", { name: "Mark ready" }));
    expect(
      await screen.findByText(
        "The brief is saved, but the notice to mentors was not.",
      ),
    ).toBeTruthy();
    expect(state.save).toHaveBeenCalledTimes(1);
  });

  it("offers job, start and climb for the six robots, recommended first", () => {
    myTeamStore.set(1111);
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(
      screen.getAllByRole("group", { name: "Job this match" }),
    ).toHaveLength(6);
    expect(screen.getAllByLabelText("Start spot")).toHaveLength(6);
    expect(screen.getAllByLabelText("Climb this match")).toHaveLength(6);
    const flex = screen.getAllByRole("button", {
      name: "Flex (recommended)",
    });
    expect(flex).toHaveLength(6);
    expect(flex[0]?.getAttribute("aria-pressed")).toBe("true");
    const starts = screen.getAllByLabelText(
      "Start spot",
    )[0] as HTMLSelectElement;
    expect(
      [...starts.options].some((o) => o.text.endsWith("(recommended)")),
    ).toBe(true);
  });

  it("holds the choices until every scout entry has loaded", () => {
    state.entriesReady = false;
    myTeamStore.set(1111);
    view("/matches/2027test_qm3?tab=brief");
    const plan = screen.getByRole("group", { name: /^1111/ });
    const controls = [
      ...within(plan).getAllByRole("button"),
      ...within(plan).getAllByRole("combobox"),
    ];
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      expect((control as HTMLButtonElement).disabled).toBe(true);
    }
    expect(screen.getByText(/^Loading scout entries/)).toBeTruthy();
  });

  it("saves a changed job and keeps the other answers", async () => {
    myTeamStore.set(1111);
    state.briefs = [
      {
        ...written,
        robotRoles: { 1111: { auto: "Old auto text", start: "Left" } },
      },
    ];
    view("/matches/2027test_qm3?tab=brief");
    const group = screen.getAllByRole("group", { name: "Job this match" })[0];
    fireEvent.click(
      within(group as HTMLElement).getByRole("button", { name: "Defend" }),
    );
    await waitFor(() => expect(state.save).toHaveBeenCalledTimes(1));
    const edit = state.save.mock.calls[0]?.[1] as {
      robotPlans?: unknown;
      robotRoles: Record<number, Record<string, string>>;
    };
    expect(edit.robotPlans).toBeUndefined();
    expect(edit.robotRoles[1111]).toEqual({
      auto: "Old auto text",
      start: "Left",
      teleop: "Defend",
    });
  });

  it("saves a changed start spot and climb", async () => {
    myTeamStore.set(1111);
    view("/matches/2027test_qm3?tab=brief");
    fireEvent.change(screen.getAllByLabelText("Start spot")[0] as HTMLElement, {
      target: { value: "Center Hub" },
    });
    await waitFor(() => expect(state.save).toHaveBeenCalledTimes(1));
    const edit = state.save.mock.calls[0]?.[1] as {
      robotRoles: Record<number, Record<string, string>>;
    };
    expect(edit.robotRoles[1111]).toEqual({ start: "Center Hub" });
    fireEvent.change(
      screen.getAllByLabelText("Climb this match")[1] as HTMLElement,
      { target: { value: "L1" } },
    );
    await waitFor(() => expect(state.save).toHaveBeenCalledTimes(2));
    const second = state.save.mock.calls[1]?.[1] as {
      robotRoles: Record<number, Record<string, string>>;
    };
    expect(second.robotRoles[2222]).toEqual({ endgame: "L1" });
  });

  it("says what changed and clears the override on the recommended choice", async () => {
    myTeamStore.set(1111);
    state.briefs = [{ ...written, robotRoles: { 1111: { teleop: "Defend" } } }];
    view("/matches/2027test_qm3?tab=brief");
    expect(
      screen.getByText("Changed by you, recommended: Flex (not scouted yet)"),
    ).toBeTruthy();
    const group = screen.getAllByRole("group", { name: "Job this match" })[0];
    fireEvent.click(
      within(group as HTMLElement).getByRole("button", {
        name: "Flex (recommended)",
      }),
    );
    await waitFor(() => expect(state.save).toHaveBeenCalledTimes(1));
    const edit = state.save.mock.calls[0]?.[1] as {
      robotRoles: Record<number, Record<string, string>>;
    };
    expect(edit.robotRoles[1111]).toEqual({});
  });

  it("shows the delivery state of the last save", () => {
    myTeamStore.set(1111);
    state.outbox = [
      {
        id: "i1",
        path: "matchBriefs/2027test_qm3",
        status: "in-database",
      },
    ];
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.getByText("In the database")).toBeTruthy();
  });

  it("is read only for a role that cannot edit", () => {
    myTeamStore.set(1111);
    setRoles(ready("scouter"));
    state.briefs = [written];
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.queryByRole("button", { name: "Mark as draft" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Job this match" })).toBeNull();
    expect(screen.getByText("Job: Defend")).toBeTruthy();
  });
});

describe("brief tab: match info", () => {
  const pitFor = (team: number, values: Record<string, unknown>) => ({
    id: `pit${team}`,
    teamNumber: team,
    eventKey: "2027test",
    fieldValues: values,
    scoutName: "Scout B",
    updatedAt: "2027-03-01T09:00:00.000Z",
    authorUid: "uid-b",
    photoKeys: [],
  });

  it("gives all six robots the same labeled rows", () => {
    myTeamStore.set(1111);
    view("/matches/2027test_qm3?tab=brief");
    for (const label of [
      "Robot",
      "Drive coach",
      "Auto",
      "Teleop",
      "Auto climb",
      "Endgame",
      "Roles",
    ]) {
      expect(
        screen.getAllByText(label, { selector: "dt" }),
        label,
      ).toHaveLength(6);
    }
  });

  it("reads robot type, drive coach, climbs and watch outs from the data", () => {
    myTeamStore.set(1111);
    state.pit = [
      pitFor(1111, {
        drivetrainType: "swerve",
        driveCoachName: "Pat",
        driveCoachRole: "student",
      }),
    ];
    state.entries = [
      entry("a", 1111, "2027test_qm1", {
        autoFuelScored: 4,
        teleopFuelScored: 12,
        auLow: "Successful",
        eHigh: "Successful",
        ryCard: "Yellow",
      }),
      entry("b", 1111, "2027test_qm2", {
        autoFuelScored: 6,
        teleopFuelScored: 20,
        auLow: "Failed",
        eHigh: "Failed",
        dieCard: true,
      }),
    ];
    view("/matches/2027test_qm3?tab=brief");
    expect(infoValue(1111, "Robot")).toBe("Swerve");
    expect(infoValue(1111, "Drive coach")).toBe("Pat (student)");
    expect(infoValue(1111, "Auto climb")).toBe("1 of 2");
    expect(infoValue(1111, "Endgame")).toBe("Usually L3, 1 of 2 climbs");
    expect(infoValue(1111, "Watch out")).toBe(
      "a card in 1 match, died or no show in 1 match",
    );
    expect(infoValue(2222, "Watch out")).toBeNull();
    expect(infoValue(2222, "Robot")).toBe("Not recorded in pit");
  });

  it("puts prescout beside the event numbers", () => {
    myTeamStore.set(1111);
    state.entries = [
      entry("a", 1111, "2027test_qm1", {
        autoFuelScored: 4,
        teleopFuelScored: 12,
      }),
    ];
    state.prescout = [
      {
        id: "p1",
        teamNumber: 1111,
        eventKey: "",
        fieldValues: { autoFuelScored: 8, teleopFuelScored: 30 },
        scoutName: "Scout C",
        updatedAt: "2027-02-01T10:00:00.000Z",
        authorUid: "uid-c",
      },
    ];
    view("/matches/2027test_qm3?tab=brief");
    expect(infoValue(1111, "Auto")).toBe("Typical 4.0, max 4.0, prescout 8.0");
    expect(infoValue(1111, "Teleop")).toBe(
      "Typical 12.0, max 12.0, prescout 30.0",
    );
  });

  it("names the opponent with the most expected points as the threat", () => {
    myTeamStore.set(1111);
    state.epa = { status: "ready", data: { 4444: 30, 5555: 12, 2222: 99 } };
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.getByText(/4444, EPA 30/)).toBeTruthy();
    expect(screen.getAllByText("Biggest threat:")).toHaveLength(1);
  });

  it("shows the strategist's note on the robot", () => {
    myTeamStore.set(1111);
    state.teamNotes = [
      {
        id: "2027test_5555",
        eventKey: "2027test",
        teamNumber: 5555,
        text: "Defends the neutral zone",
        authorDisplayName: "Lead A",
        updatedMs: Date.parse("2027-03-01T12:00:00Z"),
      },
    ];
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.getByText(/Defends the neutral zone/)).toBeTruthy();
  });

  it("says which match it is and prints", () => {
    myTeamStore.set(1111);
    const print = vi.fn();
    vi.stubGlobal("print", print);
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.getByText(/^Q3\. We are/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Print" }));
    expect(print).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});

describe("plan tab: data beside the board", () => {
  const scouted = (team: number, values: Record<string, unknown>) =>
    [1, 2].map((n) =>
      entry(`${team}-${n}`, team, `2027test_qm${n}`, {
        starting: "Depot Trench",
        ...values,
      }),
    );

  it("opens on all six robots with a chip for each", async () => {
    myTeamStore.set(1111);
    state.entries = scouted(1111, {
      autoFuelScored: 5,
      teleopFuelScored: 15,
      eHigh: "Successful",
    });
    state.epa = { status: "ready", data: { 1111: 31.5 } };
    view("/matches/2027test_qm3?tab=plan");
    const panel = within(
      await screen.findByRole("region", { name: "Robot data" }),
    );
    expect(
      panel
        .getAllByRole("button", { pressed: false })
        .map((b) => b.textContent),
    ).toEqual(["R1111", "R2222", "R3333", "B4444", "B5555", "B6666"]);
    expect(
      panel.getByRole("button", { name: "All six", pressed: true }),
    ).toBeTruthy();
    expect(panel.getByText("31.5")).toBeTruthy();
    expect(
      panel.getByText(
        "Auto 5.0, teleop 15.0, climb L3 2/2, starts Depot Trench",
      ),
    ).toBeTruthy();
    expect(panel.getAllByText("Not scouted yet")).toHaveLength(5);
  });

  it("shows one robot's reading, latest comment and stats", async () => {
    myTeamStore.set(1111);
    state.entries = scouted(1111, {
      teleopFuelScored: 15,
      eHigh: "Successful",
      comments: "Fast intake",
    });
    view("/matches/2027test_qm3?tab=plan");
    const panel = within(
      await screen.findByRole("region", { name: "Robot data" }),
    );
    fireEvent.click(panel.getByRole("button", { name: "1111, Red" }));
    expect(
      panel.getByRole("button", { name: "1111, Red", pressed: true }),
    ).toBeTruthy();
    expect(panel.getByText("What scouts said")).toBeTruthy();
    expect(panel.getByText("Fast intake")).toBeTruthy();
    expect(
      panel.getByRole("table", { name: "Scouted stats for one robot" }),
    ).toBeTruthy();
    fireEvent.click(panel.getByRole("button", { name: "All six" }));
    expect(panel.queryByText("Latest comment")).toBeNull();
  });

  it("collapses and opens again", async () => {
    view("/matches/2027test_qm3?tab=plan");
    const panel = within(
      await screen.findByRole("region", { name: "Robot data" }),
    );
    const toggle = panel.getByRole("button", { name: "Hide data" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    const show = panel.getByRole("button", { name: "Show data" });
    expect(show.getAttribute("aria-expanded")).toBe("false");
    expect(
      document.getElementById(show.getAttribute("aria-controls") ?? "")?.hidden,
    ).toBe(true);
    fireEvent.click(show);
    expect(panel.getByRole("button", { name: "Hide data" })).toBeTruthy();
  });

  it("is not on the Match tab", () => {
    view("/matches/2027test_qm3");
    expect(screen.queryByRole("region", { name: "Robot data" })).toBeNull();
  });
});

describe("plan tab", () => {
  it("sits between Match and Brief and opens the board for this match", async () => {
    myTeamStore.set(1111);
    view("/matches/2027test_qm3?tab=plan");
    expect(
      await screen.findByText(
        "Board for 2027test_qm3, red 1111 2222 3333, we are red",
      ),
    ).toBeTruthy();
    const tabs = within(
      screen.getByRole("navigation", { name: "Match sections" }),
    ).getAllByRole("link");
    expect(tabs.map((t) => t.textContent)).toEqual(["Match", "Plan", "Brief"]);
    expect(tabs[1]?.getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("table", { name: /Scouted stats/ })).toBeNull();
  });

  it("stays on the Plan tab when stepping to another match", () => {
    view("/matches/2027test_qm3?tab=plan");
    expect(
      screen.getByRole("link", { name: "Previous: Q2" }).getAttribute("href"),
    ).toBe("/matches/2027test_qm2?tab=plan");
  });

  it("is for leads only", () => {
    setRoles(ready("scouter"));
    view("/matches/2027test_qm3?tab=plan");
    expect(
      screen.getByText("The strategy board is for strategy leads."),
    ).toBeTruthy();
    expect(screen.queryByText(/^Board for/)).toBeNull();
  });
});

const depot = (m: string) => run(m, "depot", "Depot Trench", [2, 7], [8, 7]);
const outpost = (m: string) =>
  run(m, "outpost", "Outpost Trench", [2, 1], [8, 1]);
const trackerData = () =>
  makeData({
    1111: [{ name: "A", runs: [depot("qm1"), depot("qm2")] }],
    2222: [
      { name: "A", runs: [depot("qm1"), depot("qm2")] },
      { name: "B", runs: [outpost("qm3"), outpost("qm4")] },
    ],
  });
const clash = {
  id: "2027test_qm3",
  eventKey: "2027test",
  matchId: "qm3",
  picks: { 2222: { routine: "A", side: "depot" } },
};

describe("auto check", () => {
  it("says on our upcoming match whether our autos may cross, from the saved choices", () => {
    myTeamStore.set(1111);
    state.tracker = trackerData();
    view();
    expect(screen.getByText("Auto check.")).toBeTruthy();
    cleanup();
    state.autoPlans = [clash];
    view();
    expect(
      screen.getByText(/1111 and 2222 both start in Depot Trench/),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Open the auto preview" })
        .getAttribute("href"),
    ).toBe("/matches/2027test_qm3?tab=plan");
  });

  it("is not shown without tracker data, when we are not playing or once the match is played", () => {
    myTeamStore.set(1111);
    view();
    expect(screen.queryByText("Auto check.")).toBeNull();
    cleanup();
    state.tracker = trackerData();
    myTeamStore.set(9999);
    view();
    expect(screen.queryByText("Auto check.")).toBeNull();
    cleanup();
    myTeamStore.set(1111);
    view("/matches/2027test_qm2");
    expect(screen.queryByText("Auto check.")).toBeNull();
  });

  it("gives a mentor the line without a link to the lead-only preview", () => {
    myTeamStore.set(1111);
    setRoles(ready("mentor"));
    state.tracker = trackerData();
    state.autoPlans = [clash];
    view("/matches/2027test_qm3?tab=match");
    expect(screen.getByText("Auto check.")).toBeTruthy();
    expect(
      screen.queryByRole("link", { name: "Open the auto preview" }),
    ).toBeNull();
  });
});

describe("auto preview", () => {
  it("sits under the board on the Plan tab and saves a choice for this match", async () => {
    myTeamStore.set(1111);
    state.tracker = trackerData();
    view("/matches/2027test_qm3?tab=plan");
    expect(
      await screen.findByRole("heading", { name: "Auto preview" }),
    ).toBeTruthy();
    fireEvent.change(screen.getByLabelText("2222 routine"), {
      target: { value: "B" },
    });
    expect(state.saveAuto).toHaveBeenCalledTimes(1);
    const [plan, picks, author, label] = state.saveAuto.mock.calls[0] as [
      { id: string },
      unknown,
      { uid: string },
      string,
    ];
    expect(plan.id).toBe("2027test_qm3");
    expect(picks).toEqual({ 2222: { routine: "B", side: "outpost" } });
    expect(author.uid).toBe("u1");
    expect(label).toBe("Auto choices for Q3");
  });

  it("shows the choices already saved", async () => {
    myTeamStore.set(1111);
    state.tracker = trackerData();
    state.autoPlans = [clash];
    view("/matches/2027test_qm3?tab=plan");
    await screen.findByRole("heading", { name: "Auto preview" });
    expect(
      (screen.getByLabelText("2222 routine") as HTMLSelectElement).value,
    ).toBe("A");
    expect(
      screen.getByRole("button", { name: "Back to the defaults" }),
    ).toBeTruthy();
  });

  it("is not on the Plan tab for an event with no tracker file", async () => {
    view("/matches/2027test_qm3?tab=plan");
    await screen.findByText(/^Board for/);
    expect(screen.queryByRole("heading", { name: "Auto preview" })).toBeNull();
  });

  it("is not on the Match tab", () => {
    state.tracker = trackerData();
    view();
    expect(screen.queryByRole("heading", { name: "Auto preview" })).toBeNull();
  });
});

describe("a mentor", () => {
  const written = {
    ...emptyBrief("2027test", "qm3"),
    robotRoles: { 1111: { teleop: "Defend" } },
    ready: true,
    authorDisplayName: "Lead B",
    updatedMs: 5,
  };

  it("reads the brief in the coach view and sees no edit control", () => {
    myTeamStore.set(1111);
    setRoles(ready("mentor"));
    state.briefs = [written];
    view("/matches/2027test_qm3?tab=brief");
    expect(screen.getByText("Job: Defend")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Match brief" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mark as draft" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Job this match" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("has no Plan tab and no board", () => {
    setRoles(ready("mentor"));
    view("/matches/2027test_qm3?tab=plan");
    const tabs = within(
      screen.getByRole("navigation", { name: "Match sections" }),
    ).getAllByRole("link");
    expect(tabs.map((t) => t.textContent)).toEqual(["Match", "Brief"]);
    expect(
      screen.getByText("The strategy board is for strategy leads."),
    ).toBeTruthy();
    expect(screen.queryByText(/^Board for/)).toBeNull();
  });

  it("opens on the brief", () => {
    myTeamStore.set(1111);
    setRoles(ready("mentor"));
    state.briefs = [written];
    view("/matches/2027test_qm3");
    expect(screen.getByRole("heading", { name: "Match brief" })).toBeTruthy();
  });

  it("reads the match tab of a played match with no report form", () => {
    setRoles(ready("mentor"));
    view("/matches/2027test_qm2?tab=match");
    expect(screen.getByRole("table", { name: /Scouted stats/ })).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Post match report" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save report" })).toBeNull();
    const whatIf = screen.getByRole("region", { name: "What if" });
    for (const box of screen.getAllByRole("textbox")) {
      if (whatIf.contains(box)) continue;
      expect((box as HTMLTextAreaElement).readOnly).toBe(true);
    }
  });
});

describe("why this prediction and why this result", () => {
  const red = [1111, 2222, 3333];
  const blue = [4444, 5555, 6666];
  const earlier = [
    ...red.flatMap((t) =>
      [1, 2, 3].map((n) =>
        entry(`${t}-${n}`, t, `2027test_qm${n}`, {
          autoFuelScored: 3 + n,
          teleopFuelScored: 9 + n,
        }),
      ),
    ),
    ...blue.flatMap((t) =>
      [1, 2, 3].map((n) =>
        entry(`${t}-${n}`, t, `2027test_qm${n}`, {
          autoFuelScored: 1 + n,
          teleopFuelScored: 3 + n,
        }),
      ),
    ),
  ];
  const playedQm4 = [
    entry("a", 1111, "2027test_qm4", {
      autoFuelScored: 6,
      teleopFuelScored: 14,
      comments: "Jammed twice",
    }),
    entry("b", 2222, "2027test_qm4", {
      autoFuelScored: 5,
      teleopFuelScored: 11,
    }),
    entry("c", 3333, "2027test_qm4", {
      autoFuelScored: 4,
      teleopFuelScored: 10,
    }),
  ];
  const at = (key: string) => `/matches/2027test_${key}`;

  it("explains an upcoming match from all the scouting", () => {
    state.matches = [qm(4, false)];
    state.entries = earlier;
    view(at("qm4"));
    const section = screen
      .getByRole("heading", { name: "Why this prediction" })
      .closest("section") as HTMLElement;
    expect(
      within(section).getByText(/^Scouting expects Red to score 48 fuel/),
    ).toBeTruthy();
    expect(
      within(section).getByText("Made from all scouting so far."),
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Why this result" }),
    ).toBeNull();
  });

  it("predicts a played match from earlier matches, not its own scouting", () => {
    state.matches = [qm(4, true)];
    state.entries = [
      ...earlier,
      entry("late", 1111, "2027test_qm4", {
        autoFuelScored: 90,
        teleopFuelScored: 900,
      }),
    ];
    view(at("qm4"));
    const table = screen.getByRole("table", {
      name: "Predicted score per alliance",
    });
    const scouted = within(table).getByRole("row", { name: /From scouting/ });
    expect(within(scouted).getByText("48.0")).toBeTruthy();
    expect(within(scouted).getByText("24.0")).toBeTruthy();
    expect(within(scouted).queryByText(/^[1-9]\d\d/)).toBeNull();
    expect(screen.getByText(/^Made as it stood before the match/)).toBeTruthy();
  });

  it("explains the result with the official breakdown and the miss split", () => {
    state.matches = [qm(4, true)];
    state.entries = [...earlier, ...playedQm4];
    state.official = [
      {
        matchKey: "2027test_qm4",
        alliance: "red",
        teams: red,
        count: 30,
        climbPoints: 6,
        foulPoints: 4,
        foulCount: 1,
        video: "abc123",
      },
    ];
    setVideos({
      status: "ready",
      videos: { "2027test_qm4": [{ id: "videoone01", start: 0 }] },
      checkedAt: "2027-03-01T12:00:00.000Z",
    });
    view(at("qm4"));
    const section = screen
      .getByRole("heading", { name: "Why this result" })
      .closest("section") as HTMLElement;
    const why = within(section);
    expect(
      why.getByText("Red won by 5, as predicted (99% from our scouting)."),
    ).toBeTruthy();
    expect(
      why.getByText(/^Official total 40 = fuel 30 \+ climb 6 \+ fouls 4/),
    ).toBeTruthy();
    expect(why.getByText(/robots against their forecasts \+2/)).toBeTruthy();
    expect(why.getByText(/Jammed twice/)).toBeTruthy();
    expect(why.getByRole("button", { name: /^Play .* video/ })).toBeTruthy();
  });

  it("says so when the official breakdown has not loaded", () => {
    state.matches = [qm(4, true)];
    state.entries = [...earlier, ...playedQm4];
    view(at("qm4"));
    expect(
      screen.getByText(/The official score breakdown has not loaded/),
    ).toBeTruthy();
  });

  it("fetches the official counts once for a played match with no row", () => {
    state.matches = [qm(4, true)];
    state.entries = [...earlier, ...playedQm4];
    view(at("qm4"));
    expect(state.refresh).toHaveBeenCalledTimes(1);
  });

  it("waits for a load in flight before fetching the official counts", () => {
    state.matches = [qm(4, true)];
    state.entries = [...earlier, ...playedQm4];
    state.officialStatus = "loading";
    view(at("qm4"));
    expect(state.refresh).not.toHaveBeenCalled();
  });

  it("does not fetch the official counts when the row is there or the match is upcoming", () => {
    state.matches = [qm(4, true)];
    state.entries = [...earlier, ...playedQm4];
    state.official = [
      {
        matchKey: "2027test_qm4",
        alliance: "red",
        teams: red,
        count: 30,
        climbPoints: 6,
        foulPoints: 4,
        foulCount: 1,
        video: null,
      },
    ];
    view(at("qm4"));
    cleanup();
    state.official = [];
    state.matches = [qm(4, false)];
    view(at("qm4"));
    expect(state.refresh).not.toHaveBeenCalled();
  });

  it("shows no result explanation for an upcoming match", () => {
    state.matches = [qm(4, false)];
    view(at("qm4"));
    expect(
      screen.queryByRole("heading", { name: "Why this result" }),
    ).toBeNull();
  });
});

describe("match video", () => {
  const answered = (videos: Record<string, { id: string; start: number }[]>) =>
    setVideos({
      status: "ready",
      videos,
      checkedAt: "2027-03-01T12:00:00.000Z",
    });
  const clip = [{ id: "videoone01", start: 0 }];

  it("plays a played match from the header", () => {
    answered({ "2027test_qm2": clip });
    view("/matches/2027test_qm2");
    const header = screen.getByRole("heading", { level: 1 }).closest("header");
    fireEvent.click(
      within(header as HTMLElement).getByRole("button", {
        name: "Play Q2 video",
      }),
    );
    expect(nowPlaying()).toMatchObject({ matchKey: "2027test_qm2" });
  });

  it("has no play control on a match not played", () => {
    answered({ "2027test_qm3": clip });
    view("/matches/2027test_qm3");
    expect(screen.queryByRole("button", { name: /^Play / })).toBeNull();
    expect(screen.queryByText(/No video yet/)).toBeNull();
  });

  it("says no video yet for a played match TBA lists none for", () => {
    answered({});
    view("/matches/2027test_qm2");
    const links = screen.getAllByRole("link", { name: /No video yet for Q2/ });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link.getAttribute("href")).toBe(
        "https://www.thebluealliance.com/match/2027test_qm2",
      );
    }
  });

  it("starts the video from ?play=1 and the team to watch, once", () => {
    answered({ "2027test_qm2": clip });
    view("/matches/2027test_qm2?play=1&team=5555");
    expect(nowPlaying()).toMatchObject({
      matchKey: "2027test_qm2",
      team: 5555,
      side: "blue",
    });
    expect(screen.getByTestId("where").textContent).toBe("");
  });

  it("keeps the other parameters when it clears the request", () => {
    answered({ "2027test_qm2": clip });
    view("/matches/2027test_qm2?tab=brief&play=1");
    expect(nowPlaying()).not.toBeNull();
    expect(screen.getByTestId("where").textContent).toBe("?tab=brief");
  });

  it("waits for TBA before it decides", () => {
    view("/matches/2027test_qm2?play=1");
    expect(nowPlaying()).toBeNull();
    expect(screen.getByTestId("where").textContent).toBe("?play=1");
  });

  it("drops the request when the match has no video", () => {
    answered({});
    view("/matches/2027test_qm2?play=1");
    expect(nowPlaying()).toBeNull();
    expect(screen.getByTestId("where").textContent).toBe("");
  });

  it("leaves a video that already plays this match alone", () => {
    answered({ "2027test_qm2": clip });
    view("/matches/2027test_qm2?play=1&team=5555");
    const first = nowPlaying();
    cleanup();
    view("/matches/2027test_qm2?play=1&team=1111");
    expect(nowPlaying()).toBe(first);
  });
});
