import { readFileSync } from "node:fs";
import { Timestamp } from "firebase/firestore";
import { describe, expect, it } from "vitest";
import { lookDocument, lookId, lookPath, parseTeamLook } from "./document";

const now = new Date("2027-03-05T18:00:00.000Z");
const key = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}.webp`;
const photos = Array.from({ length: 24 }, (_, i) => ({
  key: key(i),
  az: (i * Math.PI) / 12 - Math.PI,
  el: i < 12 ? -0.1 : 0.3,
}));
const input = {
  eventKey: "2027test",
  team: 1111,
  uid: "u1",
  name: "Lead A",
  now,
  size: { w: 720, h: 540 },
  bg: "#8a8a90",
  photos,
  sourceCount: 150,
  bytes: 650000,
};

describe("look-around documents", () => {
  it("keys a look-around by event and team", () => {
    expect(lookId("2027test", 1111)).toBe("2027test_1111");
    expect(lookPath("2027test", 1111)).toBe("teamLooks/2027test_1111");
  });

  it("builds the document the rules take", () => {
    const doc = lookDocument(input);
    expect(doc).toMatchObject({
      id: "2027test_1111",
      eventKey: "2027test",
      teamNumber: 1111,
      w: 720,
      h: 540,
      bg: "#8a8a90",
      turnDeg: 360,
      heightDeg: [-6, 17],
      sourceCount: 150,
      bytes: 650000,
      authorUid: "u1",
      authorDisplayName: "Lead A",
      updatedAt: now.toISOString(),
      updatedAtTs: Timestamp.fromDate(now),
    });
    expect(doc.frameKeys).toHaveLength(24);
    expect(doc.azs).toHaveLength(24);
    expect(doc.els).toHaveLength(24);
  });

  it("emits only keys the rules list, and stays under the document limit", () => {
    const rules = readFileSync(
      new URL("../../../firestore.rules", import.meta.url),
      "utf8",
    );
    const body = rules.slice(rules.indexOf("function isValidTeamLook("));
    const listed = [
      ...(/hasOnly\(\[([^\]]*)\]\)/.exec(body)?.[1] ?? "").matchAll(
        /'([^']+)'/g,
      ),
    ].map((m) => m[1]);
    const full = Array.from({ length: 400 }, (_, i) => ({
      key: key(i),
      az: i * 0.015707963,
      el: 0.123456789,
    }));
    const doc = lookDocument({ ...input, photos: full });
    expect(listed.length).toBeGreaterThan(0);
    for (const name of Object.keys(doc)) expect(listed).toContain(name);
    const estimate = JSON.stringify({ ...doc, updatedAtTs: 0 }).length;
    expect(estimate).toBeLessThan(100_000);
  });

  it("rounds poses to four decimals", () => {
    const doc = lookDocument({
      ...input,
      photos: [{ key: key(1), az: 0.123456789, el: -0.987654321 }],
    });
    expect(doc.azs).toEqual([0.1235]);
    expect(doc.els).toEqual([-0.9877]);
  });

  it("reads a stored look-around back", () => {
    const look = parseTeamLook(
      "2027test_1111",
      lookDocument(input),
      "2027test",
    );
    expect(look).toMatchObject({
      teamNumber: 1111,
      turnDeg: 360,
      heightDeg: [-6, 17],
      sourceCount: 150,
      by: "Lead A",
      updatedMs: now.getTime(),
    });
    expect(look?.photos).toHaveLength(24);
  });

  it("is not for another event", () => {
    expect(parseTeamLook("x", lookDocument(input), "2027other")).toBeNull();
  });

  it("drops a key that is not a Worker key, and a pose that is not a number", () => {
    const doc = lookDocument(input);
    (doc.frameKeys as unknown[])[0] = "../other";
    (doc.azs as unknown[])[1] = "left";
    const look = parseTeamLook("x", doc, "2027test");
    expect(look?.photos).toHaveLength(22);
  });

  it("is null when no photo is usable or a list is missing", () => {
    const doc = lookDocument(input);
    expect(
      parseTeamLook("x", { ...doc, frameKeys: ["a"] }, "2027test"),
    ).toBeNull();
    expect(
      parseTeamLook("x", { ...doc, azs: undefined }, "2027test"),
    ).toBeNull();
  });
});
