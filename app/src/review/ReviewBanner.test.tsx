// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ready, setRoles } from "../auth/rolesMock";

const state = vi.hoisted(() => ({
  eventKey: "2027test",
  items: [] as unknown[],
  ready: true,
}));

vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("../scout/ScoutData", () => ({
  useScoutData: () => ({ eventKey: state.eventKey, schedule: [] }),
}));
vi.mock("../data/entries", () => ({
  useEventEntries: () => ({
    items: state.items,
    ready: state.ready,
    failed: false,
  }),
}));
vi.mock("../data/useCorrections", () => ({
  useCorrections: () => ({ items: [], ready: true, failed: false }),
}));

vi.mock("../rescout/useRescouts", () => ({
  useRescouts: () => ({ items: [], ready: true, settled: true, failed: false }),
  useAutoRescout: () => undefined,
}));

import { ReviewBanner } from "./ReviewBanner";

const copy = (id: string) => ({
  id,
  tbaMatchKey: "2027test_qm4",
  teamNumber: 254,
  fieldValues: { robot: "R1" },
  updatedAt: "2027-03-01T10:00:00.000Z",
  scoutName: id,
});

const view = () =>
  render(
    <MemoryRouter>
      <ReviewBanner />
    </MemoryRouter>,
  );

beforeEach(() => {
  state.eventKey = "2027test";
  state.items = [copy("a"), copy("b")];
  state.ready = true;
  setRoles(ready("strategy"));
});
afterEach(cleanup);

describe("review banner", () => {
  it("tells a lead how many entries need review and links to the page", () => {
    view();
    expect(screen.getByText("2 entries need review")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Review" }).getAttribute("href"),
    ).toBe("/scout/review");
  });

  it("stays away from scouts, from an empty list, and without an event", () => {
    setRoles(ready("scouter"));
    view();
    expect(screen.queryByRole("link", { name: "Review" })).toBeNull();
    cleanup();
    setRoles(ready("strategy"));
    state.items = [copy("a")];
    view();
    expect(screen.queryByRole("link", { name: "Review" })).toBeNull();
    cleanup();
    state.items = [copy("a"), copy("b")];
    state.eventKey = "";
    view();
    expect(screen.queryByRole("link", { name: "Review" })).toBeNull();
  });
});
