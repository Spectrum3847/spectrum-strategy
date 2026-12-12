// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AreaCheck, AreaCheckView, areaSentences } from "./AreaCheck";
import type { AreaFacts } from "./areas";
import { gridField, makeData, spot } from "./tracker.fixture";

afterEach(cleanup);

const state = vi.hoisted(() => ({ tracker: null as unknown }));
vi.mock("./useTracker", () => ({ useTracker: () => state.tracker }));

const crowded = {
  a: 1,
  b: 2,
  overlap: 0.62,
  rank: 0.88,
  crowded: true,
  place: "neutral zone" as const,
};

describe("areaSentences", () => {
  it("names a crowded pair and the opponents often near opponents", () => {
    const facts: AreaFacts = {
      pair: crowded,
      missing: [],
      often: [{ team: 254, matches: 3, of: 10 }],
    };
    expect(areaSentences(facts)).toEqual([
      "1 and 2 play the same teleop areas: 62% of their time, more overlap than 88% of pairs here.",
      "Possible defense from opponents: 254 (near their opponents in 3 of 10 matches).",
    ]);
  });

  it("says no pair is unusual when none is", () => {
    expect(
      areaSentences({
        pair: { ...crowded, crowded: false },
        missing: [],
        often: [],
      }),
    ).toEqual(["No two of our robots share more teleop area than usual."]);
  });

  it("limits that to the robots with data", () => {
    expect(
      areaSentences({
        pair: { ...crowded, crowded: false },
        missing: [3],
        often: [],
      }),
    ).toEqual([
      "No two of our robots with tracker data share more teleop area than usual (none for 3).",
    ]);
  });

  it("is empty with nothing to say", () => {
    expect(areaSentences({ pair: null, missing: [], often: [] })).toEqual([]);
  });
});

describe("AreaCheckView", () => {
  const view = (previewTo: string | null) =>
    render(
      <MemoryRouter>
        <AreaCheckView
          facts={{ pair: crowded, missing: [], often: [] }}
          previewTo={previewTo}
        />
      </MemoryRouter>,
    );

  it("links to the maps for a reader who has them", () => {
    view("?tab=plan");
    expect(
      screen.getByRole("link", { name: "Open the maps" }).getAttribute("href"),
    ).toBe("/?tab=plan");
  });

  it("has no link for a reader without the Plan tab", () => {
    view(null);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText(/Areas\./)).toBeTruthy();
  });
});

describe("AreaCheck", () => {
  const cells = [spot(7, 2, 3), spot(8, 4, 3), spot(9, 6, 3)];
  const perTeam = {
    1: { heat: { teleop: cells } },
    2: { heat: { teleop: cells } },
    3: { heat: { teleop: [spot(14, 2)] } },
    4: { heat: { teleop: [spot(3, 5)] } },
    5: { heat: { teleop: [spot(4, 6)] } },
    6: { heat: { teleop: [spot(14, 7)] } },
  };
  const data = makeData(
    { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] },
    { field: gridField() },
    perTeam,
  );
  const match = { red: [1, 2, 3], blue: [4, 5, 6] };
  const view = (us: number | null) =>
    render(
      <MemoryRouter>
        <AreaCheck eventKey="2027test" match={match} us={us} previewTo={null} />
      </MemoryRouter>,
    );

  it("shows a line on a match we play", () => {
    state.tracker = data;
    view(1);
    expect(screen.getByText(/1 and 2 play the same teleop areas/)).toBeTruthy();
  });

  it("shows nothing when we are not in the match or there is no tracker data", () => {
    state.tracker = data;
    const { container } = view(99);
    expect(container.textContent).toBe("");
    cleanup();
    state.tracker = null;
    expect(view(1).container.textContent).toBe("");
  });
});
