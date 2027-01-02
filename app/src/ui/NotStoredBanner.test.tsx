// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { reportNotStored } from "../outbox/notStored";
import { NotStoredBanner } from "./NotStoredBanner";

afterEach(() => {
  cleanup();
  act(() => reportNotStored({ writes: false, photos: 0 }));
});

describe("NotStoredBanner", () => {
  it("shows nothing while the device stores everything", () => {
    const { container } = render(<NotStoredBanner />);
    expect(container.innerHTML).toBe("");
  });

  it("names what the device could not store", () => {
    render(<NotStoredBanner />);
    act(() => reportNotStored({ writes: true, photos: 2 }));
    expect(screen.getByRole("alert").textContent).toContain(
      "This device could not store saved changes and 2 photos.",
    );
    act(() => reportNotStored({ writes: false, photos: 1 }));
    expect(screen.getByRole("alert").textContent).toContain(
      "could not store 1 photo.",
    );
  });
});
