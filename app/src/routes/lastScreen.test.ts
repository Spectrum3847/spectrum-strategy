import { describe, expect, it } from "vitest";
import { destination, inSection, remember } from "./lastScreen";

const sections = ["/", "/scout", "/teams", "/picks"];

describe("inSection", () => {
  it("matches a path, its children and nothing that only shares a prefix", () => {
    expect(inSection("/picks", "/picks")).toBe(true);
    expect(inSection("/picks/playoffs", "/picks")).toBe(true);
    expect(inSection("/pickstand", "/picks")).toBe(false);
    expect(inSection("/", "/")).toBe(true);
    expect(inSection("/teams", "/")).toBe(false);
  });
});

describe("remember", () => {
  it("keeps the path and the query under the section", () => {
    expect(remember({}, sections, "/picks", "?view=draft")).toEqual({
      "/picks": "/picks?view=draft",
    });
  });

  it("files a deep path under its section", () => {
    expect(remember({}, sections, "/teams/1111", "")).toEqual({
      "/teams": "/teams/1111",
    });
  });

  it("ignores a path outside every section", () => {
    const before = { "/picks": "/picks" };
    expect(remember(before, sections, "/settings", "")).toBe(before);
  });

  it("returns the same object when nothing changed", () => {
    const before = { "/teams": "/teams/1111" };
    expect(remember(before, sections, "/teams/1111", "")).toBe(before);
  });
});

describe("destination", () => {
  const screens = { "/picks": "/picks?view=draft", "/teams": "/teams/1111" };

  it("returns a section to the screen it was left on", () => {
    expect(destination(screens, "/picks", "/teams/1111")).toBe(
      "/picks?view=draft",
    );
  });

  it("sends the open section to its root", () => {
    expect(destination(screens, "/picks", "/picks")).toBe("/picks");
    expect(destination(screens, "/teams", "/teams/1111")).toBe("/teams");
  });

  it("falls back to the root of a section never visited", () => {
    expect(destination(screens, "/scout", "/picks")).toBe("/scout");
  });
});
