import { describe, expect, it, vi } from "vitest";
import { createEncoder } from "./encode";

const canvas = (types: string[]) => {
  const toBlob = vi.fn((cb: (b: Blob | null) => void, type?: string) =>
    cb(
      new Blob(["x"], {
        type: type && types.includes(type) ? type : "image/png",
      }),
    ),
  );
  return { toBlob };
};

describe("createEncoder", () => {
  it("uses WebP where the browser encodes it", async () => {
    const c = canvas(["image/webp", "image/jpeg"]);
    expect((await createEncoder()(c)).type).toBe("image/webp");
    expect(c.toBlob).toHaveBeenCalledTimes(1);
  });

  it("falls back to JPEG when WebP comes back as PNG, and remembers it", async () => {
    const encode = createEncoder();
    const c = canvas(["image/jpeg"]);
    expect((await encode(c)).type).toBe("image/jpeg");
    expect((await encode(c)).type).toBe("image/jpeg");
    expect(c.toBlob).toHaveBeenCalledTimes(3);
  });

  it("fails when nothing encodes", async () => {
    const c = { toBlob: (cb: (b: Blob | null) => void) => cb(null) };
    await expect(createEncoder()(c)).rejects.toThrow("could not be encoded");
  });
});
