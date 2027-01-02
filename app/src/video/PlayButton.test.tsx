// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlayButton } from "./PlayButton";

const store = vi.hoisted(() => ({ played: true }));
vi.mock("./playerStore", () => ({ playMatch: () => store.played }));

afterEach(cleanup);

const show = (onPlay: () => void) =>
  render(
    <PlayButton
      eventKey="2027test"
      match={{ key: "2027test_qm1", red: [1, 2, 3], blue: [4, 5, 6] }}
      label="Q1"
      videos={{
        status: "ready",
        videos: { "2027test_qm1": [{ id: "abcdefghijk", start: 0 }] },
        checkedAt: null,
      }}
      onPlay={onPlay}
    />,
  );

describe("PlayButton", () => {
  it("calls onPlay once the player opened", () => {
    store.played = true;
    const onPlay = vi.fn();
    show(onPlay);
    fireEvent.click(screen.getByRole("button", { name: "Play Q1 video" }));
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it("does not call onPlay when no player opened", () => {
    store.played = false;
    const onPlay = vi.fn();
    show(onPlay);
    fireEvent.click(screen.getByRole("button", { name: "Play Q1 video" }));
    expect(onPlay).not.toHaveBeenCalled();
  });
});
