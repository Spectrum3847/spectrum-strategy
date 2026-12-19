// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Delivery as Shared } from "../ui/deliverFile";
import type { SavedEntry } from "./local";
import { SendFile } from "./SendFile";

afterEach(cleanup);

const entry = (id: string, qr?: string): SavedEntry => ({
  id,
  matchId: "",
  matchRef: `2027test_qm${id}`,
  matchNumber: id,
  team: 1,
  tbaMatchKey: null,
  station: "R1",
  createdAt: "",
  savedAt: "",
  ...(qr === undefined ? {} : { qr }),
});

const show = (
  saved: SavedEntry[],
  how: Shared = "shared",
  online = false,
  justSaved = "1",
) => {
  const deliver = vi.fn(async (_blob: Blob, _name: string) => how);
  render(
    <SendFile
      saved={saved}
      eventKey="2027test"
      deliveryOf={(id) => ({
        status: id === "3" ? "in-database" : "on-device",
      })}
      remote={[{ id: "5", tbaMatchKey: null, fieldValues: {} }]}
      online={online}
      justSaved={justSaved}
      deliver={deliver}
    />,
  );
  return deliver;
};

describe("send as a file", () => {
  it("is not offered when everything is in the database", () => {
    show([entry("3", "qr-3")]);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("does not count an entry the database already has", () => {
    show([entry("1", "qr-1"), entry("5", "qr-5")], "shared", true, "1");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("is not offered online for an entry that is still syncing", () => {
    show([entry("1", "qr-1")], "shared", true, "1");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("is offered online when older entries still wait", () => {
    show([entry("1", "qr-1"), entry("2", "qr-2")], "shared", true, "1");
    expect(
      screen.getByRole("button", { name: "Send 2 entries as a file" }),
    ).toBeTruthy();
  });

  it("sends every unsent entry in one file", async () => {
    const deliver = show([
      entry("1", "qr-1"),
      entry("2", "qr-2"),
      entry("3", "qr-3"),
    ]);
    fireEvent.click(
      screen.getByRole("button", { name: "Send 2 entries as a file" }),
    );
    expect(await screen.findByText(/^Sent\./)).toBeTruthy();
    const [blob] = deliver.mock.calls[0] ?? [];
    expect(JSON.parse(await (blob as Blob).text()).payloads).toEqual([
      "qr-1",
      "qr-2",
    ]);
  });

  it("names the saved file when it could not be shared", async () => {
    show([entry("1", "qr-1"), entry("4")], "downloaded");
    expect(
      screen.getByText(/1 older entry is too old to include/),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Send 1 entry as a file" }),
    );
    expect(
      await screen.findByText(/^Saved as scout-entries-2027test-1-/),
    ).toBeTruthy();
  });
});
