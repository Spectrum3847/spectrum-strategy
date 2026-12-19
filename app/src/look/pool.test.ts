import { describe, expect, it } from "vitest";
import { runPool } from "./pool";

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("runPool", () => {
  it("returns results in item order and never runs more than the limit", async () => {
    let running = 0;
    let peak = 0;
    const done: number[] = [];
    const results = await runPool(
      Array.from({ length: 20 }, (_, i) => i),
      4,
      async (n) => {
        running++;
        peak = Math.max(peak, running);
        await tick();
        running--;
        return n * 2;
      },
      (count) => done.push(count),
    );
    expect(results).toEqual(Array.from({ length: 20 }, (_, i) => i * 2));
    expect(peak).toBe(4);
    expect(done.at(-1)).toBe(20);
  });

  it("stops starting work after a failure and throws it", async () => {
    const started: number[] = [];
    await expect(
      runPool([1, 2, 3, 4, 5, 6, 7, 8], 2, async (n) => {
        started.push(n);
        await tick();
        if (n === 2) throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(started.length).toBeLessThan(8);
  });

  it("handles no items", async () => {
    expect(await runPool([], 4, async () => 1)).toEqual([]);
  });
});
