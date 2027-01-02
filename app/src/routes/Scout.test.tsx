// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parseConfig } from "../scout/config";
import { Scout } from "./Scout";

const config = parseConfig({
  title: "T",
  revision: 1,
  sections: [
    {
      name: "Pre",
      fields: [{ code: "scouter", title: "scouter", type: "text" }],
    },
  ],
});
let eventKey = "";

vi.mock("../scout/ScoutData", () => ({
  useScoutData: () => ({
    config,
    eventKey,
    schedule: [],
    scheduleStatus: "none",
    entries: [],
    shifts: null,
  }),
}));
vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ uid: "u1", displayName: "Sam Scout" }),
}));
vi.mock("../announce/AnnounceBanner", () => ({ AnnounceBanner: () => null }));
vi.mock("../forms/ModeTabs", () => ({ ModeTabs: () => null }));
vi.mock("../forms/deleteEntry", () => ({ useCanDelete: () => false }));
vi.mock("../data/useCollections", () => ({
  useFormConfig: () => config,
  usePitEntries: () => ({ items: [] }),
}));
vi.mock("../data/useCorrections", () => ({
  useCorrections: () => ({ items: [] }),
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => [] }));
vi.mock("../rescout/useRescouts", () => ({
  useRescouts: () => ({ items: [] }),
}));
vi.mock("../rescout/RescoutCard", () => ({ RescoutCard: () => null }));
vi.mock("../scout/useAccuracyAlerts", () => ({
  useAccuracyAlerts: () => ({ alerts: [], dismiss: async () => undefined }),
}));
vi.mock("../scout/persist", () => ({
  deliveryFrom: () => () => undefined,
  persistEntry: async () => undefined,
  removeEntry: async () => undefined,
  persistSkip: async () => undefined,
  removeSkip: async () => undefined,
  skipDeliveryFrom: () => () => undefined,
}));
vi.mock("react-router", () => ({ useNavigate: () => () => undefined }));

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = vi.fn();
});
afterEach(cleanup);

const scouter = () => screen.getByLabelText<HTMLInputElement>("scouter");
const kept = () => screen.queryByText(/half-filled form is kept for 2027aaa/);

it("keeps a half-filled form with its event", () => {
  eventKey = "2027aaa";
  const view = render(<Scout />);
  fireEvent.change(scouter(), { target: { value: "Sam" } });
  expect(kept()).toBeNull();

  eventKey = "2027bbb";
  view.rerender(<Scout />);
  expect(scouter().value).toBe("");
  expect(kept()).not.toBeNull();

  eventKey = "2027aaa";
  view.rerender(<Scout />);
  expect(scouter().value).toBe("Sam");
  expect(kept()).toBeNull();
});
