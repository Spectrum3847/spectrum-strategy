// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetNet } from "./fakeService";
import { PhotoViewer, type ViewerPhoto } from "./PhotoViewer";

vi.mock("./service", () => import("./fakeService"));

const photos: ViewerPhoto[] = [
  {
    id: "a",
    source: { key: "a.jpg" },
    label: "Team 1111, Corner",
    detail: "Looks OK",
  },
  { id: "b", source: { key: "b.jpg" }, label: "Team 1111, Opposite corner" },
  { id: "c", source: { key: "c.jpg" }, label: "Team 1111, Mechanism close-up" },
];

function show(over: Partial<Parameters<typeof PhotoViewer>[0]> = {}) {
  const onClose = vi.fn();
  render(<PhotoViewer photos={photos} start={0} onClose={onClose} {...over} />);
  return { onClose };
}

beforeEach(() => {
  resetNet();
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
});
afterEach(cleanup);

const dialog = () => screen.getByRole("dialog", { hidden: true });

describe("photo viewer", () => {
  it("opens on the chosen photo with its check result", () => {
    show({ start: 1 });
    expect(dialog().getAttribute("aria-label")).toBe(
      "Photo viewer, Team 1111, Opposite corner",
    );
    expect(screen.getByText("2 of 3")).toBeTruthy();
  });

  it("shows the checks for the photo", () => {
    show();
    expect(screen.getByText("Looks OK")).toBeTruthy();
  });

  it("moves between photos with the arrow keys and wraps", () => {
    show();
    fireEvent.keyDown(dialog(), { key: "ArrowRight" });
    expect(screen.getByText("2 of 3")).toBeTruthy();
    fireEvent.keyDown(dialog(), { key: "ArrowLeft" });
    fireEvent.keyDown(dialog(), { key: "ArrowLeft" });
    expect(screen.getByText("3 of 3")).toBeTruthy();
  });

  it("zooms with the keys and the buttons, and stops at 800%", () => {
    show();
    const zoom = () => screen.getByLabelText("Zoom").textContent;
    expect(zoom()).toBe("100%");
    fireEvent.keyDown(dialog(), { key: "+" });
    expect(zoom()).toBe("150%");
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(zoom()).toBe("225%");
    for (let i = 0; i < 12; i++) fireEvent.keyDown(dialog(), { key: "+" });
    expect(zoom()).toBe("800%");
    fireEvent.keyDown(dialog(), { key: "0" });
    expect(zoom()).toBe("100%");
  });

  it("zooms with the scroll wheel", () => {
    show();
    const stage = dialog().querySelector(".pv-stage") as HTMLElement;
    fireEvent.wheel(stage, { deltaY: -200 });
    expect(
      Number.parseInt(screen.getByLabelText("Zoom").textContent ?? "", 10),
    ).toBeGreaterThan(100);
  });

  it("zooms on a double tap and back out on another", () => {
    show();
    const stage = dialog().querySelector(".pv-stage") as HTMLElement;
    const tap = () => {
      fireEvent.pointerDown(stage, { pointerId: 1, clientX: 10, clientY: 10 });
      fireEvent.pointerUp(stage, { pointerId: 1, clientX: 10, clientY: 10 });
    };
    tap();
    tap();
    expect(screen.getByLabelText("Zoom").textContent).toBe("300%");
    tap();
    tap();
    expect(screen.getByLabelText("Zoom").textContent).toBe("100%");
  });

  it("measures with taps instead of zooming, and keeps the bumper height", () => {
    localStorage.clear();
    show();
    fireEvent.click(screen.getByRole("button", { name: "Measure" }));
    expect(
      screen
        .getByRole("button", { name: "Measure" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByText(/bumper fabric starts at the top/)).toBeTruthy();
    const stage = dialog().querySelector(".pv-stage") as HTMLElement;
    for (let i = 0; i < 2; i++) {
      fireEvent.pointerDown(stage, { pointerId: 1, clientX: 10, clientY: 10 });
      fireEvent.pointerUp(stage, { pointerId: 1, clientX: 10, clientY: 10 });
    }
    expect(screen.getByLabelText("Zoom").textContent).toBe("100%");
    const height = screen.getByLabelText("Bumper height (in)");
    fireEvent.keyDown(height, { key: "ArrowRight" });
    fireEvent.keyDown(height, { key: "0" });
    expect(screen.getByText("1 of 3")).toBeTruthy();
    expect(screen.getByLabelText("Zoom").textContent).toBe("100%");
    fireEvent.change(height, { target: { value: "40" } });
    fireEvent.blur(height);
    expect((height as HTMLInputElement).value).toBe("12");
    expect(localStorage.getItem("ss.photos.bumperIn")).toBe("12");
  });

  it("swipes to the next photo", () => {
    show();
    const stage = dialog().querySelector(".pv-stage") as HTMLElement;
    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 300, clientY: 100 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 100, clientY: 105 });
    expect(screen.getByText("2 of 3")).toBeTruthy();
  });

  it("keeps Close in the top bar", () => {
    const { onClose } = show();
    const bar = dialog().querySelector(".pv-bar") as HTMLElement;
    fireEvent.click(within(bar).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("offers no delete without a handler", () => {
    show();
    expect(screen.queryByRole("button", { name: "Delete photo" })).toBeNull();
  });

  it("asks before deleting, and keeps the photo on Keep", () => {
    const onDelete = vi.fn();
    show({ onDelete });
    fireEvent.click(screen.getByRole("button", { name: "Delete photo" }));
    expect(screen.getByText("Delete this photo?")).toBeTruthy();
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Keep" }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete photo" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledWith(photos[0]);
  });

  it("closes itself when the last photo is gone", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <PhotoViewer photos={photos} start={0} onClose={onClose} />,
    );
    rerender(<PhotoViewer photos={[]} start={0} onClose={onClose} />);
    expect(onClose).toHaveBeenCalled();
  });

  it("falls back to the last photo when the current one is deleted at the end", () => {
    const { rerender } = render(
      <PhotoViewer photos={photos} start={2} onClose={() => undefined} />,
    );
    rerender(
      <PhotoViewer
        photos={photos.slice(0, 2)}
        start={2}
        onClose={() => undefined}
      />,
    );
    expect(screen.getByText("2 of 2")).toBeTruthy();
  });
});
