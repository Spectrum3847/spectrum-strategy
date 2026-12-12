// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import type { QboxSummary } from "./log";
import { QboxCard } from "./QboxCard";

afterEach(cleanup);

const view = (summary: QboxSummary) =>
  render(
    <MemoryRouter>
      <QboxCard summary={summary} />
    </MemoryRouter>,
  );

const empty: QboxSummary = { visits: [], decided: 0, changed: 0, reasons: [] };

describe("QboxCard", () => {
  it("says where the visits come from when there are none", () => {
    view(empty);
    expect(screen.getByRole("heading", { name: "Question box" })).toBeTruthy();
    expect(screen.getByText(/No visits recorded/)).toBeTruthy();
  });

  it("shows visits, decided calls that changed, reasons and a row per match", () => {
    view({
      visits: [
        {
          key: "2027test_qm1",
          label: "Q1",
          about: ["Foul or penalty", "Card"],
          what: "Pin called late",
          outcome: "Changed",
        },
        {
          key: "2027test_qm2",
          label: "Q2",
          about: ["Foul or penalty"],
          what: "",
          outcome: "",
        },
        {
          key: "2027test_qm3",
          label: "Q3",
          about: [],
          what: "",
          outcome: "Waiting",
        },
      ],
      decided: 1,
      changed: 1,
      reasons: [
        ["Foul or penalty", 2],
        ["Card", 1],
      ],
    });
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("1 of 1")).toBeTruthy();
    const rows = screen.getAllByRole("listitem");
    expect(
      within(rows[0] as HTMLElement).getByText("Foul or penalty:"),
    ).toBeTruthy();
    const link = screen.getByRole("link", { name: "Q1" });
    expect(link.getAttribute("href")).toBe("/matches/2027test_qm1");
    expect(
      screen.getByText("Foul or penalty, Card. Pin called late"),
    ).toBeTruthy();
    expect(screen.getByText("Changed")).toBeTruthy();
    expect(screen.getByText("No outcome yet")).toBeTruthy();
    expect(screen.getByText("No details")).toBeTruthy();
  });

  it("says no call is decided while every visit waits", () => {
    view({
      visits: [
        {
          key: "2027test_qm1",
          label: "Q1",
          about: [],
          what: "",
          outcome: "Waiting",
        },
      ],
      decided: 0,
      changed: 0,
      reasons: [],
    });
    expect(screen.getByText(/No call decided yet/)).toBeTruthy();
    expect(screen.getByText(/visit\./)).toBeTruthy();
  });
});
