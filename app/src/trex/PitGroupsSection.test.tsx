// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { myTeamStore } from "../now/myTeam";
import { PitGroupsSection, type TrexView } from "./PitGroupsSection";
import type { TraitDef } from "./traits";

const state = vi.hoisted(() => ({
  tables: {} as Record<string, unknown>,
  problem: null as string | null,
  traits: [] as TraitDef[],
  reports: [] as { trait: string }[],
  save: vi.fn(async (..._args: unknown[]) => undefined),
  saveTraits: vi.fn(
    async (_change: (l: TraitDef[]) => TraitDef[]) => null as string | null,
  ),
}));

vi.mock("../data/useTbaEvent", () => ({
  useTbaEvent: () => ({
    eventKey: "2027test",
    status: "ready",
    teams: [1111, 2222, 3333].map((number) => ({ number, nickname: "" })),
  }),
}));
vi.mock("../data/useCollections", () => ({
  useTrexReports: () => ({ items: state.reports, ready: true, failed: false }),
  usePitEntries: () => ({ items: [], ready: true, failed: false }),
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => [] }));
vi.mock("../announce/AnnounceSend", () => ({
  AnnounceSend: ({
    label,
    beforeOpen,
  }: {
    label: string;
    beforeOpen?: () => void;
  }) => (
    <button type="button" onClick={() => beforeOpen?.()}>
      {label}
    </button>
  ),
}));
vi.mock("./useAssignments", () => ({ useTrexTables: () => state.tables }));
vi.mock("./useTableEdits", () => ({
  useTableEdits: (base: Record<string, unknown>) => ({
    ...base,
    canSave: true,
    problem: state.problem,
    error: "",
    save: state.save,
    setTitle: vi.fn(),
  }),
}));
vi.mock("./useTraits", () => ({
  useTraitEdits: () => ({
    traits: state.traits,
    list: { traits: state.traits, saved: true },
    ready: true,
    failed: false,
    missing: false,
    canSave: true,
    save: state.saveTraits,
  }),
}));

const table = (columns: unknown[]) => ({
  title: "",
  columns,
  authorUid: "",
  authorName: "",
  updatedAt: "",
});

const trait = (key: string, label: string, retired = false): TraitDef => ({
  key,
  label,
  lookFor: "",
  retired,
});

const lastChange = () => {
  const call = state.saveTraits.mock.calls.at(-1);
  if (!call) throw new Error("No trait save");
  return call[0](state.traits);
};

function Host({ start }: { start: TrexView }) {
  const [view, setView] = useState<TrexView>(start);
  return <PitGroupsSection view={view} onView={setView} />;
}
const tree = (start: TrexView) => (
  <MemoryRouter>
    <Host start={start} />
  </MemoryRouter>
);
const show = (start: TrexView = "groups") => {
  const r = render(tree(start));
  return { ...r, again: () => r.rerender(tree(start)) };
};

beforeEach(() => {
  localStorage.clear();
  myTeamStore.reload();
  state.save.mockClear();
  state.saveTraits.mockReset();
  state.saveTraits.mockResolvedValue(null);
  state.reports = [];
  state.problem = null;
  state.traits = [trait("a", "Auton")];
  state.tables = {
    assignments: table([{ key: "a", name: "Auton", items: ["Ann"] }]),
    teamList: table([{ key: "t", name: "Auton", items: ["1111", "9999"] }]),
    ready: true,
    failed: false,
    missing: false,
  };
});
afterEach(cleanup);

describe("T-REx groups view", () => {
  it("shows the notice and no editor while the tables are held back", () => {
    state.problem =
      "Connect once to load the current assignments before editing.";
    show();
    expect(
      screen.getByText(
        "Connect once to load the current assignments before editing.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Edit traits" })).toBeNull();
  });

  it("names the teams no group owns and entries that are not event teams", () => {
    show();
    expect(screen.getByText("Not in any group: 2222, 3333.")).toBeTruthy();
    expect(
      screen.getByText("Auton: 9999 is not a team at this event."),
    ).toBeTruthy();
  });

  it("leaves our team out of the groups, the split and the unassigned list", () => {
    myTeamStore.set(2222);
    state.tables = {
      ...state.tables,
      teamList: table([{ key: "t", name: "Auton", items: ["1111", "2222"] }]),
    };
    show();
    expect(screen.getByText("Not in any group: 3333.")).toBeTruthy();
    expect(screen.getByText("Pit teams: 1111")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Split the event's teams evenly" }),
    );
    const [, change] = state.save.mock.calls[0] as [
      string,
      (c: unknown[]) => unknown[],
    ];
    expect(change([{ key: "t", name: "Auton", items: [] }])).toEqual([
      { key: "t", name: "Auton", items: ["1111", "3333"] },
    ]);
  });

  it("has the split, edit traits and pit status buttons, and Notify everyone", () => {
    show();
    expect(
      screen.getByRole("button", { name: "Split the event's teams evenly" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit traits" })).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Pit status" }).getAttribute("href"),
    ).toBe("/scout/pit");
    expect(
      screen.getByRole("button", { name: "Notify everyone" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /Add T-REx trait/ }),
    ).toBeNull();
  });

  it("deals the event's teams across the groups on request", () => {
    show();
    fireEvent.click(
      screen.getByRole("button", { name: "Split the event's teams evenly" }),
    );
    expect(state.save).toHaveBeenCalledTimes(1);
    const [kind, change] = state.save.mock.calls[0] as [
      string,
      (c: unknown[]) => unknown[],
    ];
    expect(kind).toBe("teamList");
    expect(change([{ key: "t", name: "Auton", items: [] }])).toEqual([
      { key: "t", name: "Auton", items: ["1111", "2222", "3333"] },
    ]);
  });

  it("shows only the dot, name, pit progress, members and teams on a card", () => {
    state.traits = [
      { ...trait("a", "Auton"), lookFor: "Watch the start" },
      trait("b", "Defense"),
    ];
    state.tables = {
      ...state.tables,
      assignments: table([
        { key: "a", name: "Auton", items: ["Ann", "Bo"] },
        { key: "b", name: "Defense", items: [] },
      ]),
      teamList: table([
        { key: "t", name: "Auton", items: ["1111", "9999"] },
        { key: "u", name: "Defense", items: [] },
      ]),
    };
    show();
    const cards = screen.getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    const first = cards[0] as HTMLElement;
    expect(within(first).getByRole("heading", { name: "Auton" })).toBeTruthy();
    expect(first.querySelector(".trait-badge")?.textContent).toBe("A");
    expect(within(first).getByText("0/1 pit done")).toBeTruthy();
    expect(within(first).getByText("Ann, Bo")).toBeTruthy();
    expect(within(first).getByText("Pit teams: 1111, 9999")).toBeTruthy();
    expect(
      within(cards[1] as HTMLElement).getByText("0/0 pit done"),
    ).toBeTruthy();
    expect(screen.queryByText("Look for")).toBeNull();
    expect(screen.queryByText("Watch the start")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /looks for and its rating guide/ }),
    ).toBeNull();
    expect(first.querySelector("svg")).toBeNull();
  });

  it("opens the group editor with scouters and teams only", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Edit Auton" }));
    expect(screen.getByLabelText("Scouter 1")).toBeTruthy();
    expect(screen.getByLabelText("Team 1")).toBeTruthy();
    expect(screen.queryByLabelText("Trait name")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Delete trait|Retire trait/ }),
    ).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByLabelText("Scouter 1")).toBeNull();
  });

  it("lists retired traits, and says where to restore them", () => {
    state.traits = [trait("a", "Auton"), trait("f", "Fuel", true)];
    state.reports = [{ trait: "f" }];
    show();
    expect(
      screen.getByText(
        /Retired traits \(no group\): Fuel \(1\)\. Restore them/,
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Restore Fuel" })).toBeNull();
  });

  it("saves a typed member before Notify everyone builds its message", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Edit Auton" }));
    const field = screen.getByLabelText("Scouter 1");
    (field as HTMLInputElement).focus();
    fireEvent.change(field, { target: { value: "Ann Lee" } });
    expect(state.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Notify everyone" }));
    expect(state.save).toHaveBeenCalledTimes(1);
    expect(state.save.mock.calls[0]?.[0]).toBe("assignments");
  });

  it("opens the traits view from Edit traits", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Edit traits" }));
    expect(screen.getByRole("region", { name: "Traits" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Pit status" })).toBeNull();
  });

  it("shows the lead's traits, not the built-in ones", () => {
    state.traits = [trait("x", "Climb")];
    state.tables = {
      ...state.tables,
      assignments: table([]),
      teamList: table([]),
    };
    show();
    expect(screen.getByRole("button", { name: "Edit Climb" })).toBeTruthy();
    expect(screen.queryByText("Autonomous")).toBeNull();
  });
});

describe("Traits and rating guide view", () => {
  beforeEach(() => {
    state.traits = [
      { ...trait("a", "Auton"), lookFor: "Watch the start" },
      {
        ...trait("b", "Defense"),
        anchors: { "1": "Slow", "5": "Fast" },
      },
      trait("f", "Fuel", true),
    ];
    state.tables = {
      ...state.tables,
      assignments: table([
        { key: "a", name: "Auton", items: ["Ann"] },
        { key: "b", name: "Defense", items: [] },
      ]),
      teamList: table([
        { key: "t", name: "Auton", items: [] },
        { key: "u", name: "Defense", items: [] },
      ]),
    };
  });

  const list = () => screen.getByRole("region", { name: "Traits" });
  const editor = (name: string) => screen.getByRole("form", { name });

  it("lists the active traits with their status, then Add trait, then the retired ones", () => {
    show("traits");
    const items = within(list()).getAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual([
      "AAutonLook for written, guide 0/3",
      "DDefenseNo look for yet, guide 2/3",
      "FFuelRetired, 0 reports kept",
    ]);
    const add = within(list()).getByRole("button", { name: "Add trait" });
    const retired = within(list()).getByRole("heading", {
      name: "Retired traits",
    });
    expect(
      add.compareDocumentPosition(retired) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Notify everyone" }),
    ).toBeTruthy();
  });

  it("opens the first trait's editor, with the name, summary and the 1, 3 and 5", () => {
    show("traits");
    const form = editor("Edit Auton");
    expect(within(form).getByLabelText("Name")).toHaveProperty(
      "value",
      "Auton",
    );
    expect(within(form).getByLabelText("Look for")).toHaveProperty(
      "value",
      "Watch the start",
    );
    for (const k of ["1", "3", "5"]) {
      expect(within(form).getByLabelText(`A ${k} looks like`)).toBeTruthy();
    }
    expect(
      within(form).getByRole("region", { name: "What scouts see" }),
    ).toBeTruthy();
    for (const name of ["Earlier", "Later", "Delete", "Save"]) {
      expect(within(form).getByRole("button", { name })).toBeTruthy();
    }
  });

  it("shows another trait's editor when it is picked", () => {
    show("traits");
    fireEvent.click(within(list()).getByRole("button", { name: /^Defense/ }));
    const form = editor("Edit Defense");
    expect(within(form).getByLabelText("A 1 looks like")).toHaveProperty(
      "value",
      "Slow",
    );
  });

  it("previews what scouts see as the lead types", () => {
    show("traits");
    const form = editor("Edit Auton");
    const preview = within(form).getByRole("region", {
      name: "What scouts see",
    });
    expect(within(preview).getByText("Watch the start")).toBeTruthy();
    expect(within(preview).queryByRole("list")).toBeNull();
    fireEvent.change(within(form).getByLabelText("A 5 looks like"), {
      target: { value: "Leaves with two" },
    });
    const rows = within(preview).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual(["5Leaves with two"]);
    expect(rows[0]?.getAttribute("data-on")).toBe("true");
  });

  it("warns past the suggested length and saves all of the text", async () => {
    show("traits");
    const form = editor("Edit Auton");
    const long = "y".repeat(300);
    fireEvent.change(within(form).getByLabelText("Look for"), {
      target: { value: long },
    });
    expect(within(form).getByText(/^300, past 280/)).toBeTruthy();
    fireEvent.change(within(form).getByLabelText("A 3 looks like"), {
      target: { value: "z".repeat(170) },
    });
    expect(within(form).getByText(/^170, past 160/)).toBeTruthy();
    fireEvent.click(within(form).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(state.saveTraits).toHaveBeenCalledTimes(1));
    const saved = lastChange()[0];
    expect(saved?.lookFor).toBe(long);
    expect(saved?.anchors?.["3"]).toBe("z".repeat(170));
  });

  it("renames in the same save and renames the group's columns", async () => {
    show("traits");
    const form = editor("Edit Auton");
    fireEvent.change(within(form).getByLabelText("Name"), {
      target: { value: "Autonomous" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(state.saveTraits).toHaveBeenCalledTimes(1));
    expect(lastChange()[0]).toMatchObject({ key: "a", label: "Autonomous" });
    await vi.waitFor(() => expect(state.save).toHaveBeenCalledTimes(2));
  });

  it("keeps the typed text and shows the problem when a save is refused", async () => {
    state.saveTraits.mockResolvedValueOnce("The notes for Auton are too long.");
    show("traits");
    const form = editor("Edit Auton");
    fireEvent.change(within(form).getByLabelText("Look for"), {
      target: { value: "typed text" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText("The notes for Auton are too long."),
    ).toBeTruthy();
    expect(within(form).getByLabelText("Look for")).toHaveProperty(
      "value",
      "typed text",
    );
  });

  it("does not overwrite typed text when new data arrives", () => {
    const { again } = show("traits");
    const field = () =>
      within(editor("Edit Auton")).getByLabelText(
        "Look for",
      ) as HTMLTextAreaElement;
    fireEvent.change(field(), { target: { value: "half a sent" } });
    state.traits = [
      { ...trait("a", "Auton"), lookFor: "A lead elsewhere wrote this" },
      ...state.traits.slice(1),
    ];
    again();
    expect(field().value).toBe("half a sent");
    expect(
      within(list()).getByText("Unsaved", { selector: ".trait-unsaved" }),
    ).toBeTruthy();
  });

  it("follows new data for a trait nobody is typing in", () => {
    const { again } = show("traits");
    state.traits = [
      { ...trait("a", "Auton"), lookFor: "Changed in the database" },
      ...state.traits.slice(1),
    ];
    again();
    expect(
      within(editor("Edit Auton")).getByLabelText("Look for"),
    ).toHaveProperty("value", "Changed in the database");
  });

  it("keeps typed text when another trait is picked and back", () => {
    show("traits");
    fireEvent.change(within(editor("Edit Auton")).getByLabelText("Look for"), {
      target: { value: "kept" },
    });
    fireEvent.click(within(list()).getByRole("button", { name: /^Defense/ }));
    fireEvent.click(within(list()).getByRole("button", { name: /^Auton/ }));
    expect(
      within(editor("Edit Auton")).getByLabelText("Look for"),
    ).toHaveProperty("value", "kept");
  });

  it("clears the unsaved mark once saved", async () => {
    show("traits");
    const form = editor("Edit Auton");
    fireEvent.change(within(form).getByLabelText("Look for"), {
      target: { value: "new" },
    });
    expect(screen.getByText(/Not saved yet: Auton\./)).toBeTruthy();
    fireEvent.click(within(form).getByRole("button", { name: "Save" }));
    await vi.waitFor(() =>
      expect(screen.queryByText(/Not saved yet/)).toBeNull(),
    );
  });

  it("moves a trait earlier or later, and disables the ends", async () => {
    show("traits");
    const first = editor("Edit Auton");
    expect(
      within(first).getByRole("button", { name: "Earlier" }),
    ).toHaveProperty("disabled", true);
    fireEvent.click(within(first).getByRole("button", { name: "Later" }));
    await vi.waitFor(() => expect(state.saveTraits).toHaveBeenCalledTimes(1));
    expect(lastChange().map((t) => t.key)).toEqual(["b", "a", "f"]);
    fireEvent.click(within(list()).getByRole("button", { name: /^Defense/ }));
    expect(
      within(editor("Edit Defense")).getByRole("button", { name: "Later" }),
    ).toHaveProperty("disabled", true);
  });

  it("retires a trait that has reports, keeping its columns", async () => {
    state.reports = [{ trait: "a" }, { trait: "a" }];
    show("traits");
    const form = editor("Edit Auton");
    fireEvent.click(within(form).getByRole("button", { name: "Retire" }));
    expect(screen.getByText(/Its 2 reports stay on team pages/)).toBeTruthy();
    fireEvent.click(within(form).getByRole("button", { name: "Retire" }));
    await vi.waitFor(() => expect(state.saveTraits).toHaveBeenCalledTimes(1));
    expect(lastChange()[0]?.retired).toBe(true);
    expect(state.save).not.toHaveBeenCalled();
  });

  it("deletes a trait with no reports along with its columns", async () => {
    show("traits");
    const form = editor("Edit Auton");
    fireEvent.click(within(form).getByRole("button", { name: "Delete" }));
    fireEvent.click(within(form).getByRole("button", { name: "Delete" }));
    await vi.waitFor(() => expect(state.saveTraits).toHaveBeenCalledTimes(1));
    expect(lastChange().map((t) => t.key)).toEqual(["b", "f"]);
    await vi.waitFor(() => expect(state.save).toHaveBeenCalledTimes(2));
  });

  it("restores a retired trait, and keeps its name fixed until then", async () => {
    show("traits");
    fireEvent.click(within(list()).getByRole("button", { name: /^Fuel/ }));
    const form = editor("Edit Fuel");
    expect(within(form).getByLabelText("Name")).toHaveProperty(
      "disabled",
      true,
    );
    expect(within(form).queryByRole("button", { name: "Earlier" })).toBeNull();
    fireEvent.click(within(form).getByRole("button", { name: "Restore" }));
    await vi.waitFor(() => expect(state.saveTraits).toHaveBeenCalledTimes(1));
    expect(lastChange().every((t) => !t.retired)).toBe(true);
  });

  it("adds a trait and opens its editor", async () => {
    state.saveTraits.mockImplementation(async (change) => {
      state.traits = change(state.traits);
      return null;
    });
    const { again } = show("traits");
    fireEvent.click(within(list()).getByRole("button", { name: "Add trait" }));
    fireEvent.change(screen.getByLabelText("New trait"), {
      target: { value: "Climb" },
    });
    fireEvent.click(
      within(list())
        .getAllByRole("button", { name: "Add trait" })
        .at(-1) as HTMLElement,
    );
    await vi.waitFor(() => expect(state.save).toHaveBeenCalledTimes(2));
    again();
    expect(screen.getByRole("form", { name: "Edit Climb" })).toBeTruthy();
  });
});
