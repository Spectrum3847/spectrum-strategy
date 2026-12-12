// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OutboxLine } from "./OutboxLine";

const state = vi.hoisted(() => ({
  outbox: [] as { status: string }[],
  training: false,
}));

vi.mock("../outbox/useOutbox", () => ({ useOutbox: () => state.outbox }));
vi.mock("../training/session", () => ({
  useTrainingSession: () => (state.training ? {} : null),
}));
vi.mock("./useOnline", () => ({ useOnline: () => true }));

afterEach(() => {
  cleanup();
  state.outbox = [];
  state.training = false;
});

const show = () =>
  render(
    <MemoryRouter>
      <OutboxLine />
    </MemoryRouter>,
  );

describe("OutboxLine", () => {
  it("says everything is in the database, linking to the outbox", () => {
    show();
    const link = screen.getByRole("link", {
      name: "Everything is in the database",
    });
    expect(link.getAttribute("href")).toBe("/settings?s=data");
  });

  it("counts what is not in the database yet", () => {
    state.outbox = [{ status: "on-device" }, { status: "in-database" }];
    show();
    expect(screen.getByText("1 not in the database yet")).toBeTruthy();
    expect(screen.getByRole("status").getAttribute("data-state")).toBe(
      "waiting",
    );
  });

  it("does not claim a training entry reached the database", () => {
    state.training = true;
    show();
    expect(screen.getByText("Training only, nothing is sent")).toBeTruthy();
    expect(screen.queryByText("Everything is in the database")).toBeNull();
  });
});
