// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UpdatePrompt } from "./UpdatePrompt";

let found: () => void = () => undefined;

vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: (options: { onNeedRefresh?: () => void }) => {
    found = () => options.onNeedRefresh?.();
    return {
      needRefresh: [true, () => undefined],
      offlineReady: [false, () => undefined],
      updateServiceWorker: () => Promise.resolve(),
    };
  },
}));

function registration(value: { active: object | null } | undefined) {
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: () => Promise.resolve(value) },
  });
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("update prompt", () => {
  it("shows when a worker is active while another waits", async () => {
    registration({ active: {} });
    render(<UpdatePrompt />);
    await act(async () => found());
    expect(screen.getByText("A new version is ready")).toBeTruthy();
  });

  it("stays away on a first install, which has nothing to replace", async () => {
    registration({ active: null });
    render(<UpdatePrompt />);
    await act(async () => found());
    expect(screen.queryByText("A new version is ready")).toBeNull();
  });

  it("shows for a later deploy after a first-install session", async () => {
    const reg: { active: object | null } = { active: null };
    registration(reg);
    render(<UpdatePrompt />);
    await act(async () => found());
    expect(screen.queryByText("A new version is ready")).toBeNull();
    reg.active = {};
    await act(async () => found());
    expect(screen.getByText("A new version is ready")).toBeTruthy();
  });
});
