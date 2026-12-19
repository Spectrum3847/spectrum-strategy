import { readFileSync } from "node:fs";
import { Timestamp } from "firebase/firestore";
import { describe, expect, it } from "vitest";
import {
  applyPicks,
  autoPlanDoc,
  emptyAutoPlan,
  maxPicks,
  maxRoutine,
  parseAutoPlan,
  planFor,
} from "./saved";

const rules = readFileSync(
  new URL("../../../firestore.rules", import.meta.url),
  "utf8",
);
const body = rules.slice(rules.indexOf("function isValidMatchAutoPlan("));

function listAfter(marker: string): string[] {
  const at = body.indexOf(marker);
  const list = /\[([^\]]*)\]/.exec(body.slice(at))?.[1] ?? "";
  return [...list.matchAll(/'([^']*)'/g)].map((m) => m[1] ?? "");
}

const author = { uid: "u1", displayName: "Strategy lead" };
const now = Date.parse("2027-03-01T10:00:05.000Z");
const picks = {
  254: { routine: "A", side: "depot" as const },
  118: { routine: "one-off qm9", side: "outpost" as const },
};
const filled = applyPicks(
  emptyAutoPlan("2027test", "qm14"),
  picks,
  author,
  now,
);

describe("matchAutoPlans", () => {
  it("has exactly the keys the rules allow when fullest", () => {
    expect(Object.keys(autoPlanDoc(filled)).sort()).toEqual(
      listAfter("hasOnly(").sort(),
    );
  });

  it("keeps the rules' limits", () => {
    expect(body).toContain(`data.autos.size() <= ${maxPicks}`);
    const doc = autoPlanDoc({
      ...filled,
      picks: Object.fromEntries(
        [1, 2, 3, 4, 5, 6, 7].map((t) => [
          t,
          { routine: "x".repeat(99), side: "depot" as const },
        ]),
      ),
    });
    const autos = doc.autos as Record<string, { routine: string }>;
    expect(Object.keys(autos)).toHaveLength(maxPicks);
    expect(Object.values(autos)[0]?.routine).toHaveLength(maxRoutine);
  });

  it("round trips through parseAutoPlan", () => {
    expect(parseAutoPlan(filled.id, autoPlanDoc(filled))).toEqual(filled);
    expect(filled.id).toBe("2027test_qm14");
  });

  it("stamps the author and the time", () => {
    const doc = autoPlanDoc(filled);
    expect(doc).toMatchObject({
      authorUid: "u1",
      authorDisplayName: "Strategy lead",
      updatedAt: "2027-03-01T10:00:05.000Z",
    });
    expect(doc.updatedAtTs).toBeInstanceOf(Timestamp);
  });

  it("reads a pick of the wrong shape as missing", () => {
    const plan = parseAutoPlan("2027test_qm14", {
      eventKey: "2027test",
      matchId: "qm14",
      autos: {
        254: { routine: "A", side: "depot" },
        118: { routine: "A", side: "middle" },
        1114: { routine: "", side: "depot" },
        148: "A depot",
        abc: { routine: "A", side: "depot" },
        999: { routine: "x".repeat(maxRoutine + 1), side: "depot" },
      },
    });
    expect(plan.picks).toEqual({ 254: { routine: "A", side: "depot" } });
  });

  it("reads an empty or odd document as no picks", () => {
    expect(parseAutoPlan("", { autos: [] }).picks).toEqual({});
    expect(parseAutoPlan("x", {}).picks).toEqual({});
  });

  it("never stamps an older time than the one it replaces", () => {
    const next = applyPicks(filled, {}, author, now - 60_000);
    expect(next.updatedMs).toBe(filled.updatedMs);
  });

  it("finds the plan of a match", () => {
    const other = emptyAutoPlan("2027test", "qm15");
    expect(planFor([other, filled], "2027test", "qm14")).toBe(filled);
    expect(planFor([other], "2027test", "qm14")).toBeNull();
    expect(planFor([filled], "2027other", "qm14")).toBeNull();
  });
});
