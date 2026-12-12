// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AutoPreview, type AutoPreviewProps } from "./AutoPreview";
import type { Picks } from "./plan";
import { makeData, type RoutineSpec, run } from "./tracker.fixture";

afterEach(cleanup);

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
const once: RoutineSpec = { name: "one-off qm9", runs: [mid("qm9")] };

const data = makeData({
  1: [three("A", depot)],
  2: [three("A", depot), three("B", outpost)],
  3: [once],
  4: [three("A", depot)],
});
const match = { red: [1, 2, 3], blue: [4, 5, 6] };
const clash: Picks = { 2: { routine: "A", side: "depot" } };

function show(props: Partial<AutoPreviewProps> = {}) {
  const onPicks = vi.fn();
  render(
    <AutoPreview
      data={data}
      match={match}
      label="Q14"
      us={1}
      picks={{}}
      onPicks={onPicks}
      {...props}
    />,
  );
  return onPicks;
}

describe("AutoPreview", () => {
  it("draws the field and the robots that have tracker data", () => {
    show();
    const field = screen.getByRole("img", { name: "Auto preview for Q14" });
    expect(within(field as unknown as HTMLElement).getByText("1")).toBeTruthy();
    expect(within(field as unknown as HTMLElement).queryByText("5")).toBeNull();
  });

  it("lists our alliance first, then the opponents", () => {
    show();
    const heads = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent);
    expect(heads.indexOf("Our alliance, red")).toBeLessThan(
      heads.indexOf("Opponents, blue"),
    );
  });

  it("names the alliances when we are not playing", () => {
    show({ us: 999 });
    expect(screen.getByRole("heading", { name: "Red alliance" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Blue alliance" })).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Find the cleanest plan" }),
    ).toBeNull();
  });

  it("says a robot with no tracker data is not on the field", () => {
    show();
    expect(
      screen.getAllByText("No tracker data, so it is not on the field."),
    ).toHaveLength(2);
    expect(
      screen.getByText(
        "No tracker data for 5, 6, so they are not on the field.",
      ),
    ).toBeTruthy();
  });

  it("offers each routine with its runs and labels one seen once", () => {
    show();
    const select = screen.getByLabelText("2 routine") as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual([
      "Routine A, 3 runs",
      "Routine B, 3 runs",
    ]);
    expect(screen.getByText("Seen once")).toBeTruthy();
    expect(
      screen.getByText(/^0 of 1 completed|^1 of 1 completed/),
    ).toBeTruthy();
  });

  it("saves a routine picked by hand with a side it ran from", () => {
    const onPicks = show();
    fireEvent.change(screen.getByLabelText("2 routine"), {
      target: { value: "B" },
    });
    expect(onPicks).toHaveBeenCalledWith({
      2: { routine: "B", side: "outpost" },
    });
  });

  it("limits the side to the ones the routine ran from", () => {
    const onPicks = show({ picks: clash });
    const side = screen.getByRole("group", { name: "2 side" });
    const outpostChip = within(side).getByRole("button", {
      name: "Outpost",
    }) as HTMLButtonElement;
    expect(outpostChip.disabled).toBe(true);
    expect(
      within(side)
        .getByRole("button", { name: "Depot" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(outpostChip);
    expect(onPicks).not.toHaveBeenCalled();
  });

  it("keeps the other choices when one is made", () => {
    const onPicks = show({ picks: { 1: { routine: "A", side: "depot" } } });
    fireEvent.change(screen.getByLabelText("2 routine"), {
      target: { value: "B" },
    });
    expect(onPicks).toHaveBeenCalledWith({
      1: { routine: "A", side: "depot" },
      2: { routine: "B", side: "outpost" },
    });
  });

  it("lists our contacts and says when there are none", () => {
    show();
    expect(
      screen.getByText("None of our autos come within 0.9 m of each other."),
    ).toBeTruthy();
    cleanup();
    show({ picks: clash });
    expect(
      screen.getByText(/^1 and 2 both start in Depot Trench/),
    ).toBeTruthy();
  });

  it("finds the cleanest plan and saves it on request", () => {
    const onPicks = show({ picks: clash });
    expect(screen.queryByText("No clashes.")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Find the cleanest plan" }),
    );
    expect(screen.getByText("No clashes.")).toBeTruthy();
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Use this plan",
      })[0] as HTMLElement,
    );
    expect(onPicks).toHaveBeenCalledTimes(1);
    const saved = onPicks.mock.calls[0]?.[0] as Picks;
    expect(saved[2]).toEqual({ routine: "B", side: "outpost" });
    expect(saved[1]).toEqual({ routine: "A", side: "depot" });
  });

  it("offers a way back to the defaults only after a choice", () => {
    const onPicks = show({ picks: clash });
    fireEvent.click(
      screen.getByRole("button", { name: "Back to the defaults" }),
    );
    expect(onPicks).toHaveBeenCalledWith({});
    cleanup();
    show();
    expect(
      screen.queryByRole("button", { name: "Back to the defaults" }),
    ).toBeNull();
  });

  it("shows where the choices are saved and where the data comes from", () => {
    show({ delivery: <p>In the database</p> });
    expect(screen.getByText("In the database")).toBeTruthy();
    expect(
      screen.getByText("RobotTracker, Test Division 2027, built 2027-03-01"),
    ).toBeTruthy();
  });
});

describe("AutoPreview playback", () => {
  let frames = new Map<number, FrameRequestCallback>();
  let next = 0;
  beforeEach(() => {
    frames = new Map();
    next = 0;
    vi.spyOn(performance, "now").mockReturnValue(0);
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      frames.set(++next, cb);
      return next;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("plays, pauses and restarts", () => {
    show();
    const clock = () =>
      (document.querySelector("output") as HTMLElement).textContent;
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
    const due = [...frames.values()];
    frames.clear();
    act(() => {
      for (const cb of due) cb(2500);
    });
    expect(clock()).toBe("2.5 s");
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
    expect(frames.size).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Restart" }));
    expect(clock()).toBe("0.0 s");
  });

  it("moves with the scrubber", () => {
    show();
    fireEvent.change(screen.getByLabelText("Time in auto, in seconds"), {
      target: { value: "12.5" },
    });
    expect((document.querySelector("output") as HTMLElement).textContent).toBe(
      "12.5 s",
    );
  });

  it("moves a robot along its path", () => {
    show();
    const robot = () =>
      document
        .querySelector(".trk-robot")
        ?.parentElement?.getAttribute("transform");
    const start = robot();
    fireEvent.change(screen.getByLabelText("Time in auto, in seconds"), {
      target: { value: "5" },
    });
    expect(robot()).not.toBe(start);
  });
});
