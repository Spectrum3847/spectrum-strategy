// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ready, setRoles } from "../auth/rolesMock";
import { routes } from "../routes";
import { eventKeyStore } from "../scout/local";
import { closeVideo, playMatch } from "../video/playerStore";

vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: () => ({
    needRefresh: [false, () => undefined],
    offlineReady: [false, () => undefined],
    updateServiceWorker: () => Promise.resolve(),
  }),
}));
vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({
    status: "signed-out",
    uid: null,
    displayName: null,
    email: null,
    error: null,
    signIn: () => Promise.resolve(),
    signOut: () => Promise.resolve(),
  }),
}));
vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("../outbox/outbox", () => ({
  enqueueWrite: () => Promise.resolve("id"),
  dismissFinished: () => undefined,
  dismissItem: () => undefined,
  enqueueProofEntry: () => Promise.resolve("id"),
  deleteProofEntries: () => Promise.resolve(0),
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => [] }));
vi.mock("../scout/remote", () => ({
  watchScoutConfig: () => () => undefined,
  watchActiveEvent: () => () => undefined,
  watchEventEntries: () => () => undefined,
  fetchTbaKey: () => Promise.resolve(null),
}));

const play = () =>
  act(() => {
    playMatch(
      {
        eventKey: "2027test",
        key: "2027test_qm1",
        label: "Q1",
        red: [1111, 2222, 3333],
        blue: [4444, 5555, 6666],
      },
      [{ id: "videoone01", start: 0 }],
    );
  });

beforeEach(() => {
  localStorage.setItem("ss.tour.seen", "1");
  eventKeyStore.set("2027test");
  setRoles(ready("strategy"));
  window.innerWidth = 1100;
});
afterEach(() => {
  act(() => closeVideo());
  cleanup();
  localStorage.clear();
});

describe("the player in the shell", () => {
  it("sits beside the routed page and survives moving between screens", async () => {
    const router = createMemoryRouter(routes, {
      initialEntries: ["/schedule"],
    });
    render(<RouterProvider router={router} />);
    const main = document.querySelector(".shell-main");
    expect(main?.getAttribute("data-video")).toBe("false");

    play();
    const dock = screen.getByRole("region", { name: "Match video" });
    const frame = dock.querySelector("iframe");
    expect(frame).not.toBeNull();
    expect(main?.getAttribute("data-video")).toBe("true");
    expect(dock.parentElement).toBe(main);
    expect(main?.querySelector("main.page")).not.toBeNull();

    for (const path of ["/settings", "/teams", "/"]) {
      await act(() => router.navigate(path));
      expect(router.state.location.pathname).toBe(path);
      expect(document.querySelector(".video-dock iframe")).toBe(frame);
    }
  });
});
