import { describe, expect, it, vi } from "vitest";
import { TabWatch } from "./otherTabs";

function channel() {
  return { postMessage: vi.fn(), close: vi.fn(), onmessage: null };
}

describe("TabWatch", () => {
  it("counts other tabs and answers a new one", () => {
    const ch = channel();
    const watch = new TabWatch(ch, "me", () => 0);
    const changed = vi.fn();
    watch.subscribe(changed);
    watch.receive({ type: "hello", id: "other" });
    expect(watch.count()).toBe(1);
    expect(ch.postMessage).toHaveBeenCalledWith({ type: "here", id: "me" });
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("ignores its own messages and junk", () => {
    const watch = new TabWatch(channel(), "me", () => 0);
    watch.receive({ type: "hello", id: "me" });
    watch.receive(undefined);
    expect(watch.count()).toBe(0);
  });

  it("forgets a tab that closed or went quiet", () => {
    let now = 0;
    const watch = new TabWatch(channel(), "me", () => now);
    watch.receive({ type: "here", id: "a" });
    watch.receive({ type: "here", id: "b" });
    watch.receive({ type: "bye", id: "a" });
    expect(watch.count()).toBe(1);
    now = 200_000;
    watch.prune();
    expect(watch.count()).toBe(0);
  });
});
