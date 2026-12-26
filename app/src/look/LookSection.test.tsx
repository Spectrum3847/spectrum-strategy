// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TeamLook } from "./document";
import { LookSection } from "./LookSection";

const state = vi.hoisted(() => ({
  items: [] as unknown[],
  ready: true,
  outbox: [] as unknown[],
  work: { state: "idle" } as unknown,
  remove: vi.fn(() => Promise.resolve()),
  add: vi.fn(() => Promise.resolve()),
}));

vi.mock("./useLooks", () => ({
  useLooks: () => ({ items: state.items, ready: state.ready, failed: false }),
}));
vi.mock("./useLookActions", () => ({
  useLookActions: () => ({
    work: state.work,
    add: state.add,
    remove: state.remove,
    clear: () => undefined,
  }),
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => state.outbox }));
vi.mock("./LookTile", () => ({
  LookTile: ({ onOpen }: { onOpen(): void }) => (
    <button type="button" onClick={onOpen}>
      Tile
    </button>
  ),
}));
vi.mock("./LookViewer", () => ({
  LookViewer: () => <p>Viewer open</p>,
}));

const look: TeamLook = {
  id: "2027test_1111",
  eventKey: "2027test",
  teamNumber: 1111,
  w: 720,
  h: 540,
  bg: "",
  photos: Array.from({ length: 24 }, (_, i) => ({
    key: `k${i}`,
    az: (i * Math.PI) / 12,
    el: 0.5,
  })),
  turnDeg: 360,
  heightDeg: [0, 10],
  sourceCount: 150,
  bytes: 21_000_000,
  by: "Lead A",
  updatedMs: Date.parse("2027-03-05T18:00:00.000Z"),
};

const view = (canAdd: boolean, canRemove: boolean) =>
  render(
    <LookSection
      team={1111}
      eventKey="2027test"
      canAdd={canAdd}
      canRemove={canRemove}
    />,
  );

afterEach(() => {
  cleanup();
  state.items = [];
  state.outbox = [];
  state.work = { state: "idle" };
  state.ready = true;
  vi.clearAllMocks();
});

describe("LookSection", () => {
  it("says there is none and offers the import to a lead", () => {
    view(true, true);
    expect(screen.getByText(/No look-around yet/)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Add look-around" }),
    ).toBeTruthy();
  });

  it("offers a reader nothing to add", () => {
    view(false, false);
    expect(screen.getByText("No look-around yet.")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: /Add look-around/ }),
    ).toBeNull();
  });

  it("shows the tile and opens the viewer", () => {
    state.items = [look];
    view(false, false);
    expect(
      screen.getByText(/24 photos, all the way round, about 21 MB/),
    ).toBeTruthy();
    expect(screen.getByText("In the database.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tile" }));
    expect(screen.getByText("Viewer open")).toBeTruthy();
  });

  it("says when the write is still on this device", () => {
    state.items = [look];
    state.outbox = [{ path: "teamLooks/2027test_1111", status: "on-device" }];
    view(true, false);
    expect(
      screen.getByText("On this device, not in the database yet."),
    ).toBeTruthy();
  });

  it("lets strategy delete after asking", async () => {
    state.items = [look];
    view(true, true);
    fireEvent.click(screen.getByRole("button", { name: /Delete team 1111/ }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm delete/ }));
    await vi.waitFor(() => expect(state.remove).toHaveBeenCalledWith(look));
  });

  it("hides delete from a lead who may not remove it", () => {
    state.items = [look];
    view(true, false);
    expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Replace look-around" }),
    ).toBeTruthy();
  });

  it("shows progress while photos upload and an error when it fails", () => {
    state.work = {
      state: "busy",
      text: "Compressing and uploading photos",
      done: 12,
      total: 360,
    };
    const { unmount } = view(true, false);
    expect(screen.getByText("12 of 360 photos")).toBeTruthy();
    unmount();
    state.work = {
      state: "failed",
      text: "The connection dropped during the upload.",
    };
    view(true, false);
    expect(screen.getByRole("alert").textContent).toContain(
      "connection dropped",
    );
  });

  it("sends a picked zip to the import with the stored look-around", () => {
    state.items = [look];
    const { container } = view(true, false);
    const file = new File(["x"], "1111_lookaround.zip", {
      type: "application/zip",
    });
    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
    expect(state.add).toHaveBeenCalledWith(file, look);
  });
});
