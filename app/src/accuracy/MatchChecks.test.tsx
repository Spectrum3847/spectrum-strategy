// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ready, setRoles } from "../auth/rolesMock";
import type { AllianceFuel } from "../data/tbaBreakdown";
import type { RescoutRequest } from "../rescout/model";

const state = vi.hoisted(() => ({
  entries: [] as unknown[],
  requests: [] as unknown[],
  saved: [] as unknown[],
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ status: "signed-in", uid: "u1", displayName: "Lead A" }),
}));
vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("../training/session", () => ({ useTrainingSession: () => null }));
vi.mock("../outbox/outbox", () => ({ dismissItem: () => undefined }));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => [] }));
vi.mock("../scout/ScoutForm", () => ({ DeliveryLine: () => null }));
vi.mock("../scout/ScoutData", async () => {
  const { parseConfig: parse } = await import("../scout/config");
  const config = parse({ title: "T", revision: 1, sections: [] });
  return { useScoutData: () => ({ config }) };
});
vi.mock("../corrections/useCorrectedEntries", () => ({
  useCorrectedEntries: () => ({
    items: state.entries,
    ready: true,
    failed: false,
    correctionsFailed: false,
  }),
}));
vi.mock("../rescout/useRescouts", () => ({
  useRescouts: () => ({
    items: state.requests,
    ready: true,
    settled: true,
    failed: false,
  }),
  saveRequest: (request: unknown) => {
    state.saved.push(request);
    return Promise.resolve();
  },
}));

import { MatchChecks } from "./MatchChecks";

const teams = [1001, 1002, 1003];

function load(matches: number) {
  const official: AllianceFuel[] = [];
  state.entries = [];
  for (let m = 1; m <= matches; m++) {
    const matchKey = `2027test_qm${m}`;
    official.push({
      matchKey,
      alliance: "red",
      teams,
      count: m === 1 ? 154 : 114,
      autoCount: 24,
      teleopCount: m === 1 ? 130 : 90,
    });
    teams.forEach((teamNumber, i) => {
      const off = m === 1 && i === 1;
      const fieldValues = {
        autoFuelScored: off ? 1 : 8,
        teleopFuelScored: off ? 2 : 30,
        robot: `R${i + 1}`,
      };
      const scoutName = `Scout ${"ABC"[i]}`;
      state.entries.push({
        id: `${m}-${teamNumber}`,
        tbaMatchKey: matchKey,
        teamNumber,
        fieldValues,
        rawValues: fieldValues,
        scoutName,
        scoutedByName: scoutName,
        scouterUid: `uid-${i}`,
        updatedAt: "2027-03-01T10:00:00.000Z",
      });
    });
  }
  return official;
}

const view = (official: AllianceFuel[]) =>
  render(
    <MemoryRouter>
      <MatchChecks eventKey="2027test" official={official} />
    </MemoryRouter>,
  );

const redo = { name: "Ask for a redo of team 1002 in Q1" };

beforeEach(() => {
  localStorage.clear();
  setRoles(ready("strategy"));
  state.requests = [];
  state.saved = [];
});
afterEach(cleanup);

describe("Matches to check", () => {
  it("says how many alliances it still needs", () => {
    view(load(3));
    expect(screen.getByText(/8 fully scouted.*\(3 so far\)/)).toBeTruthy();
  });

  it("asks the credited scout to redo the entry", async () => {
    view(load(10));
    expect(screen.getByText("Scout B's count looks far off.")).toBeTruthy();
    expect(
      screen.getByText("Alliance: 154 official, 79 scouted."),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", redo));
    await waitFor(() => expect(state.saved).toHaveLength(1));
    expect(state.saved[0]).toMatchObject({
      id: "2027test_qm1_R2",
      reason: "redo",
      replaceEntryId: "1-1002",
      teamNumber: 1002,
      scoutUid: "uid-1",
      scoutName: "Scout B",
    });
  });

  it("shows a request as asked while it is open", () => {
    const official = load(10);
    state.requests = [
      {
        reason: "redo",
        status: "open",
        matchKey: "2027test_qm1",
        station: "R2",
        replaceEntryId: "1-1002",
        createdAt: "2027-03-02T00:00:00.000Z",
      } as RescoutRequest,
    ];
    view(official);
    expect(screen.getByText("Asked for a redo.")).toBeTruthy();
    expect(screen.queryByRole("button", redo)).toBeNull();
  });

  it("keeps a row hidden after Looks fine", () => {
    const official = load(10);
    view(official);
    fireEvent.click(
      screen.getByRole("button", { name: "Looks fine: team 1002 in Q1" }),
    );
    expect(screen.getByText("Nothing stands out.")).toBeTruthy();
    cleanup();
    view(official);
    expect(screen.getByText("Nothing stands out.")).toBeTruthy();
  });
});
