// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RolesContext } from "../auth/rolesContext";
import { ready, setRoles } from "../auth/rolesMock";
import { closeInbox, openInbox } from "./inboxState";
import type { Received } from "./model";
import { resetAlerts, useAnnouncementAlerts } from "./useAlerts";

const state = vi.hoisted(() => ({
  feed: { unread: [] as unknown[], settled: true },
  notify: vi.fn((..._args: unknown[]) => Promise.resolve()),
}));

vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("./useAnnouncements", () => ({ useInbox: () => state.feed }));
vi.mock("./notify", () => ({
  notifyAnnouncement: (...args: unknown[]) => state.notify(...args),
}));

const item = (batch: string, authorUid = "lead"): Received => ({
  batch,
  kind: "note",
  title: batch,
  text: "Body",
  href: "",
  group: "",
  eventKey: "2027test",
  authorUid,
  authorName: "Lead",
  updatedAt: new Date().toISOString(),
});

const accounts = (uid: string) => ({
  ...(ready("scouter") as Extract<RolesContext, { status: "ready" }>),
  identityUids: [uid],
});

const titles = () =>
  state.notify.mock.calls.map((c) => (c[0] as Received).batch);

beforeEach(() => {
  resetAlerts();
  state.notify.mockClear();
  state.feed = { unread: [], settled: true };
  setRoles(ready("scouter"));
});
afterEach(() => {
  act(() => closeInbox());
  cleanup();
});

describe("useAnnouncementAlerts", () => {
  it("stays quiet about what was there when the app opened", () => {
    state.feed = { unread: [item("a")], settled: true };
    renderHook(() => useAnnouncementAlerts());
    expect(state.notify).not.toHaveBeenCalled();
  });

  it("alerts once on a message that arrives later", () => {
    const view = renderHook(() => useAnnouncementAlerts());
    state.feed = { unread: [item("a")], settled: true };
    view.rerender();
    state.feed = { unread: [item("a"), item("b")], settled: true };
    view.rerender();
    expect(titles()).toEqual(["a", "b"]);
  });

  it("does not alert on a message this account sent", () => {
    const view = renderHook(() => useAnnouncementAlerts());
    state.feed = { unread: [item("a", "u1")], settled: true };
    view.rerender();
    expect(state.notify).not.toHaveBeenCalled();
  });

  it("does not alert on a note sent while the app was closed", () => {
    state.feed = { unread: [item("a")], settled: false };
    const view = renderHook(() => useAnnouncementAlerts());
    state.feed = { unread: [item("a"), item("b")], settled: true };
    view.rerender();
    expect(state.notify).not.toHaveBeenCalled();
  });

  it("does not alert while the inbox is open", () => {
    const view = renderHook(() => useAnnouncementAlerts());
    act(() => openInbox());
    state.feed = { unread: [item("a")], settled: true };
    view.rerender();
    act(() => closeInbox());
    expect(state.notify).not.toHaveBeenCalled();
  });

  it("primes again for another account", () => {
    setRoles(accounts("u1"));
    state.feed = { unread: [item("a")], settled: true };
    const view = renderHook(() => useAnnouncementAlerts());
    setRoles(accounts("u2"));
    state.feed = { unread: [item("a"), item("b")], settled: true };
    view.rerender();
    expect(state.notify).not.toHaveBeenCalled();
    state.feed = { unread: [item("a"), item("b"), item("c")], settled: true };
    view.rerender();
    expect(titles()).toEqual(["c"]);
  });

  it("waits for the feed to load", () => {
    state.feed = { unread: [item("a")], settled: false };
    const view = renderHook(() => useAnnouncementAlerts());
    state.feed = { unread: [item("a")], settled: true };
    view.rerender();
    expect(state.notify).not.toHaveBeenCalled();
  });
});
