// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AllianceMaps, pairText } from "./AllianceMaps";
import { gridField, makeData, spot } from "./tracker.fixture";

afterEach(cleanup);

const shared = [spot(7, 2, 3), spot(8, 4, 3), spot(9, 6, 3), spot(1, 1)];
const teleop = (cells: [number, number][]) => ({ heat: { teleop: cells } });
const data = makeData(
  { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] },
  { field: gridField() },
  {
    1: teleop(shared),
    2: teleop(shared),
    3: teleop([spot(14, 2)]),
    4: teleop([spot(3, 5)]),
    5: teleop([spot(4, 6)]),
    6: teleop([spot(14, 7)]),
  },
);
const match = { red: [1, 2, 3], blue: [4, 5, 6] };

describe("AllianceMaps", () => {
  it("draws the shared map and each robot's map for our alliance", () => {
    render(<AllianceMaps data={data} match={match} us={3} />);
    expect(
      screen.getByRole("heading", { name: "Where our alliance plays" }),
    ).toBeTruthy();
    expect(screen.getAllByRole("img")).toHaveLength(4);
    expect(
      screen.getByRole("img", { name: /share areas, teleop/ }),
    ).toBeTruthy();
    expect(screen.getByText("Our robot")).toBeTruthy();
  });

  it("ranks the pairs and flags the crowded one", () => {
    render(<AllianceMaps data={data} match={match} us={3} />);
    const lines = screen.getAllByText(/share \d+% of their teleop time/);
    expect(lines[0]?.textContent).toMatch(/^1 and 2 share 100%/);
    expect(lines[0]?.textContent).toMatch(/plan who goes where/);
    expect(lines[0]?.textContent).toMatch(/mostly in the neutral zone/);
    expect(lines[2]?.textContent).toMatch(/Usual for this event/);
  });

  it("switches phase", () => {
    render(<AllianceMaps data={data} match={match} us={3} />);
    fireEvent.click(screen.getByRole("button", { name: "Auto" }));
    expect(screen.getAllByText(/No auto heat map/)).toHaveLength(3);
    expect(
      screen.getByText(/needs heat maps for two of these robots/),
    ).toBeTruthy();
  });

  it("lets a reader pick the alliance when we are not in the match", () => {
    render(<AllianceMaps data={data} match={match} us={254} />);
    expect(
      screen.getByRole("heading", { name: "Where the red alliance plays" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Blue alliance" }));
    expect(
      screen.getByRole("heading", { name: "Where the blue alliance plays" }),
    ).toBeTruthy();
    expect(screen.queryByText("Our robot")).toBeNull();
  });

  it("shows nothing for an event without a grid", () => {
    const { container } = render(
      <AllianceMaps data={makeData({ 1: [] })} match={match} us={3} />,
    );
    expect(container.textContent).toBe("");
  });
});

describe("pairText", () => {
  it("leaves out the place when the robots share none", () => {
    const text = pairText(
      { a: 1, b: 2, overlap: 0, rank: 0.4, crowded: false, place: null },
      "auto",
    );
    expect(text).toBe(
      "1 and 2 share 0% of their auto time in the same spots. Usual for this event.",
    );
  });
});
