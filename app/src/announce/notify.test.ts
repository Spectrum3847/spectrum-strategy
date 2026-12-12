// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Received } from "./model";
import { notify, notifyAnnouncement } from "./notify";

const state = vi.hoisted(() => ({ permission: "granted" }));
vi.mock("../push/client", () => ({
  notificationPermission: () => state.permission,
}));

const item: Received = {
  batch: "b1",
  kind: "note",
  title: "Pit open",
  text: "Body",
  href: "",
  group: "",
  eventKey: "2027test",
  authorUid: "lead",
  authorName: "Lead",
  updatedAt: new Date().toISOString(),
};

const shown = vi.fn(() => Promise.resolve());
const constructed = vi.fn();

function setWorker(registration: unknown) {
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: () => Promise.resolve(registration) },
  });
}

beforeEach(() => {
  state.permission = "granted";
  shown.mockClear();
  constructed.mockClear();
  vi.stubGlobal(
    "Notification",
    class {
      constructor(...args: unknown[]) {
        constructed(...args);
      }
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("notifyAnnouncement", () => {
  it("shows through the worker registration", async () => {
    setWorker({ showNotification: shown });
    await notifyAnnouncement(item);
    expect(shown).toHaveBeenCalledWith(
      "Pit open",
      expect.objectContaining({ tag: "announce-b1" }),
    );
    expect(constructed).not.toHaveBeenCalled();
  });

  it("opens the link of the message when it has one", async () => {
    setWorker({ showNotification: shown });
    await notifyAnnouncement({ ...item, href: "/matches/qm14" });
    expect(shown).toHaveBeenCalledWith(
      "Pit open",
      expect.objectContaining({ data: { url: "/matches/qm14" } }),
    );
  });

  it("falls back to a page notification with no registration", async () => {
    setWorker(undefined);
    await notifyAnnouncement(item);
    expect(constructed).toHaveBeenCalledWith(
      "Pit open",
      expect.objectContaining({ tag: "announce-b1" }),
    );
  });

  it("does nothing when the permission is not granted", async () => {
    state.permission = "default";
    setWorker({ showNotification: shown });
    await notifyAnnouncement(item);
    expect(shown).not.toHaveBeenCalled();
    expect(constructed).not.toHaveBeenCalled();
  });

  it("does nothing when notifications cannot be constructed", async () => {
    setWorker(undefined);
    vi.stubGlobal(
      "Notification",
      class {
        constructor() {
          throw new TypeError("Illegal constructor");
        }
      },
    );
    await expect(notifyAnnouncement(item)).resolves.toBeUndefined();
  });
});

describe("notify", () => {
  it("shows any notice through the worker with its tag and link", async () => {
    setWorker({ showNotification: shown });
    await notify({
      title: "Q21 is on deck",
      body: "We play Red.",
      tag: "queue-q21",
      url: "/matches/2027test_qm21",
    });
    expect(shown).toHaveBeenCalledWith("Q21 is on deck", {
      body: "We play Red.",
      icon: "/icons/Icon-192.png",
      tag: "queue-q21",
      data: { url: "/matches/2027test_qm21" },
    });
  });
});
