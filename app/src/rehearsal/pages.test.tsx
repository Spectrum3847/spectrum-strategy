// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ready, setRoles } from "../auth/rolesMock";
import { Database } from "../database/DatabasePage";
import { Match } from "../match/MatchPage";
import { Picks } from "../picks/PicksPage";
import { Playoffs } from "../playoffs/PlayoffsPage";
import { parseConfig } from "../scout/config";
import { Team } from "../team/TeamPage";
import { Analysis } from "../teams/AnalysisPage";
import { Compare } from "../teams/ComparePage";
import { Teams } from "../teams/TeamsPage";
import { noVideos, setVideos } from "../video/matchVideosMock";
import {
  mockEntries,
  mockEventKey,
  mockPit,
  mockPrescout,
  mockScoutConfig,
  mockTbaMatches,
  mockTbaTeams,
} from "./mockGame";

const config = parseConfig(mockScoutConfig);

const state = vi.hoisted(() => ({
  entries: [] as unknown[],
  pit: [] as unknown[],
  prescout: [] as unknown[],
  matches: [] as unknown[],
  teams: [] as unknown[],
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ status: "signed-in", uid: "u1", displayName: "Lead A" }),
}));
vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("../scout/ScoutData", () => ({
  useScoutData: () => ({
    config,
    eventKey: "2027mock",
    schedule: [],
  }),
}));
vi.mock("../data/entries", () => ({
  useEventEntries: () => ({ items: state.entries, ready: true, failed: false }),
}));
vi.mock("../data/useCorrections", () => ({
  useCorrections: () => ({ items: [], ready: true, failed: false }),
  useKindCorrections: () => ({ items: [], ready: true, failed: false }),
  saveCorrection: () => Promise.resolve(),
}));
vi.mock("../data/useCollections", async () => {
  const { parseConfig: parse } = await import("../scout/config");
  const mock = await import("./mockGame");
  return {
    usePitEntries: () => ({ items: state.pit, ready: true, failed: false }),
    usePrescoutEntries: () => ({
      items: state.prescout,
      ready: true,
      failed: false,
    }),
    useTrexReports: () => ({ items: [], ready: true, failed: false }),
    useFormConfig: (kind: string) =>
      parse(kind === "prescout" ? mock.mockPrescoutConfig : mock.mockPitConfig),
  };
});
vi.mock("../data/useTbaEvent", () => ({
  useTbaEvent: () => ({
    eventKey: "2027mock",
    status: "ready",
    fetchedAt: "2027-03-01T12:00:00.000Z",
    teams: state.teams,
    rankings: [],
    matches: state.matches,
  }),
}));
vi.mock("../data/useTeamNotes", () => ({
  useTeamNotes: () => ({ items: [], ready: true, failed: false }),
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => [] }));
vi.mock("../outbox/outbox", () => ({ dismissItem: () => undefined }));
vi.mock("../photos/service", () => import("../photos/fakeService"));
vi.mock("../assistant/firestore", () => ({
  firestoreApi: {
    watchSummary: () => () => undefined,
    post: () => Promise.resolve(),
    remove: () => Promise.resolve(),
  },
}));
vi.mock("../match/useOutside", () => ({
  useEpa: () => ({ status: "ready", data: null }),
  useSeasonStart: () => ({ status: "ready", data: null }),
  useForecasts: () => ({ status: "ready", data: null }),
}));
vi.mock("../picks/usePickLists", () => ({
  usePickLists: () => ({ items: [], ready: true, failed: false }),
  savePickList: () => Promise.resolve("id"),
  pickListPath: (id: string) => `pickLists/${id}`,
}));
vi.mock("../match/useBriefs", () => ({
  useBriefs: () => ({ items: [], ready: true, failed: false }),
  saveBrief: () => Promise.resolve("id"),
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
    official: [],
    captures: [],
    scale: null,
    status: "ready",
    refresh: () => undefined,
  }),
}));
vi.mock("../trex/useTraits", () =>
  import("../trex/traitsMock").then((m) => m.traitsModule),
);
vi.mock("../video/matchVideos", () =>
  import("../video/matchVideosMock").then((m) => m.matchVideosModule),
);
vi.mock("../board/PlanTab", () => ({
  default: (props: { aside?: ReactNode }) => <>{props.aside}</>,
}));

beforeEach(() => {
  localStorage.clear();
  window.innerWidth = 800;
  setRoles(ready("strategy"));
  setVideos(noVideos);
  state.entries = mockEntries();
  state.pit = mockPit();
  state.prescout = mockPrescout();
  state.matches = mockTbaMatches();
  state.teams = mockTbaTeams;
});
afterEach(cleanup);

function view(path: string, pattern: string, Page: ComponentType) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={pattern} element={<Page />} />
      </Routes>
    </MemoryRouter>,
  );
}

const pages: [string, string, string, ComponentType][] = [
  ["a team", "/teams/1111", "/teams/:team", Team],
  ["the team list", "/teams", "/teams", Teams],
  ["the analysis page", "/teams/analysis", "/teams/analysis", Analysis],
  [
    "a comparison",
    "/teams/compare?t=1111,2222,3333",
    "/teams/compare",
    Compare,
  ],
  ["a played match", `/matches/${mockEventKey}_qm1`, "/matches/:key", Match],
  ["an upcoming match", `/matches/${mockEventKey}_qm6`, "/matches/:key", Match],
  ["picks", "/picks", "/picks", Picks],
  ["the playoffs", "/picks/playoffs", "/picks/playoffs", Playoffs],
  ["the database", "/database", "/database", Database],
];

describe("SEED SYNERGY rehearsal", () => {
  it("shares no field code with the 2026 fuel and climb fields", () => {
    const codes = config.sections.flatMap((s) => s.fields.map((f) => f.code));
    expect(codes).not.toContain("autoFuelScored");
    expect(codes).not.toContain("tRdefense");
  });

  it.each(pages)("renders %s", (_name, path, pattern, Page) => {
    view(path, pattern, Page);
    expect(screen.getAllByRole("heading").length).toBeGreaterThan(0);
  });

  it.each(pages)(
    "renders %s with nothing scouted",
    (_name, path, pattern, Page) => {
      state.entries = [];
      state.pit = [];
      state.prescout = [];
      view(path, pattern, Page);
      expect(screen.getAllByRole("heading").length).toBeGreaterThan(0);
    },
  );

  it("shows a dash on the match page for a stat the game lacks", () => {
    view(`/matches/${mockEventKey}_qm6`, "/matches/:key", Match);
    const table = screen.getByRole("table", {
      name: /Scouted stats for the six robots/,
    });
    expect(table.textContent).toContain("--");
    expect(table.textContent).not.toMatch(/NaN|undefined/);
  });
});
