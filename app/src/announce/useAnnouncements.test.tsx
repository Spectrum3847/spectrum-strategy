// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setRoles } from "../auth/rolesMock";
import { recentGeneral, recentMine, useInbox } from "./useAnnouncements";

interface Watch {
  clauses: unknown[];
  onNext(snap: unknown): void;
  onError(error: unknown): void;
  stop: ReturnType<typeof vi.fn>;
}

const state = vi.hoisted(() => ({
  watches: [] as Watch[],
}));

vi.mock("firebase/firestore", () => ({
  collection: (_db: unknown, name: string) => ({ name }),
  where: (field: string, op: string, value: unknown) => ({
    where: [field, op, value],
  }),
  orderBy: (field: string, dir: string) => ({ orderBy: [field, dir] }),
  limit: (n: number) => ({ limit: n }),
  query: (_ref: unknown, ...clauses: unknown[]) => ({ clauses }),
  onSnapshot: (
    q: { clauses: unknown[] },
    _options: unknown,
    onNext: (snap: unknown) => void,
    onError: (error: unknown) => void,
  ) => {
    const stop = vi.fn();
    state.watches.push({ clauses: q.clauses, onNext, onError, stop });
    return stop;
  },
  Timestamp: { fromDate: (d: Date) => d },
}));
vi.mock("../firebase/client", () => ({ db: {} }));
vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ status: "signed-in", uid: "u1" }),
}));
vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);

const snap = (...docs: Record<string, unknown>[]) => cached(false, ...docs);

const cached = (fromCache: boolean, ...docs: Record<string, unknown>[]) => ({
  docs: docs.map((d) => ({ id: String(d.id), data: () => d })),
  metadata: { fromCache },
});

const doc = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  batch: "b1",
  kind: "note",
  audience: "all",
  uids: [],
  group: "",
  title: "Note",
  text: `text ${id}`,
  updatedAt: new Date().toISOString(),
  ...over,
});

const accounts = (...uids: string[]) =>
  setRoles({
    status: "ready",
    uid: "u1",
    roles: ["scouter"],
    displayName: "Scout A",
    identityUids: uids,
    retry: () => undefined,
  });

beforeEach(() => {
  state.watches.length = 0;
});
afterEach(cleanup);

describe("the inbox queries", () => {
  it("reads the general messages and the ones for this account separately", () => {
    accounts("q1", "q1-primary");
    const { unmount } = renderHook(() => useInbox());
    expect(state.watches.map((w) => w.clauses)).toEqual([
      [
        { where: ["audience", "==", "all"] },
        { orderBy: ["updatedAtTs", "desc"] },
        { limit: recentGeneral },
      ],
      [
        { where: ["uids", "array-contains-any", ["q1", "q1-primary"]] },
        { orderBy: ["updatedAtTs", "desc"] },
        { limit: recentMine },
      ],
    ]);
    unmount();
    for (const w of state.watches) expect(w.stop).toHaveBeenCalledOnce();
  });

  it("skips the account query when there is no account", () => {
    accounts();
    const { result } = renderHook(() => useInbox());
    expect(state.watches).toHaveLength(1);
    expect(result.current.ready).toBe(false);
    act(() => state.watches[0]?.onNext(snap(doc("g1", { batch: "none" }))));
    expect(result.current.ready).toBe(true);
    expect(result.current.received.map((r) => r.batch)).toEqual(["none"]);
  });

  it("merges both reads, is ready after both, and picks this account's message", () => {
    accounts("q2");
    const { result } = renderHook(() => useInbox());
    const [general, mine] = state.watches;
    act(() => general?.onNext(snap(doc("g1"), doc("g2", { batch: "b2" }))));
    expect(result.current.ready).toBe(false);
    act(() =>
      mine?.onNext(
        snap(
          doc("m1", {
            audience: "uids",
            uids: ["q2"],
            group: "Defense",
            text: "You are in Defense.",
          }),
        ),
      ),
    );
    expect(result.current.ready).toBe(true);
    expect(
      result.current.received.map((r) => [r.batch, r.text]).sort(),
    ).toEqual([
      ["b1", "You are in Defense."],
      ["b2", "text g2"],
    ]);
  });

  it("keeps what the other query returned when one read fails", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    accounts("q3");
    const { result } = renderHook(() => useInbox());
    const [general, mine] = state.watches;
    act(() => general?.onNext(snap(doc("g1"))));
    act(() => mine?.onError(new Error("denied")));
    expect(result.current.ready).toBe(true);
    expect(result.current.received).toHaveLength(1);
    warn.mockRestore();
  });

  it("is settled only once every read has heard from the server", () => {
    accounts("q4");
    const { result } = renderHook(() => useInbox());
    const [general, mine] = state.watches;
    act(() => general?.onNext(cached(true, doc("g1"))));
    act(() => mine?.onNext(cached(true)));
    expect(result.current.ready).toBe(true);
    expect(result.current.settled).toBe(false);
    act(() => general?.onNext(snap(doc("g1"))));
    expect(result.current.settled).toBe(false);
    act(() => mine?.onNext(snap()));
    expect(result.current.settled).toBe(true);
  });

  it("settles when a read fails", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    accounts("q5");
    const { result } = renderHook(() => useInbox());
    const [general, mine] = state.watches;
    act(() => general?.onNext(snap(doc("g1"))));
    act(() => mine?.onError(new Error("denied")));
    expect(result.current.settled).toBe(true);
    warn.mockRestore();
  });
});
