// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { deliverFile } from "./deliverFile";

describe("deliverFile", () => {
  const blob = new Blob(["x"], { type: "image/png" });

  it("shares a file when the browser can", async () => {
    const share = vi.fn(async () => undefined);
    const save = vi.fn();
    const out = await deliverFile(
      blob,
      "a.png",
      "Match 1",
      { canShare: () => true, share },
      save,
    );
    expect(out).toBe("shared");
    expect(share).toHaveBeenCalledOnce();
    expect(save).not.toHaveBeenCalled();
  });

  it("downloads when files cannot be shared", async () => {
    const save = vi.fn();
    const out = await deliverFile(
      blob,
      "a.png",
      "Match 1",
      { canShare: () => false, share: vi.fn() },
      save,
    );
    expect(out).toBe("downloaded");
    expect(save).toHaveBeenCalledWith(blob, "a.png");
  });

  it("downloads when there is no share API", async () => {
    const save = vi.fn();
    expect(await deliverFile(blob, "a.png", "t", {}, save)).toBe("downloaded");
  });

  it("does nothing more when the share sheet is cancelled", async () => {
    const save = vi.fn();
    const share = vi.fn(async () => {
      throw new DOMException("cancelled", "AbortError");
    });
    const out = await deliverFile(
      blob,
      "a.png",
      "t",
      { canShare: () => true, share },
      save,
    );
    expect(out).toBe("cancelled");
    expect(save).not.toHaveBeenCalled();
  });

  it("downloads when sharing fails for another reason", async () => {
    const save = vi.fn();
    const share = vi.fn(async () => {
      throw new DOMException("no", "NotAllowedError");
    });
    const out = await deliverFile(
      blob,
      "a.png",
      "t",
      { canShare: () => true, share },
      save,
    );
    expect(out).toBe("downloaded");
    expect(save).toHaveBeenCalled();
  });
});
