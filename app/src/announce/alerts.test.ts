import { describe, expect, it } from "vitest";
import { alertBody, alertsFor, maxAlerts } from "./alerts";
import { type Received, unread, unreadMaxAgeMs } from "./model";

const now = Date.parse("2027-03-05T18:00:00.000Z");

const item = (batch: string, over: Partial<Received> = {}): Received => ({
  batch,
  kind: "note",
  title: `Title ${batch}`,
  text: "Body",
  href: "",
  group: "",
  eventKey: "2027test",
  authorUid: "lead",
  authorName: "Lead",
  updatedAt: new Date(now - 60_000).toISOString(),
  ...over,
});

const pick = (
  received: Received[],
  read: string[] = [],
  accounts: string[] = ["me"],
  alerted: string[] = [],
) =>
  alertsFor(unread(received, read, now), accounts, new Set(alerted)).map(
    (r) => r.batch,
  );

describe("alertsFor", () => {
  it("picks a new message from someone else", () => {
    expect(pick([item("a")])).toEqual(["a"]);
  });

  it("skips what this account sent, under any of its linked accounts", () => {
    const sent = [item("a", { authorUid: "me-linked" }), item("b")];
    expect(pick(sent, [], ["me", "me-linked"])).toEqual(["b"]);
  });

  it("skips a message already read on this device", () => {
    expect(pick([item("a"), item("b")], ["a"])).toEqual(["b"]);
  });

  it("skips a message older than the unread age", () => {
    const old = item("a", {
      updatedAt: new Date(now - unreadMaxAgeMs - 1000).toISOString(),
    });
    expect(pick([old, item("b")])).toEqual(["b"]);
  });

  it("skips what was already alerted on", () => {
    expect(pick([item("a"), item("b")], [], ["me"], ["a"])).toEqual(["b"]);
  });

  it("keeps the first three, which are the newest", () => {
    const many = ["a", "b", "c", "d", "e"].map((b) => item(b));
    expect(pick(many)).toEqual(["a", "b", "c"]);
    expect(maxAlerts).toBe(3);
  });
});

describe("alertBody", () => {
  it("joins lines and keeps short text", () => {
    expect(alertBody("Pit is open.\n\nCome by  now.")).toBe(
      "Pit is open. Come by now.",
    );
  });

  it("cuts long text with an ellipsis", () => {
    const out = alertBody("word ".repeat(100));
    expect(out.length).toBeLessThanOrEqual(140);
    expect(out.endsWith("...")).toBe(true);
  });
});
