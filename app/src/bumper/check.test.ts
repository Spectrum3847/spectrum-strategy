import { describe, expect, it, vi } from "vitest";
import { createChecker, retryAfterMs } from "./check";
import { type BumperResult, MODEL_VERSION } from "./result";
import { createResultStore } from "./store";

const result = (over: Partial<BumperResult> = {}): BumperResult => ({
  ok: true,
  team: 1111,
  legibility: 0.9,
  best: 1111,
  bestLegibility: 0.9,
  at: 1,
  v: MODEL_VERSION,
  ...over,
});

function setup(available = true) {
  const saved = { value: {} as Record<string, BumperResult> };
  const store = createResultStore({
    load: () => saved.value,
    save: (t) => {
      saved.value = t;
    },
  });
  const run = vi.fn(async () => result());
  const clock = { t: 0 };
  const checker = createChecker({
    store,
    run,
    available: () => available,
    now: () => clock.t,
  });
  const job = (
    ids: string[],
    blob: () => Blob | null = () => new Blob(["x"]),
  ) => ({
    ids,
    team: 1111,
    teams: [1111, 2222],
    blob,
  });
  return { store, run, checker, job, saved, clock };
}

describe("checker", () => {
  it("checks a photo in the background and stores the result by its id", async () => {
    const { store, run, checker, job, saved } = setup();
    const done = checker.check(job(["a"]));
    expect(checker.busy(["a"])).toBe(true);
    await done;
    expect(checker.busy(["a"])).toBe(false);
    expect(run).toHaveBeenCalledOnce();
    expect(store.get(["a"])?.ok).toBe(true);
    expect(Object.keys(saved.value)).toEqual(["a"]);
  });

  it("lets a second caller wait on the running check", async () => {
    const { run, checker, job } = setup();
    await Promise.all([checker.check(job(["a"])), checker.check(job(["a"]))]);
    expect(run).toHaveBeenCalledOnce();
  });

  it("does not check a photo that already has a current result", async () => {
    const { run, checker, job, store } = setup();
    store.put("a", result());
    await checker.check(job(["a"]));
    expect(run).not.toHaveBeenCalled();
  });

  it("checks again when the result is from another model version", async () => {
    const { run, checker, job, store } = setup();
    store.put("a", result({ v: "older" }));
    await checker.check(job(["a"]));
    expect(run).toHaveBeenCalledOnce();
  });

  it("finds a result filed under another id of the same photo", async () => {
    const { run, checker, job, store, saved } = setup();
    store.put("item-1", result());
    await checker.check(job(["key-1.jpg", "item-1"]));
    expect(run).not.toHaveBeenCalled();
    expect(store.get(["key-1.jpg"])?.ok).toBe(true);
    expect(Object.keys(saved.value).sort()).toEqual(["item-1", "key-1.jpg"]);
  });

  it("does nothing when the device cannot run the models", async () => {
    const { run, checker, job } = setup(false);
    await checker.check(job(["a"]));
    expect(run).not.toHaveBeenCalled();
    expect(checker.busy(["a"])).toBe(false);
  });

  it("runs one photo at a time", async () => {
    const { checker, job, run } = setup();
    let live = 0;
    let most = 0;
    run.mockImplementation(async () => {
      live++;
      most = Math.max(most, live);
      await new Promise((r) => setTimeout(r, 5));
      live--;
      return result();
    });
    await Promise.all([checker.check(job(["a"])), checker.check(job(["b"]))]);
    expect(run).toHaveBeenCalledTimes(2);
    expect(most).toBe(1);
  });

  it("keeps a failure quiet and does not retry that photo right away", async () => {
    const { run, checker, job, store } = setup();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    run.mockRejectedValueOnce(new Error("no engine"));
    await checker.check(job(["a"]));
    expect(store.get(["a"])).toBeNull();
    expect(checker.busy(["a"])).toBe(false);
    await checker.check(job(["a"]));
    expect(run).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("skips a photo whose bytes are not available, and tries again later", async () => {
    const { run, checker, job } = setup();
    await checker.check(job(["a"], () => null));
    expect(run).not.toHaveBeenCalled();
    expect(checker.busy(["a"])).toBe(false);
    await checker.check(job(["a"]));
    expect(run).toHaveBeenCalledOnce();
  });

  it("treats a photo's other id as the same running check", async () => {
    const { run, checker, job } = setup();
    const first = checker.check(job(["item-1"]));
    expect(checker.busy(["key-1.jpg", "item-1"])).toBe(true);
    await Promise.all([first, checker.check(job(["key-1.jpg", "item-1"]))]);
    expect(run).toHaveBeenCalledOnce();
  });
  it("tries a failed photo again once the retry wait has passed", async () => {
    const { run, checker, job, store, clock } = setup();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    run.mockRejectedValueOnce(new Error("timeout"));
    await checker.check(job(["a"]));
    clock.t += retryAfterMs - 1;
    await checker.check(job(["a"]));
    expect(run).toHaveBeenCalledOnce();
    clock.t += 1;
    await checker.check(job(["a"]));
    expect(run).toHaveBeenCalledTimes(2);
    expect(store.get(["a"])?.ok).toBe(true);
    warn.mockRestore();
  });

  it("tries a failed photo again after retryFailed", async () => {
    const { run, checker, job, store } = setup();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    run.mockRejectedValueOnce(new Error("offline"));
    await checker.check(job(["a"]));
    checker.retryFailed();
    await checker.check(job(["a"]));
    expect(run).toHaveBeenCalledTimes(2);
    expect(store.get(["a"])?.ok).toBe(true);
    warn.mockRestore();
  });
});

describe("result store", () => {
  it("tells listeners when a result lands", () => {
    const { store } = setup();
    const seen = vi.fn();
    store.subscribe(seen);
    const before = store.version();
    store.put("a", result());
    expect(seen).toHaveBeenCalled();
    expect(store.version()).toBeGreaterThan(before);
  });

  it("reads without writing, even under a later id", () => {
    const { store, saved } = setup();
    store.put("item-1", result());
    const before = saved.value;
    expect(store.get(["key-1.jpg", "item-1"])?.ok).toBe(true);
    expect(saved.value).toBe(before);
  });

  it("keeps the newest 300 results", () => {
    const { store } = setup();
    for (let i = 0; i < 305; i++) store.put(`p${i}`, result({ at: i }));
    expect(store.get(["p0"])).toBeNull();
    expect(store.get(["p4"])).toBeNull();
    expect(store.get(["p5"])).not.toBeNull();
    expect(store.get(["p304"])).not.toBeNull();
  });
});
