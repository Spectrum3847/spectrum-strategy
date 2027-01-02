// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCheck, type Called } from "./predictionCheck";

const state = vi.hoisted(() => ({
  ready: true,
  checks: {} as Record<string, unknown>,
}));

vi.mock("./usePredictionCheck", () => ({
  usePredictionCheck: () => ({
    ready: state.ready,
    checks: state.checks,
    firstWithMatches: "tba",
  }),
}));

import { PredictionLine } from "./PredictionLine";

const called = (n: number): Called => ({
  key: `2027test_qm${n}`,
  red: [1111, 2222, 3333],
  blue: [4444, 5555, 6666],
  redScore: 60,
  blueScore: 40,
  redWin: 0.8,
  predRed: 50,
  predBlue: 40,
});

const view = () =>
  render(
    <MemoryRouter>
      <PredictionLine />
    </MemoryRouter>,
  );

beforeEach(() => {
  state.ready = true;
  state.checks = { tba: buildCheck([], null) };
});
afterEach(cleanup);

describe("prediction line", () => {
  it("keeps its line before a prediction can be checked", () => {
    view();
    const line = screen.getByText(
      "Predictions: checked once a match is played.",
    );
    expect(line.className).toContain("pred-line");
    expect(screen.getByRole("link", { name: "Prediction check" })).toBeTruthy();
  });

  it("shows the same line shape while the data loads", () => {
    state.ready = false;
    state.checks = { tba: buildCheck([called(1)], null) };
    const loading = view();
    const text = screen.getByText("Checking the predictions.");
    const className = text.className;
    expect(screen.getByRole("link", { name: "Prediction check" })).toBeTruthy();
    loading.unmount();
    state.ready = true;
    view();
    const loaded = screen.getByText(/too early to judge/);
    expect(loaded.className).toBe(className);
    expect(loaded.className).toContain("pred-line");
    expect(screen.getByRole("link", { name: "Prediction check" })).toBeTruthy();
  });

  it("says too early below ten matches", () => {
    state.checks = { tba: buildCheck([called(1)], null) };
    view();
    expect(
      screen.getByText(/too early to judge, 1 played and 10 needed/),
    ).toBeTruthy();
  });

  it("gives the record and links to the check", () => {
    state.checks = {
      tba: buildCheck(
        Array.from({ length: 10 }, (_, i) => called(i + 1)),
        null,
      ),
    };
    view();
    expect(
      screen.getByText(
        /the favourite won 10 of 10 \(100%\), scores off by 5 points/,
      ),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Prediction check" })
        .getAttribute("href"),
    ).toBe("/scout/accuracy/predictions");
  });
});
