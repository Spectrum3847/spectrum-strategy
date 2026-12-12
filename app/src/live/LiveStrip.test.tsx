// @vitest-environment jsdom
import { cleanup, render as rtlRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScheduledMatch } from "../scout/schedule";
import { LiveStrip } from "./LiveStrip";
import { type NexusSnapshot, parseStatus } from "./nexus";
import { rawStatus } from "./nexus.fixture";
import type { Live } from "./useLive";
import type { Prep } from "./usePrep";
import { WinBar } from "./WinBar";

const state = vi.hoisted(() => ({
  live: null as unknown,
  now: 0,
  forecasts: null as unknown,
  prep: null as unknown,
}));

vi.mock("./usePrep", () => ({ usePrep: () => state.prep }));

vi.mock("./useLive", () => ({
  useLive: () => state.live,
  useClock: () => state.now,
}));
vi.mock("../scout/ScoutData", () => ({
  useScoutData: () => ({ schedule: [], eventKey: "2027test" }),
}));
vi.mock("../match/useOutside", () => ({
  useForecasts: () => ({ status: "ready", data: state.forecasts }),
}));

const min = 60_000;

const render = (ui: ReactElement) =>
  rtlRender(<MemoryRouter>{ui}</MemoryRouter>);
const noPrep: Prep = {
  lead: false,
  loaded: true,
  briefState: () => "unknown",
  savedMs: () => 0,
};
const snapshot = parseStatus(rawStatus) as NexusSnapshot;
const base: Live = { status: "ready", snapshot, pits: {}, failure: null };

const match = (n: number, extra: Partial<ScheduledMatch> = {}) => ({
  key: `2027test_qm${n}`,
  compLevel: "qm",
  matchNumber: n,
  red: [11, 12, 13],
  blue: [14, 15, 16],
  ...extra,
});

beforeEach(() => {
  state.live = { ...base, status: "none", snapshot: null };
  state.now = 1_800_000_000_000;
  state.forecasts = null;
  state.prep = noPrep;
});
afterEach(cleanup);

const steps = () => [...document.querySelectorAll(".live-steps li")];
const stepNames = () =>
  steps().map((li) => li.querySelector(".live-step-name")?.textContent);

describe("LiveStrip with only TBA times", () => {
  const start = (1_800_000_000_000 + 40 * min) / 1000;

  it("counts down to the queue and says the times are estimated", () => {
    render(<LiveStrip match={match(30, { predictedTime: start })} team={11} />);
    expect(screen.getByRole("timer").textContent).toBe("Start prep in 5:00");
    expect(stepNames()).toEqual([
      "Start prep",
      "Queue",
      "On deck",
      "On field",
      "Start",
    ]);
    expect(screen.getByText(/^Estimated from The Blue Alliance/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "frc.nexus" })).toBeNull();
  });

  it("marks passed checkpoints and the next one", () => {
    state.now += 37 * min;
    render(<LiveStrip match={match(30, { predictedTime: start })} team={11} />);
    expect(steps().map((li) => li.getAttribute("data-state"))).toEqual([
      "done",
      "done",
      "done",
      "done",
      "next",
    ]);
    expect(screen.getByRole("timer").textContent).toBe("Start in 3:00");
  });

  it("says the start is due until TBA posts it", () => {
    state.now += 41 * min;
    const { rerender } = render(
      <LiveStrip match={match(30, { predictedTime: start })} team={11} />,
    );
    expect(screen.getByRole("timer").textContent).toBe("Start due ");
    rerender(
      <LiveStrip
        match={match(30, { predictedTime: start, actualTime: start })}
        team={11}
      />,
    );
    expect(screen.getByRole("timer").textContent).toBe("Match started");
  });

  it("shows only its children when no source has a time", () => {
    const { container } = render(
      <LiveStrip match={match(30)} team={11}>
        <p>Win bar</p>
      </LiveStrip>,
    );
    expect(container.textContent).toBe("Win bar");
  });

  it("puts children under the countdown and a title on top", () => {
    render(
      <LiveStrip
        title="Match timing"
        match={match(30, { predictedTime: start })}
        team={11}
      >
        <p>child</p>
      </LiveStrip>,
    );
    expect(screen.getByRole("heading", { name: "Match timing" })).toBeTruthy();
    expect(screen.getByText("child")).toBeTruthy();
  });
});

describe("LiveStrip prep callout", () => {
  const start = (1_800_000_000_000 + 40 * min) / 1000;
  const inPrep = () => {
    state.now += 10 * min;
    render(<LiveStrip match={match(30, { predictedTime: start })} team={11} />);
  };
  const lead = (brief: "due" | "ready", savedMs = 0): Prep => ({
    ...noPrep,
    lead: true,
    briefState: () => brief,
    savedMs: () => savedMs,
  });

  it("asks a lead to prep and links to the brief", () => {
    state.prep = lead("due");
    inPrep();
    expect(screen.getByText("Time to prep.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Prep Q30" }).getAttribute("href"),
    ).toBe("/matches/2027test_qm30?tab=brief");
  });

  it("says a ready brief went to the mentors and when it was saved", () => {
    state.prep = lead("ready", state.now + min);
    inPrep();
    expect(
      screen.getByText(/Brief ready for the mentors, last saved at/),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Open brief" }).getAttribute("href"),
    ).toBe("/matches/2027test_qm30?tab=brief");
  });

  it("leaves the time out when the brief has none", () => {
    state.prep = lead("ready");
    inPrep();
    expect(screen.getByText("Brief ready for the mentors.")).toBeTruthy();
  });

  it("shows nothing before prep starts", () => {
    state.prep = lead("due");
    render(<LiveStrip match={match(30, { predictedTime: start })} team={11} />);
    expect(screen.queryByText("Time to prep.")).toBeNull();
  });

  it("shows nothing once the match has started", () => {
    state.prep = lead("due");
    render(
      <LiveStrip
        match={match(30, { predictedTime: start, actualTime: start })}
        team={11}
      />,
    );
    expect(screen.queryByText("Time to prep.")).toBeNull();
  });

  it("shows nothing to someone who cannot edit briefs", () => {
    inPrep();
    expect(screen.queryByText("Time to prep.")).toBeNull();
    expect(screen.queryByRole("link", { name: "Prep Q30" })).toBeNull();
  });
});

describe("LiveStrip with Nexus", () => {
  beforeEach(() => {
    state.live = { ...base, pits: { 11: "A1" } };
  });

  it("shows the Nexus status, the queue, the delay, the pit and the source", () => {
    render(<LiveStrip match={match(21)} team={11} />);
    expect(screen.getByText("Nexus status: Now queuing")).toBeTruthy();
    expect(screen.getByText("Now queuing: Q21")).toBeTruthy();
    expect(screen.getByText("Field 6 minutes behind schedule")).toBeTruthy();
    expect(screen.getByText("Our pit is A1")).toBeTruthy();
    expect(
      screen.getByText(/^Times from FRC Nexus, updated just now/),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "frc.nexus" }).getAttribute("href"),
    ).toBe("https://frc.nexus");
  });

  it("follows the status over the clock", () => {
    state.now = 1_800_005_000_000;
    render(<LiveStrip match={match(21)} team={11} />);
    expect(screen.getByRole("timer").textContent).toMatch(/^On deck due/);
  });

  it("warns when the last ask failed", () => {
    state.live = { ...base, status: "failed", failure: "network" };
    render(<LiveStrip match={match(21)} team={11} />);
    expect(screen.getByText(/last times/)).toBeTruthy();
  });
});

describe("WinBar", () => {
  const forecast = { redScore: 90, blueScore: 70, redWin: 0.65 };

  it("shows our chance and both scores from our side", () => {
    state.forecasts = { "2027test_qm21": forecast };
    render(<WinBar matchKey="2027test_qm21" side="blue" />);
    expect(screen.getByText(/Us \(Blue\) 35%/)).toBeTruthy();
    expect(screen.getByText(/65% Them \(Red\)/)).toBeTruthy();
    expect(screen.getByText(/70 points/)).toBeTruthy();
    expect(
      screen.getByRole("img", { name: /us 35 percent, them 65 percent/ }),
    ).toBeTruthy();
  });

  it("shows nothing without a forecast", () => {
    state.forecasts = {};
    const { container } = render(
      <WinBar matchKey="2027test_qm21" side="red" />,
    );
    expect(container.textContent).toBe("");
  });
});
