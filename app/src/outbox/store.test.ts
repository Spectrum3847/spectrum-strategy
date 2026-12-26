import { describe, expect, it } from "vitest";
import type { OutboxItem } from "./outbox";
import { withOtherTabs } from "./store";

const item = (id: string): OutboxItem => ({
  id,
  path: `scoutEntries/${id}`,
  data: {},
  label: id,
  createdAt: "2026-01-01T00:00:00.000Z",
  status: "on-device",
});

describe("withOtherTabs", () => {
  it("keeps stored items another tab saved", () => {
    const merged = withOtherTabs(
      [item("mine")],
      [item("theirs"), item("mine")],
      new Set(["mine"]),
    );
    expect(merged.map((i) => i.id)).toEqual(["mine", "theirs"]);
  });

  it("drops stored items this tab held and has since removed", () => {
    const merged = withOtherTabs(
      [item("b")],
      [item("a"), item("b")],
      new Set(["a", "b"]),
    );
    expect(merged.map((i) => i.id)).toEqual(["b"]);
  });

  it("writes this tab's copy of an item both hold", () => {
    const sent = { ...item("a"), status: "in-database" as const };
    const merged = withOtherTabs([sent], [item("a")], new Set(["a"]));
    expect(merged).toEqual([sent]);
  });

  it("handles nothing stored yet", () => {
    expect(withOtherTabs([item("a")], undefined, new Set(["a"]))).toEqual([
      item("a"),
    ]);
  });
});
