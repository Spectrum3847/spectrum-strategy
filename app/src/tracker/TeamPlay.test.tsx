// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TeamPlay } from "./TeamPlay";
import { gridField, makeData, spot } from "./tracker.fixture";

afterEach(cleanup);

const data = makeData(
  { 254: [], 118: [], 971: [] },
  { field: gridField([spot(8, 4, 5), spot(2, 2, 5)]) },
  {
    254: {
      heat: {
        auto: [spot(2, 2, 4)],
        teleop: [spot(8, 4, 4), spot(9, 4, 2)],
        endgame: [spot(1, 4, 1)],
        match: [spot(8, 4, 3), spot(14, 4, 3)],
      },
      zones: {
        auto: [0.6, 0.4, 0],
        "hub active": [0.8, 0.2, 0],
        "hub inactive": [0.2, 0.3, 0.5],
      },
      move: {
        cycles_per_match: 4.2,
        cycles_per_min_hub_active: 2.34,
        cycles_per_min_hub_inactive: 1.5,
        still_share: 0.258,
        stops_per_match: 6.2,
        longest_stop_s: 36.4,
      },
      seen: 0.87,
      row: { matches: 10 },
    },
    118: { move: { cycles_per_match: 6 } },
  },
);

const layers = () => document.querySelectorAll(".trk-heat");
const tones = () =>
  [...layers()].map((l) => l.getAttribute("data-tone")).sort();

describe("TeamPlay", () => {
  it("draws the teleop heat map first and each phase on its own button", () => {
    render(<TeamPlay data={data} team={254} />);
    expect(
      screen
        .getByRole("button", { name: "Teleop" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(tones()).toEqual(["heat"]);
    const teleop = document.querySelector(".trk-heat")?.innerHTML;
    fireEvent.click(screen.getByRole("button", { name: "Auto" }));
    expect(document.querySelector(".trk-heat")?.innerHTML).not.toBe(teleop);
    expect(
      screen.getByRole("img", { name: /team 254 plays, auto/ }),
    ).toBeTruthy();
  });

  it("offers the event average only for the whole match", () => {
    render(<TeamPlay data={data} team={254} />);
    expect(screen.queryByRole("button", { name: /event average/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Whole match" }));
    fireEvent.click(screen.getByRole("button", { name: /event average/ }));
    expect(tones()).toEqual(["cool", "heat"]);
    expect(screen.getByText("More time than the average robot")).toBeTruthy();
    expect(screen.getByText("Less time than the average robot")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Auto" }));
    expect(tones()).toEqual(["heat"]);
  });

  it("says the time by zone in words as well as bars", () => {
    render(<TeamPlay data={data} team={254} />);
    expect(screen.getByText("Own hub off")).toBeTruthy();
    expect(screen.getByText("own 20%, neutral 30%, opponent 50%")).toBeTruthy();
  });

  it("gives the movement figures with the event rank", () => {
    render(<TeamPlay data={data} team={254} />);
    expect(screen.getByText("4.2, #2 of 2")).toBeTruthy();
    expect(screen.getByText("2.34 and 1.50")).toBeTruthy();
    expect(screen.getByText("26%")).toBeTruthy();
    expect(screen.getByText("36 s")).toBeTruthy();
    expect(
      screen.getByText(/Seen 87% of match time\. 10 matches/),
    ).toBeTruthy();
  });

  it("shows nothing for a team without heat maps or an event without a grid", () => {
    const { container, rerender } = render(<TeamPlay data={data} team={118} />);
    expect(container.textContent).toBe("");
    rerender(<TeamPlay data={data} team={1} />);
    expect(container.textContent).toBe("");
    const bare = makeData(
      { 254: [] },
      {},
      { 254: { heat: { match: [[1, 1]] } } },
    );
    rerender(<TeamPlay data={bare} team={254} />);
    expect(container.textContent).toBe("");
  });
});
