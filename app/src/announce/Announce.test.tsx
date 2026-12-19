// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ready, setRoles } from "../auth/rolesMock";
import { parseShifts, type ScoutShifts } from "../scout/credit";
import { AnnounceBanner } from "./AnnounceBanner";
import { AnnounceBell } from "./AnnounceBell";
import { AnnounceSend, sentSummary } from "./AnnounceSend";
import { groupsDraft, scheduleDraft } from "./drafts";
import { closeInbox } from "./inboxState";
import type { Received } from "./model";

const state = vi.hoisted(() => ({
  received: [] as unknown[],
  unread: [] as unknown[],
  markRead: vi.fn(),
  permission: "unsupported" as string,
  ask: vi.fn(async () => ({ ok: true }) as { ok: boolean; message?: string }),
  enqueue: vi.fn(async (..._args: unknown[]) => "o1"),
  outbox: [] as unknown[],
  auth: { status: "signed-in", uid: "lead1", displayName: "Lead" } as Record<
    string,
    unknown
  >,
}));

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => state.auth }));
vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("../data/useTbaEvent", () => ({
  useTbaEvent: () => ({ eventKey: "2027test" }),
}));
vi.mock("../outbox/outbox", () => ({
  enqueueWrite: (...args: unknown[]) => state.enqueue(...args),
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => state.outbox }));
vi.mock("../users/useProfiles", () => ({
  useProfiles: () => ({
    items: [
      { uid: "u1", displayName: "Ann Lee", canonicalUid: null },
      { uid: "u1b", displayName: "Ann Lee", canonicalUid: "u1" },
    ],
  }),
}));
vi.mock("../push/client", () => ({
  notificationPermission: () => state.permission,
  requestPermission: () => state.ask(),
}));
vi.mock("./notify", () => ({ notifyAnnouncement: () => Promise.resolve() }));
vi.mock("./useAnnouncements", () => ({
  useInbox: () => ({
    received: state.received,
    unread: state.unread,
    ready: true,
    settled: true,
  }),
  markRead: (...args: unknown[]) => state.markRead(...args),
}));

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;

const item = (over: Partial<Received> = {}): Received => ({
  batch: "b1",
  kind: "groups",
  title: "T-REx groups",
  text: "You are in Defense.",
  href: "",
  group: "Defense",
  eventKey: "2027test",
  authorUid: "lead9",
  authorName: "Lead",
  updatedAt: "2027-03-05T18:04:05.123Z",
  ...over,
});

beforeEach(() => {
  setRoles(ready("scouter"));
  state.received = [];
  state.unread = [];
  state.outbox = [];
  state.markRead.mockClear();
  state.enqueue.mockClear();
  state.permission = "unsupported";
  state.ask.mockClear();
  state.auth = { status: "signed-in", uid: "lead1", displayName: "Lead" };
});

afterEach(() => {
  act(() => closeInbox());
  cleanup();
});

describe("AnnounceBanner", () => {
  it("shows nothing when everything is read", () => {
    render(<AnnounceBanner />);
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("shows the newest unread message and dismisses it", () => {
    state.unread = [item(), item({ batch: "b2", title: "Older" })];
    render(<AnnounceBanner />);
    const banner = screen.getByRole("region", { name: "New announcement" });
    expect(within(banner).getByText("T-REx groups")).toBeTruthy();
    expect(within(banner).getByText("You are in Defense.")).toBeTruthy();
    expect(within(banner).getByText("For Defense")).toBeTruthy();
    fireEvent.click(within(banner).getByRole("button", { name: "Dismiss" }));
    expect(state.markRead).toHaveBeenCalledWith(["b1"]);
  });

  it("opens the linked page from the banner and marks the message read", () => {
    state.unread = [item({ href: "/matches/qm14" })];
    render(
      <MemoryRouter>
        <AnnounceBanner />
        <Where />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Open" }));
    expect(state.markRead).toHaveBeenCalledWith(["b1"]);
    expect(screen.getByTestId("where").textContent).toBe("/matches/qm14");
  });

  it("shows no Open link for a message without a link", () => {
    state.unread = [item()];
    render(<AnnounceBanner />);
    expect(screen.queryByRole("link", { name: "Open" })).toBeNull();
  });

  it("keeps the line breaks of the message", () => {
    state.unread = [item({ text: "Line one\nLine two" })];
    render(<AnnounceBanner />);
    const text = screen.getByText(/Line one/);
    expect(text.textContent).toBe("Line one\nLine two");
    expect(text.className).toBe("announce-text");
  });

  it("opens the inbox from the banner", () => {
    state.unread = [item(), item({ batch: "b2" })];
    state.received = state.unread;
    render(
      <>
        <AnnounceBell />
        <AnnounceBanner />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open inbox, 1 more" }));
    expect(screen.getByRole("dialog", { name: "Announcements" })).toBeTruthy();
  });
});

describe("the notification prompt", () => {
  const open = () => {
    render(<AnnounceBell />);
    fireEvent.click(screen.getByRole("button", { name: "Announcements" }));
    return screen.getByRole("dialog", { name: "Announcements" });
  };

  it("offers Turn on while the permission is undecided", async () => {
    state.permission = "default";
    state.ask.mockImplementation(async () => {
      state.permission = "granted";
      return { ok: true };
    });
    const dialog = open();
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn on" }));
    await waitFor(() => expect(state.ask).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(
        within(dialog).queryByRole("button", { name: "Turn on" }),
      ).toBeNull(),
    );
  });

  it("says why when the permission is not given", async () => {
    state.permission = "default";
    state.ask.mockResolvedValueOnce({
      ok: false,
      message: "Notifications were not allowed, so reminders stay off.",
    });
    const dialog = open();
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn on" }));
    expect(await within(dialog).findByText(/were not allowed/)).toBeTruthy();
  });

  it("points a blocked device to its settings with no button", () => {
    state.permission = "denied";
    const dialog = open();
    expect(within(dialog).getByText(/blocked for this app/)).toBeTruthy();
    expect(
      within(dialog).queryByRole("button", { name: "Turn on" }),
    ).toBeNull();
  });

  it("shows nothing once granted or where notifications do not exist", () => {
    state.permission = "granted";
    let dialog = open();
    expect(
      within(dialog).queryByRole("button", { name: "Turn on" }),
    ).toBeNull();
    cleanup();
    act(() => closeInbox());
    state.permission = "unsupported";
    dialog = open();
    expect(
      within(dialog).queryByRole("button", { name: "Turn on" }),
    ).toBeNull();
  });
});

describe("AnnounceBell", () => {
  it("shows the unread count in its name", () => {
    state.unread = [item(), item({ batch: "b2" })];
    render(<AnnounceBell />);
    expect(
      screen.getByRole("button", { name: "Announcements, 2 unread" }),
    ).toBeTruthy();
  });

  it("opens an inbox that lists messages, marks them read and keeps New labels", () => {
    state.received = [item(), item({ batch: "b2", title: "Old", group: "" })];
    state.unread = [item()];
    render(<AnnounceBell />);
    fireEvent.click(screen.getByRole("button", { name: /^Announcements/ }));
    const dialog = screen.getByRole("dialog", { name: "Announcements" });
    expect(within(dialog).getByText("Old")).toBeTruthy();
    expect(within(dialog).getAllByText("New")).toHaveLength(1);
    expect(state.markRead).toHaveBeenCalledWith(["b1", "b2"]);
  });

  it("links a message to its page and closes the inbox on the way", () => {
    state.received = [
      item({ href: "/scout/accuracy/retrospective", text: "A\nB" }),
      item({ batch: "b2", title: "Plain" }),
    ];
    render(
      <MemoryRouter>
        <AnnounceBell />
        <Where />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Announcements" }));
    const dialog = screen.getByRole("dialog", { name: "Announcements" });
    expect(within(dialog).getAllByRole("link", { name: "Open" })).toHaveLength(
      1,
    );
    expect(within(dialog).getByText(/A/, { selector: "p" }).textContent).toBe(
      "A\nB",
    );
    fireEvent.click(within(dialog).getByRole("link", { name: "Open" }));
    expect(screen.getByTestId("where").textContent).toBe(
      "/scout/accuracy/retrospective",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("labels a message that arrives while the inbox is open as New", () => {
    const view = render(<AnnounceBell />);
    fireEvent.click(screen.getByRole("button", { name: "Announcements" }));
    state.received = [item({ batch: "b3", title: "Late" })];
    state.unread = [item({ batch: "b3", title: "Late" })];
    view.rerender(<AnnounceBell />);
    const dialog = screen.getByRole("dialog", { name: "Announcements" });
    expect(within(dialog).getAllByText("New")).toHaveLength(1);
    expect(state.markRead).toHaveBeenCalledWith(["b3"]);
  });

  it("keeps a half-written message when the backdrop is tapped", () => {
    setRoles(ready("strategy"));
    const { container } = render(<AnnounceBell />);
    fireEvent.click(screen.getByRole("button", { name: "Announcements" }));
    fireEvent.click(screen.getByRole("button", { name: "New" }));
    const backdrop = container.ownerDocument.querySelector(".sheet-backdrop");
    if (!backdrop) throw new Error("no backdrop");
    fireEvent.click(backdrop);
    expect(screen.getByRole("dialog", { name: "Announcements" })).toBeTruthy();
  });

  it("says when there is nothing", () => {
    render(<AnnounceBell />);
    fireEvent.click(screen.getByRole("button", { name: "Announcements" }));
    expect(screen.getByText("No announcements yet.")).toBeTruthy();
  });

  it("gives only a lead the New button", () => {
    render(<AnnounceBell />);
    fireEvent.click(screen.getByRole("button", { name: "Announcements" }));
    expect(screen.queryByRole("button", { name: "New" })).toBeNull();
    cleanup();
    act(() => closeInbox());
    setRoles(ready("strategy"));
    render(<AnnounceBell />);
    fireEvent.click(screen.getByRole("button", { name: "Announcements" }));
    expect(screen.getByRole("button", { name: "New" })).toBeTruthy();
  });

  it("starts focus on the first control in the body, not Close", () => {
    setRoles(ready("strategy"));
    render(<AnnounceBell />);
    fireEvent.click(screen.getByRole("button", { name: "Announcements" }));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "New" }),
    );
  });

  it("starts focus on Close when the body has no control", () => {
    render(<AnnounceBell />);
    fireEvent.click(screen.getByRole("button", { name: "Announcements" }));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Close" }),
    );
  });

  it("closes with Escape", () => {
    render(<AnnounceBell />);
    fireEvent.click(screen.getByRole("button", { name: "Announcements" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

function TypedMembers() {
  const [members, setMembers] = useState(["Nobody"]);
  return (
    <AnnounceSend
      label="Notify everyone"
      beforeOpen={() => setMembers(["Ann Lee"])}
      build={(accounts) =>
        groupsDraft({
          groups: [
            {
              name: "Defense",
              members,
              teams: [118],
              mine: false,
              trait: null,
            },
          ],
          unassigned: [],
          traits: [],
          accounts,
          eventKey: "2027test",
        })
      }
    />
  );
}

describe("AnnounceSend", () => {
  const groups = [
    {
      name: "Defense",
      members: ["Ann Lee", "Nobody"],
      teams: [118],
      mine: false,
      trait: "defense",
    },
  ];
  const build = (accounts: { uid: string; displayName: string }[]) =>
    groupsDraft({
      groups,
      unassigned: [],
      traits: [],
      accounts,
      eventKey: "2027test",
    });

  beforeEach(() => setRoles(ready("strategy")));

  it("previews named examples and counts the rest for a schedule", async () => {
    const grid = parseShifts({
      matchCount: 30,
      roster: [1, 2, 3, 4, 5].map((n) => ({
        uid: `s${n}`,
        name: `Scout ${n}`,
      })),
      rotations: [1, 2, 3, 4, 5].map((n) => ({
        uid: `s${n}`,
        shifts: [{ startMatch: n, endMatch: n + 5, station: "R1" }],
      })),
    }) as ScoutShifts;
    render(
      <AnnounceSend
        label="Notify everyone: schedule ready"
        build={(accounts) => scheduleDraft({ shifts: grid, accounts })}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Notify everyone: schedule ready" }),
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Scout 1")).toBeTruthy();
    expect(within(dialog).getByText("Scout 3")).toBeTruthy();
    expect(within(dialog).queryByText("Scout 4")).toBeNull();
    expect(
      within(dialog).getByText(/Your scouting shifts: Q1 to Q6 \(Red 1\)\./),
    ).toBeTruthy();
    expect(
      within(dialog).getByText(/2 more people get their own text/),
    ).toBeTruthy();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send to everyone" }),
    );
    await waitFor(() => expect(state.enqueue).toHaveBeenCalledTimes(6));
  });

  it("previews what each group gets before anything is written", () => {
    render(<AnnounceSend label="Notify everyone" build={build} />);
    fireEvent.click(screen.getByRole("button", { name: "Notify everyone" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Defense")).toBeTruthy();
    expect(within(dialog).getByText("1 account")).toBeTruthy();
    expect(
      within(dialog).getByText(/No single account named Nobody/),
    ).toBeTruthy();
    expect(within(dialog).getByText(/You are in Defense\./)).toBeTruthy();
    expect(within(dialog).getByText("Everyone else")).toBeTruthy();
    expect(state.enqueue).not.toHaveBeenCalled();
  });

  it("builds the preview after beforeOpen has saved what is typed", async () => {
    render(<TypedMembers />);
    fireEvent.click(screen.getByRole("button", { name: "Notify everyone" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("1 account")).toBeTruthy();
    expect(within(dialog).queryByText(/No single account named/)).toBeNull();
  });

  it("matches the primary account only, so a linked account does not double the name", () => {
    render(<AnnounceSend label="Notify everyone" build={build} />);
    fireEvent.click(screen.getByRole("button", { name: "Notify everyone" }));
    expect(screen.getByText("1 account")).toBeTruthy();
  });

  it("writes one document per audience through the outbox", async () => {
    render(<AnnounceSend label="Notify everyone" build={build} />);
    fireEvent.click(screen.getByRole("button", { name: "Notify everyone" }));
    fireEvent.click(screen.getByRole("button", { name: "Send to everyone" }));
    await waitFor(() => expect(state.enqueue).toHaveBeenCalledTimes(2));
    const [path, doc] = state.enqueue.mock.calls[1] as [
      string,
      Record<string, unknown>,
    ];
    expect(path).toBe(`announcements/${String(doc.id)}`);
    expect(doc).toMatchObject({
      audience: "uids",
      uids: ["u1"],
      group: "Defense",
      authorUid: "lead1",
      kind: "groups",
    });
    expect(await screen.findByText(/^Sent\./)).toBeTruthy();
  });

  it("says why when the write fails", async () => {
    state.enqueue.mockRejectedValueOnce(
      new Error("Training mode sends nothing."),
    );
    render(<AnnounceSend label="Notify everyone" build={build} />);
    fireEvent.click(screen.getByRole("button", { name: "Notify everyone" }));
    fireEvent.click(screen.getByRole("button", { name: "Send to everyone" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Training/);
  });

  it("will not send signed out", () => {
    state.auth = { status: "signed-out", uid: null, displayName: null };
    render(<AnnounceSend label="Notify everyone" build={build} />);
    fireEvent.click(screen.getByRole("button", { name: "Notify everyone" }));
    expect(
      (
        screen.getByRole("button", {
          name: "Send to everyone",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
});

describe("sentSummary", () => {
  const entry = (id: string, status: string) => ({
    path: `announcements/${id}`,
    status,
  });

  it("counts what is in the database, waiting and refused", () => {
    const outbox = [
      entry("a", "in-database"),
      entry("b", "on-device"),
      entry("c", "refused"),
    ] as never;
    expect(sentSummary(outbox, ["a", "b", "c", "d"])).toEqual({
      inDatabase: 2,
      refused: 1,
      waiting: 1,
      total: 4,
    });
  });
});
