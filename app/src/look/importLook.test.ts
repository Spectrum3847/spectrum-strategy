import { describe, expect, it, vi } from "vitest";
import type { Outcome } from "../photos/state";
import {
  type ImportDeps,
  prepareLook,
  removeKeys,
  uploadWithRetry,
} from "./importLook";
import { openZip } from "./zip";
import { buildZip } from "./zipFixture";

const ok = (n: number): Outcome => ({
  type: "response",
  status: 201,
  key: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}.webp`,
});

function look(count: number, extra: Record<string, unknown> = {}) {
  const frames = Array.from({ length: count }, (_, i) => ({
    f: `l${String(i).padStart(4, "0")}.jpg`,
    az: (i * 2 * Math.PI) / count - Math.PI,
    el: 0.1,
  }));
  const files = [
    {
      name: "look.json",
      data: JSON.stringify({
        v: 1,
        w: 1024,
        h: 768,
        bg: "#8a8a90",
        frames,
        ...extra,
      }),
      deflate: true,
    },
    ...frames.map((f) => ({ name: f.f, data: `jpeg ${f.f}` })),
  ];
  return { frames, zip: buildZip(files) };
}

function deps(over: Partial<ImportDeps> = {}) {
  let n = 0;
  const base: ImportDeps = {
    open: openZip,
    encode: vi.fn(async (frame: Blob) => ({
      blob: new Blob([await frame.text()], { type: "image/webp" }),
      w: 720,
      h: 540,
    })),
    upload: vi.fn(async () => ok(++n)),
    remove: vi.fn(async () => true),
  };
  return { ...base, ...over };
}

const input = (file: Blob, extra = {}) => ({
  file,
  team: 3847,
  eventKey: "2027test",
  uid: "u1",
  name: "Lead A",
  now: new Date("2027-03-05T18:00:00.000Z"),
  onProgress: vi.fn(),
  ...extra,
});

describe("prepareLook", () => {
  it("keeps at most 360 photos of a thousand and lists them in the document", async () => {
    const { zip } = look(1000);
    const d = deps();
    const { document, keys } = await prepareLook(input(zip), d);
    expect(d.upload).toHaveBeenCalledTimes(360);
    expect(keys).toHaveLength(360);
    expect(document.frameKeys).toHaveLength(360);
    expect(document.azs).toHaveLength(360);
    expect(document).toMatchObject({
      id: "2027test_3847",
      w: 720,
      h: 540,
      bg: "#8a8a90",
      sourceCount: 1000,
      turnDeg: 360,
    });
  });

  it("keeps a small look-around whole and reports progress", async () => {
    const { zip } = look(40);
    const i = input(zip);
    await prepareLook(i, deps());
    expect(i.onProgress).toHaveBeenLastCalledWith(40, 40);
  });

  it("leaves out a photo the zip does not hold", async () => {
    const { frames } = look(20);
    const zip = buildZip([
      { name: "look.json", data: JSON.stringify({ frames }) },
      ...frames.slice(0, 15).map((f) => ({ name: f.f, data: "x" })),
    ]);
    const { document } = await prepareLook(input(zip), deps());
    expect(document.frameKeys).toHaveLength(15);
  });

  it("refuses a zip for another team", async () => {
    const { zip } = look(20, { team: 254 });
    await expect(prepareLook(input(zip), deps())).rejects.toThrow(
      "made for team 254, not team 3847",
    );
  });

  it("refuses too few photos and a missing look.json", async () => {
    await expect(prepareLook(input(look(5).zip), deps())).rejects.toThrow(
      "Too few",
    );
    await expect(
      prepareLook(input(buildZip([{ name: "a.jpg", data: "x" }])), deps()),
    ).rejects.toThrow("no look.json");
  });

  it("removes the photos already sent when an upload is refused", async () => {
    const { zip } = look(30);
    let n = 0;
    const d = deps({
      upload: vi.fn(async () =>
        ++n === 10 ? ({ type: "response", status: 403 } as Outcome) : ok(n),
      ),
    });
    await expect(prepareLook(input(zip), d)).rejects.toThrow("refused");
    const removed = (d.remove as ReturnType<typeof vi.fn>).mock.calls.length;
    expect(removed).toBeGreaterThan(0);
    expect(removed).toBeLessThan(30);
  });

  it("refuses a photo still over the Worker's cap after compressing", async () => {
    const { zip } = look(20);
    const d = deps({
      encode: async () => ({
        blob: new Blob([new Uint8Array(2 * 1024 * 1024 + 1)]),
        w: 720,
        h: 540,
      }),
    });
    await expect(prepareLook(input(zip), d)).rejects.toThrow("too large");
    expect(d.upload).not.toHaveBeenCalled();
  });
});

describe("uploadWithRetry", () => {
  const blob = new Blob(["x"]);

  it("tries again after a dropped connection", async () => {
    const upload = vi
      .fn<(b: Blob) => Promise<Outcome>>()
      .mockResolvedValueOnce({ type: "network" })
      .mockResolvedValueOnce({ type: "response", status: 503 })
      .mockResolvedValueOnce(ok(1));
    expect(await uploadWithRetry(upload, blob)).toContain("00000000");
    expect(upload).toHaveBeenCalledTimes(3);
  });

  it("gives up after three tries", async () => {
    const upload = vi.fn(async (): Promise<Outcome> => ({ type: "network" }));
    await expect(uploadWithRetry(upload, blob)).rejects.toThrow("dropped");
    expect(upload).toHaveBeenCalledTimes(3);
  });

  it("does not retry a refusal", async () => {
    const upload = vi.fn(
      async (): Promise<Outcome> => ({ type: "response", status: 413 }),
    );
    await expect(uploadWithRetry(upload, blob)).rejects.toThrow("(413)");
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it("says why an upload is unavailable", async () => {
    const upload = vi.fn(
      async (): Promise<Outcome> => ({
        type: "unavailable",
        reason: "offline",
      }),
    );
    await expect(uploadWithRetry(upload, blob)).rejects.toThrow(
      "Connect to the internet",
    );
  });
});

describe("removeKeys", () => {
  it("counts a refused or thrown delete as left over and tries every key", async () => {
    const tried: string[] = [];
    const left = await removeKeys(
      async (key) => {
        tried.push(key);
        if (key === "b") throw new Error("offline");
        return key !== "c";
      },
      ["a", "b", "c", "d"],
    );
    expect(left).toBe(2);
    expect(tried.sort()).toEqual(["a", "b", "c", "d"]);
  });
});
