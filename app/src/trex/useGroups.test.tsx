// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TraitDef } from "./traits";
import { useGroups } from "./useGroups";

const state = vi.hoisted(() => ({
  online: true,
  tables: {} as Record<string, unknown>,
  reports: { items: [] as { trait: string }[], ready: true, failed: false },
  traits: [] as TraitDef[],
  deletedKeys: [] as string[],
  traitSave: vi.fn(),
  enqueue: vi.fn(async (..._args: unknown[]) => undefined),
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ status: "signed-in", uid: "u1", displayName: "Lead" }),
}));
vi.mock("../ui/useOnline", () => ({ useOnline: () => state.online }));
vi.mock("../outbox/outbox", () => ({
  enqueueWrite: (...args: unknown[]) => state.enqueue(...args),
}));
vi.mock("../data/useCollections", () => ({
  useTrexReports: () => state.reports,
}));
vi.mock("./useAssignments", () => ({ useTrexTables: () => state.tables }));
vi.mock("./useTraits", () => ({
  useTraitEdits: () => ({
    traits: state.traits,
    save: async (
      change: (l: TraitDef[], deleted: readonly string[]) => TraitDef[],
    ) => {
      state.traitSave(change(state.traits, state.deletedKeys));
      return null;
    },
  }),
}));

const trait = (key: string, label: string): TraitDef => ({
  key,
  label,
  lookFor: "",
  retired: false,
});

const table = (columns: unknown[]) => ({
  title: "",
  columns,
  authorUid: "",
  authorName: "",
  updatedAt: "",
});

const tablesState = (over: Record<string, unknown> = {}) => ({
  assignments: table([{ key: "a", name: "Auton", items: ["Ann"] }]),
  teamList: table([{ key: "t", name: "Auton", items: ["1111"] }]),
  ready: true,
  failed: false,
  missing: false,
  someMissing: false,
  ...over,
});

const connect = "Connect once to load the current assignments before editing.";

beforeEach(() => {
  state.online = true;
  state.tables = tablesState();
  state.reports = { items: [], ready: true, failed: false };
  state.traits = [trait("a", "Auton"), trait("b", "Endgame")];
  state.deletedKeys = [];
  state.traitSave.mockClear();
  state.enqueue.mockClear();
});
afterEach(cleanup);

const setup = () => renderHook(() => useGroups());

describe("group edits before the tables have loaded", () => {
  it("adds nothing offline while one table was never loaded", async () => {
    state.online = false;
    state.tables = tablesState({ someMissing: true });
    const { result } = setup();
    let key: string | null = "";
    await act(async () => {
      key = await result.current.actions.add("Defense");
    });
    expect(key).toBeNull();
    expect(state.traitSave).not.toHaveBeenCalled();
    expect(state.enqueue).not.toHaveBeenCalled();
    expect(result.current.error).toBe(connect);
  });

  it("blocks a rename that would write the columns", async () => {
    state.online = false;
    state.tables = tablesState({ someMissing: true });
    const { result } = setup();
    const section = result.current.sections[0];
    if (!section) throw new Error("No section");
    await act(async () => {
      await result.current.actions.saveTrait(section, "a", {
        label: "Autonomous",
        lookFor: "",
        anchors: {},
      });
    });
    expect(state.traitSave).not.toHaveBeenCalled();
    expect(state.enqueue).not.toHaveBeenCalled();
    expect(result.current.error).toBe(connect);
  });

  it("still saves a guide edit, which writes no table", async () => {
    state.online = false;
    state.tables = tablesState({ someMissing: true });
    const { result } = setup();
    const section = result.current.sections[0];
    if (!section) throw new Error("No section");
    await act(async () => {
      await result.current.actions.saveTrait(section, "a", {
        label: "Auton",
        lookFor: "Starts",
        anchors: {},
      });
    });
    expect(state.traitSave).toHaveBeenCalledOnce();
    expect(state.enqueue).not.toHaveBeenCalled();
  });

  it("blocks a column edit that goes straight to a table", async () => {
    state.tables = tablesState({ ready: false });
    const { result } = setup();
    await act(async () => {
      await result.current.edits.save("assignments", (c) => c);
    });
    expect(state.enqueue).not.toHaveBeenCalled();
    expect(result.current.edits.problem).toMatch(/still loading/);
    expect(result.current.error).toMatch(/still loading/);
  });

  it("blocks after a failed read", async () => {
    state.tables = tablesState({ failed: true });
    const { result } = setup();
    await act(async () => {
      await result.current.edits.setTitle("Event");
    });
    expect(state.enqueue).not.toHaveBeenCalled();
    expect(result.current.error).toMatch(/Could not read/);
  });

  it("writes both tables once they loaded, even when one is truly missing online", async () => {
    state.tables = tablesState({ someMissing: true });
    const { result } = setup();
    let key: string | null = null;
    await act(async () => {
      key = await result.current.actions.add("Defense");
    });
    expect(key).toBe("defense");
    await waitFor(() => expect(state.enqueue).toHaveBeenCalledTimes(2));
    expect(result.current.error).toBe("");
  });
});

describe("retire or delete", () => {
  const removeB = async (result: { current: ReturnType<typeof useGroups> }) => {
    const section = result.current.sections.find((s) => s.trait === "b");
    if (!section) throw new Error("No section");
    await act(async () => {
      await result.current.actions.remove(section);
    });
  };
  const saved = () => state.traitSave.mock.calls.at(-1)?.[0] as TraitDef[];

  it("deletes a trait with no reports once the reports have loaded", async () => {
    const { result } = setup();
    expect(result.current.deletable("b")).toBe(true);
    await removeB(result);
    expect(saved().map((t) => t.key)).toEqual(["a"]);
  });

  it("retires a trait that has reports", async () => {
    state.reports = { items: [{ trait: "b" }], ready: true, failed: false };
    const { result } = setup();
    expect(result.current.deletable("b")).toBe(false);
    await removeB(result);
    expect(saved().find((t) => t.key === "b")?.retired).toBe(true);
  });

  it("retires while the reports are still loading", async () => {
    state.reports = { items: [], ready: false, failed: false };
    const { result } = setup();
    expect(result.current.deletable("b")).toBe(false);
    await removeB(result);
    expect(saved().find((t) => t.key === "b")?.retired).toBe(true);
  });

  it("retires when the reports could not be read", async () => {
    state.reports = { items: [], ready: true, failed: true };
    const { result } = setup();
    expect(result.current.deletable("b")).toBe(false);
    await removeB(result);
    expect(saved().find((t) => t.key === "b")?.retired).toBe(true);
  });

  it("never gives a new trait the key of a deleted one", async () => {
    state.traits = [trait("a", "Auton")];
    state.deletedKeys = ["defense"];
    const { result } = setup();
    await act(async () => {
      await result.current.actions.add("Defense");
    });
    expect(saved().map((t) => t.key)).toEqual(["a", "defense2"]);
  });
});
