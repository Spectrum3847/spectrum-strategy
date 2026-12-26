// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nexusKey } from "./nexusKey";

vi.mock("../scout/remote", () => ({ fetchNexusKey: vi.fn() }));

beforeEach(() => localStorage.clear());

describe("nexusKey", () => {
  it("returns the team key and keeps it on the device", async () => {
    expect(await nexusKey(() => Promise.resolve("abc"))).toBe("abc");
    const offline = () => Promise.reject(new Error("offline"));
    expect(await nexusKey(offline)).toBe("abc");
  });

  it("is null when no admin set one, and forgets an old one", async () => {
    await nexusKey(() => Promise.resolve("abc"));
    expect(await nexusKey(() => Promise.resolve(null))).toBeNull();
    const offline = () => Promise.reject(new Error("offline"));
    expect(await nexusKey(offline)).toBeNull();
  });

  it("is null offline with nothing kept", async () => {
    const offline = () => Promise.reject(new Error("offline"));
    expect(await nexusKey(offline)).toBeNull();
  });
});
