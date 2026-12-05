import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = join(__dirname, "..");
const css = readFileSync(join(__dirname, "app.css"), "utf8");

const block = css.match(
  /\/\* Typed text wraps[\s\S]*?\*\/\s*([^{]+)\{\s*overflow-wrap: anywhere;\s*min-width: 0;\s*\}/,
);
const selectors = (block?.[1] ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? sources(join(dir, e.name))
      : /\.tsx$/.test(e.name) && !/\.test\./.test(e.name)
        ? [readFileSync(join(dir, e.name), "utf8")]
        : [],
  );
const code = sources(src).join("\n");

describe("long text wraps", () => {
  it("has the rule", () => {
    expect(selectors.length).toBeGreaterThan(10);
  });

  it("covers the screens that show typed text", () => {
    for (const c of [
      ".trait-tile",
      ".trait-text",
      ".trait-look",
      ".guide-row",
      ".announce-item",
      ".announce-banner",
      ".announce-text",
      ".team-comment",
      ".match-comments li",
      ".trait-editor",
      ".photo-view-row",
    ]) {
      expect(selectors, c).toContain(c);
    }
  });

  it("names only classes a component still uses", () => {
    for (const s of selectors) {
      const classes = s.match(/\.[a-z][\w-]*/g) ?? [];
      const own = classes[0]?.slice(1) ?? "";
      expect(code.includes(own), s).toBe(true);
    }
  });
});

describe("button labels", () => {
  it("stay on one line", () => {
    const btn = css.match(/\n\.btn \{([^}]*)\}/)?.[1] ?? "";
    expect(btn).toContain("white-space: nowrap;");
  });
});
