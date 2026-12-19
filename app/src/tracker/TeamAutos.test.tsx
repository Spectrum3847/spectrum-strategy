// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TeamAutos } from "./TeamAutos";
import { makeData, type RoutineSpec, run } from "./tracker.fixture";

afterEach(cleanup);

const A: RoutineSpec = {
  name: "A",
  runs: [
    run("qm1", "depot", "Depot Trench", [2, 7], [8, 7]),
    run("qm5", "depot", "Depot Trench", [2, 7], [8, 7], "stuck midfield"),
    run("qm9", "outpost", "Outpost Trench", [2, 1], [8, 1]),
  ],
};
const once: RoutineSpec = {
  name: "one-off qm30",
  runs: [run("qm30", "outpost", "Center hub", [2, 4], [8, 4])],
};
const data = makeData({ 254: [A, once], 118: [] });
const runs = () => document.querySelectorAll(".trk-run");

describe("TeamAutos", () => {
  it("draws every run, with the ones that went wrong dashed, and a dot for each start", () => {
    render(<TeamAutos data={data} team={254} />);
    expect(runs()).toHaveLength(4);
    expect(
      [...runs()].filter((r) => r.getAttribute("data-went") === "wrong"),
    ).toHaveLength(1);
    expect(document.querySelectorAll(".trk-start")).toHaveLength(4);
  });

  it("lists each routine with its runs and how many completed", () => {
    render(<TeamAutos data={data} team={254} />);
    expect(screen.getByText("Routine A")).toBeTruthy();
    expect(screen.getByText(/, 3 runs, 2 of 3 completed/)).toBeTruthy();
    expect(screen.getByText("depot side 2, outpost side 1")).toBeTruthy();
    expect(screen.getByText("One-off (Q30)")).toBeTruthy();
    expect(screen.getByText("Seen once")).toBeTruthy();
  });

  it("shows one routine alone and goes back", () => {
    render(<TeamAutos data={data} team={254} />);
    const button = screen.getByRole("button", { name: /Routine A/ });
    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(runs()).toHaveLength(3);
    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(runs()).toHaveLength(4);
  });

  it("gives each routine its own colour", () => {
    render(<TeamAutos data={data} team={254} />);
    const swatches = [...document.querySelectorAll(".trk-swatch")].map((s) =>
      s.getAttribute("data-routine"),
    );
    expect(swatches).toEqual(["0", "1"]);
  });

  it("sums up how much of the match it was seen, its crossings and any dead matches", () => {
    render(<TeamAutos data={data} team={254} />);
    expect(
      screen.getByText(
        /Seen 90% of match time\. Crossings: trench 3, bump 1\./,
      ),
    ).toBeTruthy();
  });

  it("says so when the tracker has no data for the team", () => {
    render(<TeamAutos data={data} team={9999} />);
    expect(
      screen.getByText("RobotTracker has no data for 9999 at this event."),
    ).toBeTruthy();
    expect(document.querySelector("svg")).toBeNull();
  });

  it("says so when no routine was recognised", () => {
    render(<TeamAutos data={data} team={118} />);
    expect(
      screen.getByText("No routine was recognised for this team."),
    ).toBeTruthy();
  });

  it("names the source", () => {
    render(<TeamAutos data={data} team={254} />);
    expect(
      within(document.body).getByText(
        "RobotTracker, Test Division 2027, built 2027-03-01",
      ),
    ).toBeTruthy();
  });
});
