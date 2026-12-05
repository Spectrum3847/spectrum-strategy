import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));

const cssFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? cssFiles(`${dir}${e.name}/`)
      : e.name.endsWith(".css")
        ? [`${dir}${e.name}`]
        : [],
  );

const stripe = new RegExp(
  [
    String.raw`border-(?:left|right|inline-start|inline-end)(?:-width)?\s*:[^;]*(?<![\d.])(?:[2-9]|\d{2,})(?:\.\d+)?px`,
    String.raw`box-shadow\s*:\s*inset\s+-?\d+(?:\.\d+)?px\s+0\s`,
  ].join("|"),
);

describe("design rules", () => {
  it("has no side stripe wider than 1px in any stylesheet", () => {
    const found = cssFiles(root).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, i) =>
          stripe.test(line) ? [`${file.slice(root.length + 1)}:${i + 1}`] : [],
        ),
    );
    expect(found).toEqual([]);
  });

  it("recognizes the stripe forms it guards against", () => {
    for (const css of [
      "border-left: 4px solid red;",
      "border-left: solid 3px var(--x);",
      "border-inline-start-width: 2px;",
      "border-right: 10px solid red;",
      "box-shadow: inset 4px 0 0 red;",
    ]) {
      expect(stripe.test(css)).toBe(true);
    }
    for (const css of [
      "border-left: 1px solid red;",
      "border-left: 0;",
      "border-top: 4px solid red;",
      "border-left-color: red;",
    ]) {
      expect(stripe.test(css)).toBe(false);
    }
  });
});
