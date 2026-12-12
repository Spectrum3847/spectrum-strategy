// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AutoCheck, AutoCheckView } from "./AutoCheck";
import { autoCheck } from "./check";
import type { Picks } from "./plan";
import { makeData, type RoutineSpec, run } from "./tracker.fixture";

afterEach(cleanup);

const state = vi.hoisted(() => ({
  tracker: null as unknown,
  plans: [] as unknown[],
}));
vi.mock("./useTracker", () => ({ useTracker: () => state.tracker }));
vi.mock("./useAutoPlans", () => ({
  useAutoPlans: () => ({ items: state.plans, ready: true, failed: false }),
}));

const depot = (m: string) => run(m, "depot", "Depot Trench", [2, 7], [8, 7]);
const outpost = (m: string) =>
  run(m, "outpost", "Outpost Trench", [2, 1], [8, 1]);
const mid = (m: string) => run(m, "outpost", "Center hub", [2, 4], [8, 4]);
const three = (
  name: string,
  make: (m: string) => ReturnType<typeof run>,
): RoutineSpec => ({
  name,
  runs: [make("qm1"), make("qm2"), make("qm3")],
});
const data = makeData({
  1: [three("A", depot)],
  2: [three("A", depot), three("B", outpost)],
  3: [three("C", mid)],
});
const match = { red: [1, 2, 3], blue: [4, 5, 6] };
const clash = { 2: { routine: "A", side: "depot" as const } };

const view = (picks: Picks, previewTo: string | null = "?tab=plan") =>
  render(
    <MemoryRouter>
      <AutoCheckView
        check={autoCheck(data, match, "red", picks)}
        field={data.field}
        previewTo={previewTo}
      />
    </MemoryRouter>,
  );

describe("AutoCheckView", () => {
  it("says our autos do not cross", () => {
    view({});
    expect(screen.getByRole("status").textContent).toContain(
      "Our autos do not cross or share a start spot.",
    );
  });

  it("says who may clash and that a clean plan exists, with a link to the preview", () => {
    view(clash);
    const text = screen.getByRole("status").textContent ?? "";
    expect(text).toContain("1 and 2 both start in Depot Trench");
    expect(text).toContain("A plan with no clashes exists.");
    expect(
      screen
        .getByRole("link", { name: "Open the auto preview" })
        .getAttribute("href"),
    ).toBe("/?tab=plan");
  });

  it("has no link for a reader without the preview", () => {
    view(clash, null);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("names the teams it has no data for", () => {
    render(
      <MemoryRouter>
        <AutoCheckView
          check={autoCheck(
            makeData({ 1: [three("A", depot)] }),
            match,
            "red",
            {},
          )}
          field={data.field}
          previewTo={null}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("status").textContent).toContain(
      "No tracker data for 2, 3.",
    );
  });

  it("does not claim a clear check when it knows none of our robots", () => {
    render(
      <MemoryRouter>
        <AutoCheckView
          check={autoCheck(makeData({}), match, "red", {})}
          field={data.field}
          previewTo={null}
        />
      </MemoryRouter>,
    );
    const text = screen.getByRole("status").textContent ?? "";
    expect(text).not.toContain("do not cross");
    expect(text).toContain("No tracker data for 1, 2, 3.");
  });
});

describe("AutoCheck", () => {
  const mount = (us: number | null = 1) =>
    render(
      <MemoryRouter>
        <AutoCheck
          eventKey="2027test"
          matchKey="2027test_qm14"
          match={match}
          us={us}
          previewTo="?tab=plan"
        />
      </MemoryRouter>,
    );

  it("shows nothing when the event has no tracker file", () => {
    state.tracker = null;
    const { container } = mount();
    expect(container.textContent).toBe("");
  });

  it("shows nothing when we are not in the match", () => {
    state.tracker = data;
    const { container } = mount(999);
    expect(container.textContent).toBe("");
  });

  it("reads the choices saved for the match", () => {
    state.tracker = data;
    state.plans = [];
    mount();
    expect(screen.getByRole("status").textContent).toContain("do not cross");
    cleanup();
    state.plans = [
      {
        id: "2027test_qm14",
        eventKey: "2027test",
        matchId: "qm14",
        picks: clash,
      },
    ];
    mount();
    expect(screen.getByRole("status").textContent).toContain(
      "both start in Depot Trench",
    );
  });
});
