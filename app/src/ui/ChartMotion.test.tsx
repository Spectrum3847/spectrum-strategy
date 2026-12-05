// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChartMotion } from "./ChartMotion";
import { chartMotionMs, motionTailMs } from "./chartMotion";
import { useRowMotion } from "./useChartMotion";

let watched: { target: Element; run: () => void }[] = [];

class FakeObserver {
  constructor(private callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    watched.push({
      target,
      run: () =>
        this.callback(
          [{ target, isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        ),
    });
  }
  unobserve(target: Element) {
    watched = watched.filter((w) => w.target !== target);
  }
}

const reduced = (on: boolean) =>
  vi.stubGlobal("matchMedia", () => ({ matches: on }));

const phase = (container: HTMLElement) =>
  container.firstElementChild?.getAttribute("data-motion");

function Rows({ name }: { name: string }) {
  return (
    <ul {...useRowMotion(name)}>
      <li>a</li>
    </ul>
  );
}

const rowsPhase = (container: HTMLElement) =>
  container.firstElementChild?.getAttribute("data-rows");

const scrollIntoView = () =>
  act(() => {
    for (const w of [...watched]) w.run();
  });

beforeEach(() => {
  watched = [];
  vi.useFakeTimers();
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  reduced(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("ChartMotion", () => {
  it("holds the chart until it scrolls into view, plays, then stays still", () => {
    const { container } = render(<ChartMotion name="t-once">x</ChartMotion>);
    expect(phase(container)).toBe("wait");
    scrollIntoView();
    expect(phase(container)).toBe("in");
    act(() => {
      vi.advanceTimersByTime(chartMotionMs + motionTailMs + 100);
    });
    expect(phase(container)).toBe("still");
  });

  it("does not play again on a re-render or when the page comes back", () => {
    const first = render(<ChartMotion name="t-back">x</ChartMotion>);
    scrollIntoView();
    act(() => {
      vi.advanceTimersByTime(chartMotionMs + motionTailMs + 100);
    });
    first.rerender(<ChartMotion name="t-back">changed data</ChartMotion>);
    expect(phase(first.container)).toBe("still");
    first.unmount();

    const again = render(<ChartMotion name="t-back">x</ChartMotion>);
    expect(phase(again.container)).toBe("still");
    expect(watched).toHaveLength(0);
  });

  it("plays again when the shown set changes", () => {
    const { container, rerender } = render(
      <ChartMotion name="t-set:16">x</ChartMotion>,
    );
    scrollIntoView();
    act(() => {
      vi.advanceTimersByTime(chartMotionMs + motionTailMs + 100);
    });
    rerender(<ChartMotion name="t-set:32">x</ChartMotion>);
    expect(phase(container)).toBe("wait");
    scrollIntoView();
    expect(phase(container)).toBe("in");
  });

  it("is drawn at once with reduced motion", () => {
    reduced(true);
    const { container } = render(<ChartMotion name="t-reduced">x</ChartMotion>);
    expect(phase(container)).toBe("still");
    expect(watched).toHaveLength(0);
  });

  it("is drawn at once without IntersectionObserver", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { container } = render(<ChartMotion name="t-none">x</ChartMotion>);
    expect(phase(container)).toBe("still");
  });
});

describe("useRowMotion", () => {
  it("rises in once, then stays put through sorting and refreshes", () => {
    const { container, rerender } = render(<Rows name="t-rows" />);
    expect(rowsPhase(container)).toBe("wait");
    expect(container.firstElementChild?.hasAttribute("data-motion")).toBe(
      false,
    );
    scrollIntoView();
    expect(rowsPhase(container)).toBe("in");
    act(() => {
      vi.advanceTimersByTime(chartMotionMs + motionTailMs + 100);
    });
    rerender(<Rows name="t-rows" />);
    expect(rowsPhase(container)).toBe("still");
  });

  it("plays again for the next match", () => {
    const { container, rerender } = render(<Rows name="t-next:qm1" />);
    scrollIntoView();
    act(() => {
      vi.advanceTimersByTime(chartMotionMs + motionTailMs + 100);
    });
    rerender(<Rows name="t-next:qm2" />);
    expect(rowsPhase(container)).toBe("wait");
  });
});
