// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import bundled from "../../../assets/scout_config_default.json";
import type { EventMatch } from "../data/tbaEvent";
import { parseConfig } from "../scout/config";
import type { StatInput } from "../team/stats";
import { NearOpponents } from "./NearOpponents";
import type { Scouting } from "./near";
import { gridField, makeData, spot } from "./tracker.fixture";

afterEach(cleanup);

vi.mock("../auth/rolesContext", () => ({
  useRoles: () => ({ status: "loading" }),
}));

const eventKey = "2027test";
const fuel = (team: number, values: Record<number, number>) =>
  Object.entries(values).map(
    ([n, teleopFuelScored]): StatInput => ({
      id: `${team}-${n}`,
      matchKey: `${eventKey}_qm${n}`,
      fieldValues: { teleopFuelScored },
    }),
  );
const qm = (n: number, red: number[], blue: number[]): EventMatch => ({
  key: `${eventKey}_qm${n}`,
  level: "qm",
  red,
  blue,
  redScore: null,
  blueScore: null,
  winner: null,
});

const data = makeData(
  { 118: [], 254: [], 971: [] },
  { field: gridField() },
  {
    118: {
      defending: [
        { match: "qm5", target: "254", near2m: 0.36, oppZone: 0.57 },
        { match: "qm9", target: "971", near2m: 0.2, oppZone: 0.4 },
      ],
      defended: [{ match: "qm3", by: ["971"], near2m: 0.1 }],
      defHeat: { defending: [spot(12, 4, 3)] },
      row: { matches: 10, opp: 0.08 },
    },
    254: {},
  },
);
const scouting: Scouting = {
  config: parseConfig(bundled),
  eventKey,
  matches: [qm(5, [118, 1, 2], [254, 3, 4]), qm(3, [118, 1, 2], [971, 3, 4])],
  inputs: new Map([
    [254, fuel(254, { 1: 10, 2: 10, 3: 10, 4: 10, 5: 2 })],
    [118, fuel(118, { 1: 8, 2: 8, 4: 8, 3: 3 })],
  ]),
};

const view = (team: number, s: Scouting | null) =>
  render(
    <MemoryRouter>
      <NearOpponents data={data} team={team} scouting={s} />
    </MemoryRouter>,
  );

describe("NearOpponents", () => {
  it("says near opponents and possible defense, never defended", () => {
    view(118, scouting);
    expect(
      screen.getByRole("heading", {
        name: "Near opponents (possible defense)",
      }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Near an opponent for long stretches in 2 of 10 matches.",
      ),
    ).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/defended|good defen/i);
    expect(document.body.textContent).toMatch(/Spends 8% of its time/);
  });

  it("shows the opponent's points only where the schedule confirms them", () => {
    view(118, scouting);
    expect(screen.getByText(/Their points: 2, usual 10\./)).toBeTruthy();
    expect(screen.getAllByText(/No points comparison\./)).toHaveLength(1);
    expect(
      screen.getByText(
        /Those opponents scored 8 points below their usual \(our scouting, 1 match\)\./,
      ),
    ).toBeTruthy();
  });

  it("gives the team's own points when others were near it", () => {
    view(118, scouting);
    expect(screen.getByText(/most often 971 \(1\)/)).toBeTruthy();
    expect(
      screen.getByText(/Its own points were 5 points below its usual/),
    ).toBeTruthy();
  });

  it("draws where it was near opponents", () => {
    view(118, scouting);
    expect(
      screen.getByRole("img", { name: "Where team 118 was near opponents" }),
    ).toBeTruthy();
  });

  it("lists the records without scouting", () => {
    view(118, null);
    expect(screen.getAllByText(/No points comparison\./)).toHaveLength(2);
    expect(document.body.textContent).not.toMatch(/our scouting, /);
  });

  it("says so when no match was marked", () => {
    view(254, scouting);
    expect(
      screen.getByText("Not marked near an opponent in any matches."),
    ).toBeTruthy();
    expect(screen.getByText(/no opponent was marked near it/)).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
});
