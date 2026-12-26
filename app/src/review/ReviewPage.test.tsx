// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ready, setRoles } from "../auth/rolesMock";
import type { Correction } from "../data/corrections";
import type { EventEntry } from "../data/parse";
import { newRequest } from "../rescout/model";

const state = vi.hoisted(() => ({
  entries: [] as unknown[],
  corrections: [] as unknown[],
  saved: [] as Array<{ correction: Correction; label: string }>,
  requests: [] as unknown[],
  asked: [] as unknown[],
  shifts: null as unknown,
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ status: "signed-in", uid: "u1", displayName: "Lead A" }),
}));
vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("../accuracy/OfficialProvider", () => ({
  useCalibration: () => ({ official: [] }),
}));
vi.mock("../picks/usePickLists", () => ({
  usePickLists: () => ({ items: [], ready: true, failed: false }),
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => [] }));
vi.mock("../forms/ModeTabs", () => ({ ModeTabs: () => null }));
vi.mock("../scout/ScoutData", async () => {
  const { parseConfig: parse } = await import("../scout/config");
  const config = parse({
    title: "T",
    revision: 1,
    sections: [
      {
        name: "Auto",
        fields: [
          { code: "fuel", title: "Fuel", type: "counter" },
          {
            code: "robot",
            title: "Robot",
            type: "select",
            choices: { R1: "R1" },
          },
        ],
      },
    ],
  });
  const schedule = [
    {
      key: "2026test_qm4",
      compLevel: "qm",
      matchNumber: 4,
      red: [254, 971, 1678],
      blue: [118, 148, 330],
    },
  ];
  return {
    useScoutData: () => ({
      eventKey: "2026test",
      schedule,
      config,
      shifts: state.shifts,
    }),
  };
});
vi.mock("../data/entries", () => ({
  useEventEntries: () => ({ items: state.entries, ready: true, failed: false }),
}));
vi.mock("../data/useCorrections", () => ({
  useCorrections: () => ({
    items: state.corrections,
    ready: true,
    failed: false,
  }),
  saveCorrection: (correction: Correction, label: string) => {
    state.saved.push({ correction, label });
    return Promise.resolve();
  },
}));

vi.mock("../rescout/useRescouts", () => ({
  useRescouts: () => ({
    items: state.requests,
    ready: true,
    settled: true,
    failed: false,
  }),
  useAutoRescout: () => undefined,
  saveRequest: (request: unknown) => {
    state.asked.push(request);
    return Promise.resolve();
  },
}));

import { ReviewPage } from "./ReviewPage";

const entry = (id: string, team: number, at: string, name: string) =>
  ({
    id,
    tbaMatchKey: "2026test_qm4",
    teamNumber: team,
    fieldValues: { robot: "R1", fuel: 7 },
    updatedAt: at,
    scoutName: name,
    authorUid: `uid-${id}`,
  }) as unknown as EventEntry;

const view = () =>
  render(
    <MemoryRouter>
      <ReviewPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  state.entries = [];
  state.corrections = [];
  state.saved = [];
  state.requests = [];
  state.asked = [];
  state.shifts = null;
  setRoles(ready("strategy"));
});
afterEach(cleanup);

describe("Entries to review", () => {
  it("says so when there is nothing to review", () => {
    state.entries = [entry("a", 254, "2027-03-01T10:00:00.000Z", "Ann")];
    view();
    expect(
      screen.getByRole("heading", { name: "Entries to review" }),
    ).toBeTruthy();
    expect(screen.getByText(/Nothing to review/)).toBeTruthy();
  });

  it("keeps one copy and sets the others aside, with a history row", () => {
    state.entries = [
      entry("a", 254, "2027-03-01T10:00:00.000Z", "Ann"),
      entry("b", 254, "2027-03-01T10:05:00.000Z", "Bo"),
    ];
    view();
    expect(screen.getByText("Q4, R1")).toBeTruthy();
    expect(screen.getAllByText(/Fuel: 7/)).toHaveLength(2);
    const keep = screen.getAllByRole("button", { name: "Keep this one" });
    expect(keep).toHaveLength(2);
    fireEvent.click(keep[0] as HTMLElement);
    return vi.waitFor(() => {
      expect(state.saved).toHaveLength(1);
      const { correction } = state.saved[0] as (typeof state.saved)[number];
      expect(correction).toMatchObject({ id: "a", setAside: true });
      expect(correction.history[0]).toMatchObject({
        how: "review",
        field: "copy",
        from: "counted",
        to: "set aside",
      });
    });
  });

  it("offers the schedule's team and the entry's own team for a wrong team", () => {
    state.entries = [entry("a", 971, "2027-03-01T10:00:00.000Z", "Ann")];
    view();
    expect(
      screen.getAllByText(/The schedule has team 254 in R1/).length,
    ).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Keep team 971" }));
    return vi.waitFor(() => {
      expect(state.saved[0]?.correction).toMatchObject({
        id: "a",
        teamNumber: 971,
      });
    });
  });

  it("counts the entry for the schedule's team", () => {
    state.entries = [entry("a", 971, "2027-03-01T10:00:00.000Z", "Ann")];
    view();
    fireEvent.click(
      screen.getByRole("button", { name: "Count it for team 254" }),
    );
    return vi.waitFor(() => {
      expect(state.saved[0]?.correction).toMatchObject({ teamNumber: 254 });
      expect(state.saved[0]?.correction.history[0]).toMatchObject({
        field: "team",
        from: 971,
        to: 254,
      });
    });
  });

  it("lists set-aside copies and brings one back", () => {
    state.entries = [
      entry("a", 254, "2027-03-01T10:00:00.000Z", "Ann"),
      entry("b", 254, "2027-03-01T10:05:00.000Z", "Bo"),
    ];
    state.corrections = [
      {
        id: "b",
        kind: "match",
        eventKey: "2026test",
        fields: {},
        note: "",
        setAside: true,
        authorUid: "u1",
        authorDisplayName: "Lead A",
        history: [],
        updatedMs: 5,
      } satisfies Correction,
    ];
    view();
    expect(screen.getByRole("heading", { name: "Set aside" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Bring back" }));
    return vi.waitFor(() => {
      expect(state.saved[0]?.correction).toMatchObject({
        id: "b",
        setAside: false,
      });
      expect(state.saved[0]?.correction.updatedMs).toBeGreaterThan(5);
    });
  });

  it("shows no actions to an account that cannot correct", () => {
    setRoles(ready("scouter"));
    state.entries = [entry("a", 971, "2027-03-01T10:00:00.000Z", "Ann")];
    view();
    expect(screen.queryByRole("button", { name: /Keep team/ })).toBeNull();
    expect(screen.getByText("Ann")).toBeTruthy();
  });
});

describe("a suggested copy", () => {
  const grid = {
    roster: [
      { uid: "", name: "Scout A" },
      { uid: "", name: "Scout B" },
    ],
    rotations: ["R1", "B1"].map((station) => ({
      uid: "",
      blocks: [{ startMatch: 1, endMatch: 9, station }],
    })),
    colors: new Map(),
    texts: new Map(),
  };
  const copies = (fuel: number) => [
    entry("a", 254, "2027-03-01T10:00:00.000Z", "Scout A"),
    {
      ...entry("b", 254, "2027-03-01T10:05:00.000Z", "Scout B"),
      fieldValues: { robot: "R1", autoFuelScored: fuel },
    },
  ];

  it("asks for a rescout in one tap, and takes it back", async () => {
    state.shifts = grid;
    state.entries = copies(0).map((e) => ({
      ...e,
      fieldValues: { robot: "R1", teleopFuelScored: 40 },
    }));
    view();
    expect(screen.getByText("Clear")).toBeTruthy();
    expect(screen.getByText(/on shift at Blue 1, not here/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Keep this one, ask Scout B to rescout Blue 1",
      }),
    );
    await vi.waitFor(() => expect(state.asked).toHaveLength(1));
    expect(state.saved[0]?.correction).toMatchObject({
      id: "b",
      setAside: true,
    });
    expect(state.asked[0]).toMatchObject({
      station: "B1",
      teamNumber: 118,
      reason: "missed",
      status: "open",
    });
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(state.asked).toHaveLength(2));
    expect(state.saved[1]?.correction).toMatchObject({
      id: "b",
      setAside: false,
    });
    expect(state.asked[1]).toMatchObject({ status: "cancelled" });
  });

  it("moves the other copy in one tap, and moves it back", async () => {
    state.shifts = grid;
    state.entries = [
      {
        ...copies(0)[0],
        fieldValues: { robot: "R1", teleopFuelScored: 40 },
      },
      {
        ...copies(0)[1],
        fieldValues: { robot: "R1", teleopFuelScored: 2 },
      },
    ];
    view();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Keep this one, move the other to Q4 Blue 1",
      }),
    );
    const undo = await screen.findByRole("button", { name: "Undo" });
    expect(state.saved[0]?.correction).toMatchObject({
      id: "b",
      station: "B1",
      teamNumber: 118,
    });
    expect(state.saved[0]?.correction.matchKey).toBeUndefined();
    fireEvent.click(undo);
    await vi.waitFor(() => expect(state.saved).toHaveLength(2));
    const back = state.saved[1]?.correction;
    expect(back?.station).toBeUndefined();
    expect(back?.teamNumber).toBeUndefined();
  });
});

describe("rescouts asked", () => {
  it("lists who was asked and cancels", async () => {
    state.requests = [
      newRequest(
        {
          eventKey: "2026test",
          matchKey: "2026test_qm4",
          station: "B1",
          teamNumber: 118,
          reason: "missed",
          scoutName: "Scout B",
        },
        null,
        { uid: "u1", displayName: "Lead A" },
        Date.parse("2027-03-01T15:00:00.000Z"),
      ),
    ];
    view();
    expect(screen.getByText("Rescouts asked")).toBeTruthy();
    expect(screen.getByText("Scout B")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Cancel rescout of team 118" }),
    );
    await vi.waitFor(() =>
      expect(state.asked).toMatchObject([{ status: "cancelled" }]),
    );
  });
});
