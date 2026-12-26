// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseConfig } from "../scout/config";
import type { SavedEntry } from "../scout/local";
import { ScoutForm } from "../scout/ScoutForm";
import { mockScoutConfig } from "./mockGame";

const config = parseConfig(mockScoutConfig);
const schedule = [
  {
    key: "2027mock_qm1",
    compLevel: "qm",
    matchNumber: 1,
    red: [1111, 2222, 3333],
    blue: [4444, 5555, 6666],
  },
];

let persisted: { doc: Record<string, unknown>; entry: SavedEntry }[] = [];

beforeEach(() => {
  localStorage.clear();
  persisted = [];
  window.scrollTo = vi.fn();
  render(
    <ScoutForm
      config={config}
      schedule={schedule}
      eventKey="2027mock"
      deviceStation="R1"
      author={{ uid: "u1", displayName: "Sam Scout" }}
      online
      saved={[]}
      deliveryOf={() => ({ status: "sending" })}
      persist={async (doc, entry) => {
        persisted.push({ doc, entry });
      }}
      onStation={() => undefined}
    />,
  );
});
afterEach(cleanup);

const step = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const yes = (field: string) =>
  fireEvent.click(
    within(screen.getByRole("group", { name: field })).getByRole("button", {
      name: "Yes",
    }),
  );
const no = (field: string) =>
  fireEvent.click(
    within(screen.getByRole("group", { name: field })).getByRole("button", {
      name: "No",
    }),
  );

describe("the match form under SEED SYNERGY", () => {
  it("shows the defense rating on the game's own scale", () => {
    step("Teleop");
    expect(screen.queryByLabelText("Defense effectiveness")).toBeNull();
    yes("Played defense");
    const slider = screen.getByLabelText("Defense effectiveness");
    expect(slider.getAttribute("max")).toBe("3");
    expect(screen.getByText("0 / 3")).toBeTruthy();
  });

  it("saves no rating after Played defense was cleared", async () => {
    fireEvent.change(screen.getByLabelText("Scouter name"), {
      target: { value: "Sam" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^1111,/ }));
    step("Teleop");
    yes("Played defense");
    fireEvent.change(screen.getByLabelText("Defense effectiveness"), {
      target: { value: "2" },
    });
    no("Played defense");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Team 1111 saved")).toBeTruthy();
    const values = persisted[0]?.doc.fieldValues as Record<string, unknown>;
    expect(values.playedDefense).toBe(false);
    expect(values).not.toHaveProperty("defenseRating");
  });
});
