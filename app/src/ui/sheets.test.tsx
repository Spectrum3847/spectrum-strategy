// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog } from "../announce/Dialog";
import { ready } from "../auth/rolesMock";
import { FreshnessPill } from "../freshness/FreshnessPill";
import { JumpDialog } from "../jump/JumpDialog";
import { CommentsSheet } from "../match/CommentsSheet";
import { PanelSheet } from "../picks/PanelSheet";
import { PitBar } from "../scout/PitBar";
import { DeleteButton } from "./DeleteButton";
import { MoreSheet } from "./MoreSheet";

const video = vi.hoisted(() => ({ focus: vi.fn() }));
vi.mock("../video/playerStore", () => ({ focusVideo: video.focus }));
vi.mock("../auth/rolesContext", () =>
  import("../auth/rolesMock").then((m) => m.rolesModule),
);
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => [] }));
vi.mock("../outbox/outbox", () => ({ resendNow: () => undefined }));
vi.mock("../data/refresh", () => ({
  refreshEventData: () => Promise.resolve(),
}));
vi.mock("../scout/ScoutData", () => ({
  useScoutData: () => ({ eventKey: "", schedule: [] }),
}));
vi.mock("../data/entries", () => ({
  useEventEntries: () => ({ items: [], ready: true, failed: false }),
}));
vi.mock("../data/useTbaEvent", () => ({
  useTbaEvent: () => ({ status: "ready", teams: [], matches: [] }),
}));
vi.mock("../match/useOutside", () => ({
  useEpa: () => ({ status: "failed", data: null }),
}));

afterEach(cleanup);

const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));

function mounted(sheet: (onClose: () => void) => ReactNode) {
  const onClose = vi.fn();
  const view = (open: boolean) => (
    <MemoryRouter>
      <button type="button">Opener</button>
      {open && sheet(onClose)}
    </MemoryRouter>
  );
  const { rerender } = render(view(false));
  const opener = screen.getByRole("button", { name: "Opener" });
  opener.focus();
  rerender(view(true));
  return {
    onClose,
    opener,
    close: () => rerender(view(false)),
  };
}

function behaves(name: string, classes: string, onClose?: () => void) {
  const dialog = screen.getByRole("dialog", { name });
  expect(dialog.className).toBe(classes);
  expect(dialog.getAttribute("aria-modal")).toBe("true");
  const items = [
    ...dialog.querySelectorAll<HTMLElement>(
      "a[href], button:not([disabled]), input, textarea",
    ),
  ];
  const first = items[0] as HTMLElement;
  const last = items[items.length - 1] as HTMLElement;
  last.focus();
  fireEvent.keyDown(last, { key: "Tab" });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(last);
  if (!onClose) return;
  fireEvent.keyDown(dialog, { key: "Escape" });
  const backdrop = dialog.previousElementSibling as HTMLElement;
  expect(backdrop.className).toBe("sheet-backdrop");
  fireEvent.click(backdrop);
  expect(onClose).toHaveBeenCalledTimes(2);
}

const focused = () => document.activeElement as HTMLElement;

describe("sheets", () => {
  it("Dialog starts past its header and links, and can lock the backdrop", () => {
    const s = mounted((onClose) => (
      <Dialog title="Note" onClose={onClose} lockBackdrop>
        <a href="/x">Open the schedule</a>
        <button type="button">Save</button>
      </Dialog>
    ));
    expect(focused().textContent).toBe("Save");
    const dialog = screen.getByRole("dialog", { name: "Note" });
    expect(dialog.className).toBe("sheet announce-sheet");
    fireEvent.click(dialog.previousElementSibling as HTMLElement);
    expect(s.onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(s.onClose).toHaveBeenCalledTimes(1);
    s.close();
    expect(focused()).toBe(s.opener);
  });

  it("Escape closes only the top layer opened from a sheet", () => {
    const s = mounted((onClose) => (
      <PanelSheet title="Team 1" onClose={onClose}>
        <dialog open aria-label="Viewer">
          <button type="button">Next photo</button>
        </dialog>
        <DeleteButton
          what="team 1"
          prompt="Delete it?"
          onConfirm={() => Promise.resolve()}
        />
      </PanelSheet>
    ));
    fireEvent.keyDown(screen.getByRole("button", { name: "Next photo" }), {
      key: "Escape",
    });
    press("Delete team 1");
    fireEvent.keyDown(screen.getByRole("group"), { key: "Escape" });
    expect(screen.queryByText("Delete it?")).toBeNull();
    expect(s.onClose).not.toHaveBeenCalled();
  });

  it("MoreSheet starts on the first tab", () => {
    const s = mounted((onClose) => (
      <MoreSheet
        tabs={[{ to: "/a", label: "Alpha", icon: null }]}
        onClose={onClose}
      />
    ));
    expect(focused().className).toBe("sheet-link");
    behaves("More", "sheet", s.onClose);
    s.close();
    expect(focused()).toBe(s.opener);
  });

  it("CommentsSheet starts on Close and closes on a link", () => {
    const s = mounted((onClose) => (
      <CommentsSheet title="Comments, 1" notes={[]} onClose={onClose} />
    ));
    expect(focused().getAttribute("aria-label")).toBe("Close");
    behaves("Comments, 1", "sheet comments-sheet", s.onClose);
    const link = document.createElement("a");
    link.href = "#x";
    screen.getByRole("dialog").append(link);
    fireEvent.click(link);
    expect(s.onClose).toHaveBeenCalledTimes(3);
    s.close();
    expect(focused()).toBe(s.opener);
  });

  it("PanelSheet starts on Close and returns focus", () => {
    const s = mounted((onClose) => (
      <PanelSheet title="Insights" onClose={onClose}>
        <input aria-label="Filter" />
      </PanelSheet>
    ));
    expect(focused().getAttribute("aria-label")).toBe("Close");
    behaves("Insights", "sheet pick-sheet", s.onClose);
    s.close();
    expect(focused()).toBe(s.opener);
    expect(video.focus).not.toHaveBeenCalled();
  });

  it("PanelSheet hands focus to the video when it closes for it", () => {
    const toVideo = { current: false };
    const s = mounted((onClose) => (
      <PanelSheet title="Team 1" onClose={onClose} toVideo={toVideo}>
        <p>Body</p>
      </PanelSheet>
    ));
    toVideo.current = true;
    s.close();
    expect(video.focus).toHaveBeenCalledTimes(1);
    expect(toVideo.current).toBe(false);
    expect(focused()).not.toBe(s.opener);
  });

  it("the pit report sheet starts on Close and returns focus", () => {
    render(
      <PitBar
        team={1}
        entries={[{ teamNumber: 1, updatedAt: 1, fieldValues: {} } as never]}
        config={{ sections: [] } as never}
      />,
    );
    const bar = screen.getByRole("button", { name: /Pit report/ });
    bar.focus();
    fireEvent.click(bar);
    expect(focused().getAttribute("aria-label")).toBe("Close pit report");
    behaves("Pit report, team 1", "sheet");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focused()).toBe(bar);
    fireEvent.click(bar);
    fireEvent.click(
      screen.getByRole("dialog").previousElementSibling as HTMLElement,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("JumpDialog starts on the field and returns focus", () => {
    ready("strategy");
    const s = mounted((onClose) => <JumpDialog onClose={onClose} />);
    expect(focused().tagName).toBe("INPUT");
    behaves("Go to team, match or page", "sheet jump-sheet", s.onClose);
    const scrim = screen.getByRole("dialog").parentElement as HTMLElement;
    expect(scrim.className).toBe("sheet-scrim jump-scrim");
    s.close();
    expect(focused()).toBe(s.opener);
  });

  it("the data status sheet starts on Close and returns focus", () => {
    render(<FreshnessPill />);
    const pill = screen.getByRole("button", { name: /^Data status/ });
    pill.focus();
    fireEvent.click(pill);
    expect(focused().getAttribute("aria-label")).toBe("Close");
    behaves("Is my data up to date?", "sheet fresh-sheet");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(focused()).toBe(pill);
    press(/^Data status/);
    fireEvent.click(
      screen.getByRole("dialog").previousElementSibling as HTMLElement,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
