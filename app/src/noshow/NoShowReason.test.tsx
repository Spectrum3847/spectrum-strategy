// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NoShow, NoShowReason } from "../data/noShows";
import { NoShowWhy } from "./NoShowReason";

const writes = vi.hoisted(() => ({
  save: vi.fn(async () => {}),
  remove: vi.fn(async () => {}),
}));
vi.mock("../data/useNoShows", () => ({
  saveNoShowReason: writes.save,
  removeNoShowReason: writes.remove,
}));
vi.mock("../auth/AuthProvider", () => ({
  useAuth: () => ({ status: "signed-in", uid: "u1" }),
}));
vi.mock("../auth/rolesContext", () => ({
  useRoles: () => ({ status: "ready", displayName: "Lead A" }),
}));
vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => [] }));

afterEach(cleanup);

const doc = (matchKey: string): NoShowReason => ({
  id: `${matchKey}_254`,
  eventKey: "2027test",
  matchKey,
  team: 254,
  reason: "late",
  note: "",
  authorUid: "u1",
  authorDisplayName: "Lead A",
  updatedAt: "2027-03-01T10:00:00.000Z",
});

describe("NoShowWhy", () => {
  it("removes every document and restores the one shown", () => {
    const docs = [doc("2027test_typed_4"), doc("2027test_qm4")];
    const item: NoShow = {
      id: "2027test_typed_4_254",
      team: 254,
      matchKey: "2027test_typed_4",
      at: "qm1m4",
      link: "2027test_qm4",
      order: 4,
      label: "Q4",
      why: docs[0] ?? null,
      docs,
    };
    const view = render(<NoShowWhy item={item} eventKey="2027test" canEdit />);
    fireEvent.click(
      screen.getByRole("button", { name: "Edit reason: 254 in Q4 no-show" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove reason" }));
    expect(writes.remove).toHaveBeenCalledTimes(2);

    view.rerender(
      <NoShowWhy
        item={{
          ...item,
          id: "2027test_qm4_254",
          matchKey: "2027test_qm4",
          why: null,
          docs: [],
        }}
        eventKey="2027test"
        canEdit
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(writes.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: "2027test_typed_4_254" }),
    );
  });
});
