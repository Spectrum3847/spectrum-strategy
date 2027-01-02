import { describe, expect, it } from "vitest";
import { findPages } from "./pages";

const names = (text: string, ...roles: Parameters<typeof findPages>[1]) =>
  findPages(text, roles).map((p) => p.name);

describe("findPages", () => {
  it("matches the start of any word, ignoring case and hyphens", () => {
    expect(names("acc", "strategy")).toEqual(["Scouter accuracy"]);
    expect(names("trex", "strategy")).toEqual(["T-REx"]);
    expect(names("ccuracy", "strategy")).toEqual([]);
    expect(names("  ", "strategy")).toEqual([]);
  });

  it("offers only what the role can open", () => {
    expect(names("us", "strategy")).toEqual([]);
    expect(names("us", "admin")).toContain("Users");
    expect(names("sc", "mentor")).toEqual(["Schedule"]);
    expect(names("database", "scouter")).toEqual([]);
  });
});
