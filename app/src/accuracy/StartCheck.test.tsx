// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import bundled from "../../../assets/scout_config_default.json";
import { parseConfig } from "../scout/config";
import { eventKey, makeData, run } from "../tracker/tracker.fixture";
import { StartCheck } from "./StartCheck";

afterEach(cleanup);

const state = vi.hoisted(() => ({ tracker: null as unknown }));
vi.mock("../tracker/useTracker", () => ({ useTracker: () => state.tracker }));
vi.mock("../scout/ScoutData", () => ({
  useScoutData: () => ({ config: parseConfig(bundled) }),
}));
vi.mock("../data/useTbaEvent", () => ({
  useTbaEvent: () => ({
    matches: Array.from({ length: 30 }, (_, i) => ({
      key: `${eventKey}_qm${i + 1}`,
      level: "qm",
      red: [1, 2, 3],
      blue: [4, 5, 6],
      redScore: null,
      blueScore: null,
      winner: null,
    })),
  }),
}));

const runs = Array.from({ length: 30 }, (_, i) =>
  run(`qm${i + 1}`, "depot", "Depot Trench", [2, 7], [8, 7]),
);
const entries = (n: number, scout: string) =>
  Array.from({ length: n }, (_, i) => ({
    tbaMatchKey: `${eventKey}_qm${i + 1}`,
    teamNumber: 1,
    rawValues: {
      starting: i === 0 ? "Center Hub" : "Depot Trench",
      scouter: scout,
    },
  }));

describe("StartCheck", () => {
  it("shows nothing for an event without tracker data", () => {
    state.tracker = null;
    const { container } = render(
      <StartCheck eventKey={eventKey} entries={entries(3, "Ann")} />,
    );
    expect(container.textContent).toBe("");
  });

  it("says how many starts it compares and gives no share below the minimum", () => {
    state.tracker = makeData({ 1: [{ name: "A", runs }] });
    render(<StartCheck eventKey={eventKey} entries={entries(3, "Ann")} />);
    expect(screen.getByRole("status").textContent).toContain(
      "3 starts compared so far, too few to say",
    );
    expect(screen.getByText("3 compared")).toBeTruthy();
    expect(screen.getByText(/Not enough data/)).toBeTruthy();
  });

  it("gives the event share and each scout's differences from enough starts", () => {
    state.tracker = makeData({ 1: [{ name: "A", runs }] });
    render(<StartCheck eventKey={eventKey} entries={entries(25, "Ann")} />);
    expect(screen.getByRole("status").textContent).toBe(
      "Agree on 24 of 25 compared starts (96%).",
    );
    expect(screen.getByText("24 of 25 (96%)")).toBeTruthy();
    expect(
      screen.getByText("qm1 1: said Center Hub, saw Depot Trench"),
    ).toBeTruthy();
  });

  it("says so when no scouted start lines up", () => {
    state.tracker = makeData({ 1: [{ name: "A", runs }] });
    render(<StartCheck eventKey={eventKey} entries={[]} />);
    expect(screen.getByRole("status").textContent).toContain(
      "No scouted start",
    );
  });
});
