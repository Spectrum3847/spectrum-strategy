// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TeamLook } from "./document";
import { useLookActions } from "./useLookActions";

const state = vi.hoisted(() => ({
  stored: Promise.resolve(true),
  deleted: [] as string[],
  writes: [] as string[],
}));

vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ uid: "u1", displayName: "Lead" }),
}));
vi.mock("../training/session", () => ({ isTraining: () => false }));
vi.mock("../outbox/outbox", () => ({
  enqueueWrite: async (path: string) => {
    state.writes.push(`set ${path}`);
    return "id";
  },
  enqueueDelete: async (path: string) => {
    state.writes.push(`delete ${path}`);
    return "id";
  },
  getOutbox: () => [],
  subscribeOutbox: () => () => undefined,
}));
vi.mock("../outbox/settled", () => ({
  whenInDatabase: () => state.stored,
}));
vi.mock("../photos/service", () => ({
  uploadPhoto: vi.fn(),
  deletePhoto: async (key: string) => {
    state.deleted.push(key);
    return true;
  },
}));
vi.mock("./importLook", async (importActual) => ({
  ...(await importActual<typeof import("./importLook")>()),
  prepareLook: async () => ({ keys: ["new1", "new2"], document: {} }),
}));

const look = (keys: string[]): TeamLook => ({
  id: "2027test_1111",
  eventKey: "2027test",
  teamNumber: 1111,
  w: 720,
  h: 540,
  bg: "#ffffff",
  photos: keys.map((key) => ({ key, az: 0, el: 0 })),
  turnDeg: 360,
  heightDeg: [0, 30],
  sourceCount: keys.length,
  bytes: 0,
  by: "Lead",
  updatedMs: 1,
});

const settle = () => act(() => new Promise((r) => setTimeout(r, 0)));

beforeEach(() => {
  state.deleted = [];
  state.writes = [];
});

describe("useLookActions", () => {
  it("removes the old photos once the replacement is in the database", async () => {
    state.stored = Promise.resolve(true);
    const { result } = renderHook(() => useLookActions("2027test", 1111));
    await act(() =>
      result.current.add(new File([], "x.zip"), look(["old1", "old2"])),
    );
    await settle();
    expect(state.writes).toEqual(["set teamLooks/2027test_1111"]);
    expect(state.deleted.sort()).toEqual(["old1", "old2"]);
    expect(result.current.work.state).toBe("done");
  });

  it("keeps every photo when the replacement is refused", async () => {
    state.stored = Promise.resolve(false);
    const { result } = renderHook(() => useLookActions("2027test", 1111));
    await act(() => result.current.add(new File([], "x.zip"), look(["old1"])));
    await settle();
    expect(state.deleted).toEqual([]);
  });

  it("removes the photos only after the delete is in the database", async () => {
    let land: (stored: boolean) => void = () => undefined;
    state.stored = new Promise((r) => {
      land = r;
    });
    const { result } = renderHook(() => useLookActions("2027test", 1111));
    await act(() => result.current.remove(look(["old1"])));
    expect(state.writes).toEqual(["delete teamLooks/2027test_1111"]);
    expect(state.deleted).toEqual([]);
    land(true);
    await settle();
    expect(state.deleted).toEqual(["old1"]);
  });
});
