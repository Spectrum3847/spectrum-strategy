// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { effectiveRules } from "./limits";
import { MatchWorth } from "./MatchWorth";
import { ProjectedRank } from "./ProjectedRank";
import type {
  BonusStake,
  OurMatch,
  Projection,
  TeamProjection,
} from "./simulate";

const state = vi.hoisted(() => ({ projection: null as unknown }));

vi.mock("./ProjectionProvider", () => ({
  useProjection: () => state.projection,
}));
vi.mock("../ui/TeamLink", () => ({
  TeamLink: ({ team }: { team: number }) => <span>{team}</span>,
}));
vi.mock("../now/sections", () => ({
  Section: ({ title, children }: { title: string; children: unknown }) => (
    <section>
      <h2>{title}</h2>
      {children as never}
    </section>
  ),
}));

const team = (p: Partial<TeamProjection> = {}): TeamProjection => ({
  rpNow: 12,
  games: 4,
  meanRp: 24.4,
  pTop1: 0.09,
  pTop4: 0.4,
  pTop8: 0.71,
  median: 6,
  lo: 3,
  hi: 10,
  ...p,
});

const bonus: BonusStake = {
  id: "energized",
  label: "Energized",
  kind: "fuel",
  threshold: 100,
  p: 0.4,
  top8If: 0.75,
  top8IfNot: 0.65,
};

const ours: OurMatch[] = [
  {
    key: "2027test_qm14",
    number: 14,
    alliance: "red",
    pWin: 0.54,
    top8Win: 0.8,
    top8Loss: 0.4,
    rankWin: 5,
    rankLoss: 9,
    swing: 0.4,
    bonuses: [bonus],
  },
  {
    key: "2027test_qm20",
    number: 20,
    alliance: "blue",
    pWin: 0.7,
    top8Win: 0.75,
    top8Loss: 0.7,
    rankWin: 6,
    rankLoss: 7,
    swing: 0.05,
    bonuses: [],
  },
];

const projection = (over: Partial<Projection> = {}): Projection => ({
  runs: 4000,
  played: 8,
  remaining: 30,
  us: 3847,
  teams: new Map([
    [3847, team()],
    [254, team({ pTop8: 0.95, median: 1, lo: 1, hi: 3 })],
    [118, team({ pTop8: 0.1, median: 20, lo: 14, hi: 26 })],
  ]),
  ours,
  rules: effectiveRules([]),
  rpSource: "counted",
  unknownBonus: [],
  early: true,
  notStarted: false,
  ...over,
});

afterEach(() => {
  cleanup();
  state.projection = null;
});

describe("ProjectedRank", () => {
  it("shows a likely rank with its range, never one rank alone", () => {
    state.projection = projection();
    render(
      <MemoryRouter>
        <ProjectedRank team={3847} />
      </MemoryRouter>,
    );
    expect(screen.getByText("Likely rank 6")).toBeTruthy();
    expect(screen.getByText("ranks 3 to 10 in 8 runs of 10")).toBeTruthy();
    expect(screen.getByText(/Top 8, so an alliance captain: 71%/)).toBeTruthy();
    expect(screen.getByText(/12 now, about 24 expected/)).toBeTruthy();
  });

  it("lists our matches with a win and a loss, and marks one as the biggest", () => {
    state.projection = projection();
    render(
      <MemoryRouter>
        <ProjectedRank team={3847} />
      </MemoryRouter>,
    );
    expect(
      screen.getByText(/Top 8 if we win 80%, if we lose 40%/),
    ).toBeTruthy();
    expect(screen.getAllByText("Biggest stakes")).toHaveLength(1);
  });

  it("says it is early and that bonus limits are not confirmed", () => {
    state.projection = projection();
    render(
      <MemoryRouter>
        <ProjectedRank team={3847} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Only 8 matches are played/)).toBeTruthy();
    expect(screen.getByText(/Bonus limits are not confirmed/)).toBeTruthy();
  });

  it("orders likely captains by chance", () => {
    state.projection = projection();
    const { container } = render(
      <MemoryRouter>
        <ProjectedRank team={3847} />
      </MemoryRouter>,
    );
    const captains = [...container.querySelectorAll(".rank-captains li")].map(
      (li) => li.textContent,
    );
    expect(captains[0]).toContain("254");
    expect(captains[0]).toContain("95%");
  });

  it("shows nothing before the projection is ready or for a team it lacks", () => {
    const { container } = render(
      <MemoryRouter>
        <ProjectedRank team={3847} />
      </MemoryRouter>,
    );
    expect(container.textContent).toBe("");
    state.projection = projection();
    const other = render(
      <MemoryRouter>
        <ProjectedRank team={999} />
      </MemoryRouter>,
    );
    expect(other.container.textContent).toBe("");
  });
});

describe("MatchWorth", () => {
  it("gives the win and loss chances and each bonus in reach", () => {
    state.projection = projection();
    render(<MatchWorth matchKey="2027test_qm14" variant="page" />);
    expect(screen.getByText("What this match is worth")).toBeTruthy();
    expect(
      screen.getByText(
        "A win: top 8 in 80% (about rank 5). A loss: 40% (about rank 9).",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Energized (100): 40% in reach, adds 10 points of top-8 chance",
      ),
    ).toBeTruthy();
  });

  it("shows nothing for a match that is not ours", () => {
    state.projection = projection();
    const { container } = render(
      <MatchWorth matchKey="2027test_qm99" variant="coach" />,
    );
    expect(container.textContent).toBe("");
  });
});
