import { describe, expect, it, vi } from "vitest";
import type { Candidate } from "./candidates";
import type { Box } from "./finder";
import { type Reader, readBumper } from "./read";
import { confirmAt, MODEL_VERSION } from "./result";

const wide: Box = { cx: 50, cy: 20, w: 80, h: 20, ang: 0 };

function reader(boxes: Box[], answers: (Candidate & { fabric?: number })[]) {
  const read = vi.fn<Reader<string>["read"]>();
  for (const { fabric = 1, ...a } of answers)
    read.mockResolvedValueOnce({ ...a, fabric: () => fabric });
  read.mockResolvedValue({ team: null, legibility: 0, fabric: () => 1 });
  return { find: async () => boxes, read } satisfies Reader<string>;
}

describe("readBumper", () => {
  it("confirms when the form's team reads at the threshold", async () => {
    const r = reader([wide], [{ team: 1111, legibility: 0.8 }]);
    const out = await readBumper(r, "img", 1111, [1111, 2222], 5);
    expect(out).toMatchObject({
      ok: true,
      team: 1111,
      legibility: 0.8,
      best: 1111,
      bestLegibility: 0.8,
      at: 5,
      v: MODEL_VERSION,
    });
  });

  it("does not confirm below the threshold", async () => {
    const r = reader([wide], [{ team: 1111, legibility: 0.49 }]);
    expect((await readBumper(r, "img", 1111, [1111], 0)).ok).toBe(false);
    const edge = reader([wide], [{ team: 1111, legibility: 0.5 }]);
    expect((await readBumper(edge, "img", 1111, [1111], 0)).ok).toBe(true);
  });

  it("does not confirm when another team reads better, and keeps the best", async () => {
    const r = reader(
      [wide],
      [
        { team: 2222, legibility: 0.9 },
        { team: 1111, legibility: 0.3 },
      ],
    );
    expect(await readBumper(r, "img", 1111, [1111, 2222], 0)).toMatchObject({
      ok: false,
      legibility: 0.3,
      best: 2222,
      bestLegibility: 0.9,
    });
  });

  it("takes the form team's best reading across boxes and turns", async () => {
    const r = reader(
      [wide, { ...wide, cx: 10 }],
      [
        { team: 1111, legibility: 0.2 },
        { team: 1111, legibility: 0.7 },
        { team: 3333, legibility: 0.4 },
      ],
    );
    const out = await readBumper(r, "img", 1111, [1111, 3333], 0);
    expect(out.legibility).toBe(0.7);
    expect(r.read).toHaveBeenCalledTimes(12);
  });

  it("adds the form's team to the teams to choose from", async () => {
    const r = reader([wide], []);
    await readBumper(r, "img", 3847, [1111, 2222], 0);
    expect(r.read.mock.calls[0]?.[2]).toEqual([1111, 2222, 3847]);
    const r2 = reader([wide], []);
    await readBumper(r2, "img", 1111, [1111, 2222], 0);
    expect(r2.read.mock.calls[0]?.[2]).toEqual([1111, 2222]);
  });

  it("never confirms a 1 or 2 digit team, and needs 0.95 for 3 digits", async () => {
    const short = reader([wide], [{ team: 59, legibility: 0.99 }]);
    expect((await readBumper(short, "img", 59, [59], 0)).ok).toBe(false);
    const three = reader([wide], [{ team: 125, legibility: 0.94 }]);
    expect((await readBumper(three, "img", 125, [125], 0)).ok).toBe(false);
    const clear = reader([wide], [{ team: 125, legibility: 0.95 }]);
    expect((await readBumper(clear, "img", 125, [125], 0)).ok).toBe(true);
    expect(confirmAt(1111)).toBe(0.5);
    expect(confirmAt(10349)).toBe(0.5);
  });

  it("drops a weak read that is not on bumper fabric", async () => {
    const off = reader([wide], [{ team: 1111, legibility: 0.8, fabric: 0.29 }]);
    expect(await readBumper(off, "img", 1111, [1111], 0)).toMatchObject({
      ok: false,
      best: null,
    });
    const on = reader([wide], [{ team: 1111, legibility: 0.8, fabric: 0.3 }]);
    expect((await readBumper(on, "img", 1111, [1111], 0)).ok).toBe(true);
    const clear = reader([wide], [{ team: 1111, legibility: 0.9, fabric: 0 }]);
    expect((await readBumper(clear, "img", 1111, [1111], 0)).ok).toBe(true);
  });

  it("finds nothing to read as not confirmed, with no best match", async () => {
    const out = await readBumper(reader([], []), "img", 1111, [1111], 0);
    expect(out).toMatchObject({ ok: false, legibility: 0, best: null });
  });
});
