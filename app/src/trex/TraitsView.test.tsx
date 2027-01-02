// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ready, setRoles } from "../auth/rolesMock";
import { parseAssignments, parseTeamList } from "./assignments";
import { TraitsView } from "./TraitsView";
import { saves, setTraits } from "./traitsMock";

const state = vi.hoisted(() => ({
  tables: {} as Record<string, unknown>,
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ status: "signed-in", uid: "u1", displayName: "Scout A" }),
}));
vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("../data/useTbaEvent", () => ({
  useTbaEvent: () => ({
    eventKey: "2027test",
    status: "ready",
    teams: [],
  }),
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => [] }));
vi.mock("../announce/AnnounceSend", () => ({
  AnnounceSend: ({ label }: { label: string }) => (
    <button type="button">{label}</button>
  ),
}));
vi.mock("./useAssignments", () => ({ useTrexTables: () => state.tables }));
vi.mock("./useTraits", () =>
  import("./traitsMock").then((m) => m.traitsModule),
);

const show = () =>
  render(
    <MemoryRouter>
      <TraitsView />
    </MemoryRouter>,
  );

beforeEach(() => {
  setRoles(ready("scouter"));
  saves.length = 0;
  setTraits([
    { key: "a", label: "Alpha", lookFor: "Watch the arm", retired: false },
    { key: "b", label: "Beta", lookFor: "", retired: false },
    {
      key: "c",
      label: "Gamma",
      lookFor: "Count cycles",
      anchors: { "1": "Misses most", "5": "Never misses" },
      retired: false,
    },
    { key: "d", label: "Delta", lookFor: "Old", retired: true },
  ]);
  state.tables = {
    assignments: parseAssignments({
      columns: [{ key: "x", name: "Gamma", names: ["Scout A"] }],
    }),
    teamList: parseTeamList({
      columns: [{ key: "y", name: "Gamma", teams: ["1111", "oops"] }],
    }),
    ready: true,
    failed: false,
    missing: false,
  };
});
afterEach(cleanup);

describe("TraitsView", () => {
  it("makes the scout's own trait a spotlight with what to look for", () => {
    show();
    const spot = screen.getByRole("region", {
      name: "Your T-REx trait, Gamma",
    });
    expect(within(spot).getByText("Your T-REx trait")).toBeTruthy();
    expect(within(spot).getByText("Count cycles")).toBeTruthy();
    expect(within(spot).getByText("Look for:")).toBeTruthy();
    expect(within(spot).getByRole("link", { name: "New report" })).toBeTruthy();
    expect(
      within(spot).getByRole("link", { name: "Our pit teams" }),
    ).toBeTruthy();
    expect(within(spot).getByText(/oops/)).toBeTruthy();
  });

  it("has no spotlight for a scout in no group", () => {
    state.tables = {
      ...state.tables,
      assignments: parseAssignments({ columns: [] }),
    };
    show();
    expect(
      screen.queryByRole("region", { name: /Your T-REx trait/ }),
    ).toBeNull();
  });

  it("lists every active trait, yours first, with the written count", () => {
    show();
    const tiles = screen.getAllByRole("heading", { level: 3 });
    expect(tiles.map((h) => h.textContent)).toEqual([
      "GammaYours",
      "Alpha",
      "Beta",
    ]);
    expect(screen.getByText("2/3 written")).toBeTruthy();
    expect(screen.queryByText("Delta")).toBeNull();
  });

  it("marks a trait with no text as not written yet", () => {
    show();
    const tile = screen.getByRole("heading", { name: "Beta" }).closest("li");
    expect(tile?.getAttribute("data-empty")).toBe("true");
    expect(
      within(tile as HTMLElement).getByText("Not written yet"),
    ).toBeTruthy();
  });

  it("shows the rating guide in the spotlight, and a note on the tile", () => {
    show();
    const spot = screen.getByRole("region", {
      name: "Your T-REx trait, Gamma",
    });
    const rows = within(spot).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([
      "1Misses most",
      "5Never misses",
    ]);
    expect(rows.every((r) => r.getAttribute("data-on") === "false")).toBe(true);
    const tile = screen
      .getByRole("heading", { level: 3, name: /^Gamma/ })
      .closest("li");
    expect(
      within(tile as HTMLElement).getByText(
        /Has a rating guide: what a 1, 5 look like/,
      ),
    ).toBeTruthy();
    const plain = screen.getByRole("heading", { name: "Alpha" }).closest("li");
    expect(within(plain as HTMLElement).queryByText(/rating guide/)).toBeNull();
  });

  it("gives a scout no way to edit, and has no Notify button", () => {
    show();
    expect(screen.queryByRole("button", { name: /^Edit what/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Edit traits/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Notify" })).toBeNull();
  });

  it("sends a lead to the traits view to edit, and never edits in place", () => {
    setRoles(ready("strategy"));
    show();
    const link = screen.getByRole("link", { name: /Edit traits/ });
    expect(link.getAttribute("href")).toBe("/schedule?trex=traits");
    expect(screen.queryByRole("button", { name: "Notify" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(saves).toHaveLength(0);
  });

  it("shows no Show more button on a short description", () => {
    show();
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("cuts a long description to four lines with a Show more button", () => {
    setTraits([
      {
        key: "a",
        label: "Alpha",
        lookFor: `${"w".repeat(200)}`,
        retired: false,
      },
      {
        key: "b",
        label: "Beta",
        lookFor: "one\ntwo\nthree\nfour\nfive",
        retired: false,
      },
    ]);
    show();
    const buttons = screen.getAllByRole("button", { name: "Show more" });
    expect(buttons).toHaveLength(2);
    const text = document.getElementById(
      buttons[0]?.getAttribute("aria-controls") ?? "",
    );
    expect(buttons[0]?.getAttribute("aria-expanded")).toBe("false");
    expect(text?.getAttribute("data-clamped")).toBe("true");
    fireEvent.click(buttons[0] as HTMLElement);
    const less = screen.getByRole("button", { name: "Show less" });
    expect(less.getAttribute("aria-expanded")).toBe("true");
    expect(text?.getAttribute("data-clamped")).toBe("false");
    fireEvent.click(less);
    expect(text?.getAttribute("data-clamped")).toBe("true");
  });
});
