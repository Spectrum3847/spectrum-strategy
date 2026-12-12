// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StartHints } from "./StartHints";
import { makeData, run } from "./tracker.fixture";

afterEach(cleanup);

const state = vi.hoisted(() => ({
  tracker: null as unknown,
  plans: [] as unknown[],
  listening: 0,
}));
vi.mock("./useTracker", () => ({ useTracker: () => state.tracker }));
vi.mock("./useAutoPlans", () => ({
  useAutoPlans: () => {
    state.listening += 1;
    return { items: state.plans, ready: true, failed: false };
  },
}));

const data = makeData({
  1: [
    {
      name: "A",
      runs: [
        run("qm1", "depot", "Depot Trench", [2, 7], [8, 7]),
        run("qm2", "depot", "Depot Trench", [2, 7], [8, 7]),
      ],
    },
  ],
});
const props = {
  eventKey: "2027test",
  matchKey: "2027test_qm5",
  match: { red: [1, 2, 3], blue: [4, 5, 6] },
  ours: "red" as const,
  options: ["Depot Trench"],
};
const show = () =>
  render(
    <StartHints {...props}>
      {(hints) => <p>{hints.get(1)?.start ?? "no hint"}</p>}
    </StartHints>,
  );

describe("StartHints", () => {
  it("gives no hints and opens no listener for an event without tracker data", () => {
    state.tracker = null;
    state.listening = 0;
    show();
    expect(screen.getByText("no hint")).toBeTruthy();
    expect(state.listening).toBe(0);
  });

  it("gives the tracker plan's start spot for our robot", () => {
    state.tracker = data;
    show();
    expect(screen.getByText("Depot Trench")).toBeTruthy();
  });
});
