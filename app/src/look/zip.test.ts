import { describe, expect, it } from "vitest";
import { openZip } from "./zip";
import { buildZip } from "./zipFixture";

const text = async (blob: Blob) => blob.text();

describe("openZip", () => {
  it("reads stored and deflated files", async () => {
    const zip = await openZip(
      buildZip([
        { name: "look.json", data: '{"v":1}' },
        { name: "l0001.jpg", data: "A".repeat(5000), deflate: true },
      ]),
    );
    expect(await text(await zip.read("look.json"))).toBe('{"v":1}');
    expect(await text(await zip.read("l0001.jpg"))).toBe("A".repeat(5000));
  });

  it("finds files inside a folder by their bare name", async () => {
    const zip = await openZip(
      buildZip([
        { name: "3847/", data: "" },
        { name: "3847/look.json", data: "{}", deflate: true },
        { name: "__MACOSX/3847/._look.json", data: "x" },
        { name: ".DS_Store", data: "x" },
      ]),
    );
    expect(zip.has("look.json")).toBe(true);
    expect(zip.has("._look.json")).toBe(false);
    expect(zip.has(".DS_Store")).toBe(false);
    expect(zip.has("3847")).toBe(false);
  });

  it("stops inflating a file that is bigger than it claims", async () => {
    const zip = await openZip(
      buildZip([
        {
          name: "l0001.jpg",
          data: new Uint8Array(65 * 1024 * 1024),
          deflate: true,
          declaredSize: 1000,
        },
      ]),
    );
    await expect(zip.read("l0001.jpg")).rejects.toThrow("too large");
  });

  it("refuses a file that is not a zip", async () => {
    await expect(openZip(new Blob(["not a zip at all"]))).rejects.toThrow(
      "not a zip",
    );
  });

  it("refuses a name that is not in the zip", async () => {
    const zip = await openZip(buildZip([{ name: "a.jpg", data: "x" }]));
    await expect(zip.read("b.jpg")).rejects.toThrow("not in the zip");
  });

  it("reads a zip of many files", async () => {
    const files = Array.from({ length: 300 }, (_, i) => ({
      name: `l${String(i).padStart(4, "0")}.jpg`,
      data: `photo ${i}`,
    }));
    const zip = await openZip(buildZip(files));
    expect(await text(await zip.read("l0299.jpg"))).toBe("photo 299");
  });
});
